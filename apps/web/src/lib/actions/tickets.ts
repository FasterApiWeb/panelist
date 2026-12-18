"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { TICKET_QR_MIN_ENTROPY_BYTES, TICKET_QR_PREFIX } from "@/lib/auth-rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import { uuidSchema } from "@/lib/validation";
import { prisma } from "@panelist/db";
import { logger } from "@panelist/shared";
import { requireOrganizerOrFail, logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

function generateTicketQrCode(): string {
  return `${TICKET_QR_PREFIX}${randomBytes(TICKET_QR_MIN_ENTROPY_BYTES).toString("hex").toUpperCase()}`;
}

export async function issueTicket(
  eventRoleId: string,
): Promise<Result & { qrCode?: string }> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(eventRoleId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const role = await prisma.eventRole.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!role || role.event.deletedAt !== null) return { error: "Role not found" };
  if (role.status !== "accepted") return { error: "Role must be accepted to issue a ticket" };

  const authErr = await requireOrganizerOrFail(role.event.id, dbUser.id);
  if (authErr) return authErr;

  const existing = await prisma.ticket.findFirst({
    where: {
      eventRole: {
        eventId: role.event.id,
        userId: role.userId,
      },
    },
  });
  if (existing) return { error: "Ticket already issued", qrCode: existing.qrCode };

  const qrCode = generateTicketQrCode();

  await prisma.ticket.create({
    data: { eventRoleId: role.id, qrCode },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: role.event.id,
    entity: "ticket",
    entityId: role.id,
    action: "issued",
  });

  logger.info("ticket.issued", {
    actorId: dbUser.id,
    eventId: role.event.id,
    outcome: "success",
    metadata: { eventRoleId: role.id },
  });

  revalidatePath(`/events/${role.event.slug}/manage`);
  revalidatePath("/tickets");
  return { success: true, qrCode };
}

export async function bulkIssueTickets(
  eventId: string,
): Promise<Result & { count?: number }> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const event = await prisma.event.findUnique({
    where: { id: parsedId.data, deletedAt: null },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(parsedId.data, dbUser.id);
  if (authErr) return authErr;

  const roles = await prisma.eventRole.findMany({
    where: { eventId: parsedId.data, status: "accepted" },
    select: { id: true, userId: true },
    orderBy: { appliedAt: "asc" },
  });

  const existing = await prisma.ticket.findMany({
    where: { eventRole: { eventId: parsedId.data } },
    select: { eventRoleId: true, eventRole: { select: { userId: true } } },
  });
  const existingUserIds = new Set(existing.map((t) => t.eventRole.userId));

  const seenUserIds = new Set<string>();
  const toCreate: Array<{ id: string; userId: string }> = [];
  for (const r of roles) {
    if (existingUserIds.has(r.userId) || seenUserIds.has(r.userId)) continue;
    seenUserIds.add(r.userId);
    toCreate.push(r);
  }
  if (toCreate.length === 0) return { error: "All tickets already issued" };

  await prisma.ticket.createMany({
    data: toCreate.map((r) => ({
      eventRoleId: r.id,
      qrCode: generateTicketQrCode(),
    })),
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsedId.data,
    entity: "ticket",
    entityId: parsedId.data,
    action: "bulk_issued",
    after: { count: toCreate.length },
  });

  logger.info("ticket.bulk_issued", {
    actorId: dbUser.id,
    eventId: parsedId.data,
    outcome: "success",
    metadata: { count: toCreate.length },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  revalidatePath("/tickets");
  return { success: true, count: toCreate.length };
}

export async function checkIn(
  qrCode: string,
  eventId: string,
): Promise<Result & { name?: string | null; roles?: string[] }> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const trimmedCode = typeof qrCode === "string" ? qrCode.trim() : "";
  if (!trimmedCode || trimmedCode.length > 100) {
    return { error: "Invalid ticket code" };
  }

  const rl = await checkRateLimit(
    "mutation_action",
    `checkin:${dbUser.id}:${parsedId.data}`,
  );
  if (!rl.allowed) {
    logger.warn("ticket.checked_in", {
      actorId: dbUser.id,
      eventId: parsedId.data,
      outcome: "rate_limited",
    });
    return { error: "Check-in rate limit exceeded. Please try again shortly." };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsedId.data, deletedAt: null },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(parsedId.data, dbUser.id);
  if (authErr) return authErr;

  const ticket = await prisma.ticket.findFirst({
    where: { qrCode: trimmedCode },
    include: {
      eventRole: {
        include: { user: { select: { name: true } } },
      },
    },
  });
  if (!ticket) return { error: "Invalid ticket" };
  if (ticket.eventRole.eventId !== parsedId.data) {
    return { error: "Ticket not for this event" };
  }

  const acceptedRoles = await prisma.eventRole.findMany({
    where: {
      eventId: parsedId.data,
      userId: ticket.eventRole.userId,
      status: "accepted",
    },
    select: { role: true },
    orderBy: { appliedAt: "asc" },
  });
  if (acceptedRoles.length === 0) {
    return { error: "Attendee does not hold an accepted role for this event" };
  }

  if (ticket.checkedInAt) return { error: "Already checked in" };

  await prisma.ticket.update({
    where: { id: ticket.id },
    data: { checkedInAt: new Date() },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsedId.data,
    entity: "ticket",
    entityId: ticket.id,
    action: "checked_in",
  });

  logger.info("ticket.checked_in", {
    actorId: dbUser.id,
    eventId: parsedId.data,
    outcome: "success",
    metadata: {
      ticketId: ticket.id,
      roles: acceptedRoles.map((r) => r.role),
    },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  revalidatePath("/tickets");
  return {
    success: true,
    name: ticket.eventRole.user.name,
    roles: acceptedRoles.map((r) => r.role),
  };
}
