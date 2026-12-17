"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { requireOrganizerOrFail, logAudit } from "./shared";
import { randomUUID } from "crypto";

type Result = { error?: string; success?: boolean };

export async function issueTicket(
  eventRoleId: string
): Promise<Result & { qrCode?: string }> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const role = await prisma.eventRole.findUnique({
    where: { id: eventRoleId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!role) return { error: "Role not found" };

  const authErr = await requireOrganizerOrFail(role.event.id, dbUser.id);
  if (authErr) return authErr;

  const existing = await prisma.ticket.findFirst({
    where: { eventRoleId },
  });
  if (existing) return { error: "Ticket already issued", qrCode: existing.qrCode };

  const qrCode = `PNL-${randomUUID().slice(0, 8).toUpperCase()}`;

  await prisma.ticket.create({
    data: { eventRoleId, qrCode },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: role.event.id,
    entity: "ticket",
    entityId: eventRoleId,
    action: "issued",
  });

  revalidatePath(`/events/${role.event.slug}/manage`);
  return { success: true, qrCode };
}

export async function bulkIssueTickets(eventId: string): Promise<Result & { count?: number }> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(eventId, dbUser.id);
  if (authErr) return authErr;

  const roles = await prisma.eventRole.findMany({
    where: { eventId, status: "accepted" },
    select: { id: true },
  });

  const existing = await prisma.ticket.findMany({
    where: { eventRole: { eventId } },
    select: { eventRoleId: true },
  });
  const existingIds = new Set(existing.map((t) => t.eventRoleId));

  const toCreate = roles.filter((r) => !existingIds.has(r.id));
  if (toCreate.length === 0) return { error: "All tickets already issued" };

  await prisma.ticket.createMany({
    data: toCreate.map((r) => ({
      eventRoleId: r.id,
      qrCode: `PNL-${randomUUID().slice(0, 8).toUpperCase()}`,
    })),
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "ticket",
    entityId: eventId,
    action: "bulk_issued",
    after: { count: toCreate.length },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, count: toCreate.length };
}

export async function checkIn(qrCode: string, eventId: string): Promise<Result & { name?: string | null }> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(eventId, dbUser.id);
  if (authErr) return authErr;

  const ticket = await prisma.ticket.findFirst({
    where: { qrCode },
    include: {
      eventRole: {
        include: { user: { select: { name: true } } },
      },
    },
  });
  if (!ticket) return { error: "Invalid ticket" };
  if (ticket.eventRole.eventId !== eventId) return { error: "Ticket not for this event" };
  if (ticket.checkedInAt) return { error: "Already checked in" };

  await prisma.ticket.update({
    where: { id: ticket.id },
    data: { checkedInAt: new Date() },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "ticket",
    entityId: ticket.id,
    action: "checked_in",
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, name: ticket.eventRole.user.name };
}
