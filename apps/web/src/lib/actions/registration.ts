"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { logAudit } from "./shared";
import { prisma } from "@panelist/db";
import type { EventRoleType, EventRoleStatus } from "@panelist/db";

type Result = { error?: string; success?: boolean; waitlisted?: boolean };

export async function registerForEvent(
  eventId: string,
  role: "participant" | "judge" | "mentor" | "speaker" = "participant"
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { id: true, slug: true, status: true, capacity: true, ownerId: true },
  });
  if (!event) return { error: "Event not found" };

  if (event.status !== "open" && event.status !== "live") {
    return { error: "Registration is not open" };
  }

  const existingRoles = await prisma.eventRole.findMany({
    where: { eventId, userId: dbUser.id },
  });

  const hasOrgRole = existingRoles.some(
    (r) => (r.role === "organizer" || r.role === "co_organizer") && r.status === "accepted"
  );
  const hasJudgeRole = existingRoles.some(
    (r) => r.role === "judge" && r.status === "accepted"
  );
  const hasMentorRole = existingRoles.some(
    (r) => r.role === "mentor" && r.status === "accepted"
  );

  if (role === "participant" && (hasOrgRole || hasJudgeRole || hasMentorRole)) {
    return { error: "Cannot register as participant when you organize, judge or mentor this event" };
  }

  const alreadyRegistered = existingRoles.some(
    (r) => r.role === role && r.status !== "rejected"
  );
  if (alreadyRegistered) return { error: `Already registered as ${role}` };

  if (role === "participant" && event.capacity) {
    const count = await prisma.eventRole.count({
      where: { eventId, role: "participant", status: "accepted" },
    });
    if (count >= event.capacity) {
      await prisma.eventRole.create({
        data: { eventId, userId: dbUser.id, role, status: "waitlisted" },
      });
      await logAudit({
        actorId: dbUser.id,
        eventId,
        entity: "event_role",
        entityId: eventId,
        action: "waitlisted",
        after: { role },
      });
      revalidatePath(`/events/${event.slug}`);
      return { success: true, waitlisted: true };
    }
  }

  const status: EventRoleStatus = role === "participant" ? "accepted" : "applied";

  await prisma.eventRole.create({
    data: { eventId, userId: dbUser.id, role: role as EventRoleType, status },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "event_role",
    entityId: eventId,
    action: "registered",
    after: { role, status },
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}

export async function updateRoleStatus(
  eventRoleId: string,
  newStatus: "accepted" | "rejected"
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const eventRole = await prisma.eventRole.findUnique({
    where: { id: eventRoleId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!eventRole) return { error: "Role not found" };

  const isOrg = await prisma.eventRole.findFirst({
    where: {
      eventId: eventRole.eventId,
      userId: dbUser.id,
      role: { in: ["organizer", "co_organizer"] },
      status: "accepted",
    },
  });
  if (!isOrg) return { error: "Not authorized" };

  await prisma.eventRole.update({
    where: { id: eventRoleId },
    data: { status: newStatus },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    entity: "event_role",
    entityId: eventRoleId,
    action: "role_status_changed",
    before: { status: eventRole.status },
    after: { status: newStatus },
  });

  if (newStatus === "rejected" && eventRole.role === "participant") {
    await promoteFromWaitlist(eventRole.eventId);
  }

  revalidatePath(`/events/${eventRole.event.slug}`);
  revalidatePath(`/events/${eventRole.event.slug}/manage`);
  return { success: true };
}

export async function withdrawRegistration(eventRoleId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const eventRole = await prisma.eventRole.findUnique({
    where: { id: eventRoleId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!eventRole) return { error: "Registration not found" };
  if (eventRole.userId !== dbUser.id) return { error: "Not authorized" };
  if (eventRole.status === "rejected") return { error: "Cannot withdraw a rejected registration" };

  await prisma.eventRole.delete({ where: { id: eventRoleId } });

  await logAudit({
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    entity: "event_role",
    entityId: eventRoleId,
    action: "withdrawn",
    before: { role: eventRole.role, status: eventRole.status },
  });

  if (eventRole.role === "participant" && eventRole.status === "accepted") {
    await promoteFromWaitlist(eventRole.eventId);
  }

  revalidatePath(`/events/${eventRole.event.slug}`);
  revalidatePath(`/events/${eventRole.event.slug}/manage`);
  return { success: true };
}

export async function acceptInvitation(eventRoleId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const eventRole = await prisma.eventRole.findUnique({
    where: { id: eventRoleId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!eventRole) return { error: "Invitation not found" };
  if (eventRole.userId !== dbUser.id) return { error: "Not authorized" };
  if (eventRole.status !== "invited") return { error: "No pending invitation" };

  await prisma.eventRole.update({
    where: { id: eventRoleId },
    data: { status: "accepted" },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    entity: "event_role",
    entityId: eventRoleId,
    action: "invitation_accepted",
    before: { status: "invited" },
    after: { status: "accepted" },
  });

  revalidatePath(`/events/${eventRole.event.slug}`);
  revalidatePath(`/events/${eventRole.event.slug}/manage`);
  return { success: true };
}

export async function declineInvitation(eventRoleId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const eventRole = await prisma.eventRole.findUnique({
    where: { id: eventRoleId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!eventRole) return { error: "Invitation not found" };
  if (eventRole.userId !== dbUser.id) return { error: "Not authorized" };
  if (eventRole.status !== "invited") return { error: "No pending invitation" };

  await prisma.eventRole.delete({ where: { id: eventRoleId } });

  await logAudit({
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    entity: "event_role",
    entityId: eventRoleId,
    action: "invitation_declined",
  });

  revalidatePath(`/events/${eventRole.event.slug}`);
  revalidatePath(`/events/${eventRole.event.slug}/manage`);
  return { success: true };
}

async function promoteFromWaitlist(eventId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { capacity: true },
  });
  if (!event?.capacity) return;

  const acceptedCount = await prisma.eventRole.count({
    where: { eventId, role: "participant", status: "accepted" },
  });

  if (acceptedCount >= event.capacity) return;

  const nextInLine = await prisma.eventRole.findFirst({
    where: { eventId, role: "participant", status: "waitlisted" },
    orderBy: { appliedAt: "asc" },
  });

  if (nextInLine) {
    await prisma.eventRole.update({
      where: { id: nextInLine.id },
      data: { status: "accepted" },
    });
  }
}

export async function inviteToEvent(
  eventId: string,
  email: string,
  role: "judge" | "mentor" | "co_organizer" | "speaker"
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const isOrg = await prisma.eventRole.findFirst({
    where: {
      eventId,
      userId: dbUser.id,
      role: { in: ["organizer", "co_organizer"] },
      status: "accepted",
    },
  });
  if (!isOrg) return { error: "Not authorized" };

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const targetUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (targetUser) {
    const existing = await prisma.eventRole.findFirst({
      where: { eventId, userId: targetUser.id, role: role as EventRoleType },
    });
    if (existing) return { error: "User already has this role" };

    await prisma.eventRole.create({
      data: {
        eventId,
        userId: targetUser.id,
        role: role as EventRoleType,
        status: "invited",
      },
    });
  }

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "event_role",
    entityId: eventId,
    action: "invited",
    after: { email, role },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}
