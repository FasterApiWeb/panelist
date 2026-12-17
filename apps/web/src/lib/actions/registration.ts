"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import {
  canManageRoleTarget,
  canSelfRegisterForEvent,
  findRoleConflict,
  hasSatisfiedAgeAttestation,
  INVITE_USER_NOT_FOUND_ERROR,
  type InvitableRole,
  type SelfRegistrationRole,
} from "@/lib/auth-rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  inviteToEventSchema,
  registerForEventSchema,
  updateRoleStatusSchema,
  uuidSchema,
} from "@/lib/validation";
import { resolveUserEventRoles } from "@/lib/visibility";
import { logAudit } from "./shared";
import { prisma } from "@panelist/db";
import type { EventRoleType, EventRoleStatus } from "@panelist/db";
import { logger } from "@panelist/shared";

type Result = { error?: string; success?: boolean; waitlisted?: boolean };

export async function registerForEvent(
  eventId: string,
  role: SelfRegistrationRole = "participant",
  options?: { attested18Plus?: boolean },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `register:${dbUser.id}`);
  if (!rl.allowed) {
    logger.warn("registration.register", {
      actorId: dbUser.id,
      eventId,
      outcome: "rate_limited",
    });
    return { error: "Too many requests. Please try again later." };
  }

  const parsed = registerForEventSchema.safeParse({
    eventId,
    role,
    attested18Plus: options?.attested18Plus,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId, deletedAt: null },
    select: {
      id: true,
      slug: true,
      status: true,
      visibility: true,
      capacity: true,
      ownerId: true,
      minAge: true,
    },
  });
  if (!event) return { error: "Event not found" };

  const regCheck = canSelfRegisterForEvent(event.visibility, event.status);
  if (!regCheck.allowed) {
    return { error: regCheck.reason };
  }

  const ageCheck = hasSatisfiedAgeAttestation({
    existingAttestedAt: dbUser.attested18PlusAt,
    submittedAttestation: parsed.data.attested18Plus,
    dob: dbUser.dob,
    eventMinAge: event.minAge,
  });
  if (!ageCheck.ok) {
    return { error: ageCheck.error };
  }

  if (!dbUser.attested18PlusAt && parsed.data.attested18Plus === true) {
    await prisma.user.update({
      where: { id: dbUser.id },
      data: { attested18PlusAt: new Date() },
    });
  }

  const existingRoles = await prisma.eventRole.findMany({
    where: { eventId: event.id, userId: dbUser.id },
  });

  const alreadyRegistered = existingRoles.some(
    (r) => r.role === parsed.data.role && r.status !== "rejected",
  );
  if (alreadyRegistered) return { error: `Already registered as ${parsed.data.role}` };

  const conflict = findRoleConflict(
    parsed.data.role,
    existingRoles.map((r) => ({ role: r.role, status: r.status })),
    event.ownerId === dbUser.id,
  );
  if (conflict) {
    return {
      error: `Cannot register as ${parsed.data.role} when you hold a ${conflict} role for this event`,
    };
  }

  const rejectedExisting = existingRoles.find(
    (r) => r.role === parsed.data.role && r.status === "rejected",
  );

  if (parsed.data.role === "participant" && event.capacity) {
    const count = await prisma.eventRole.count({
      where: { eventId: event.id, role: "participant", status: "accepted" },
    });
    if (count >= event.capacity) {
      if (rejectedExisting) {
        await prisma.eventRole.update({
          where: { id: rejectedExisting.id },
          data: { status: "waitlisted" },
        });
      } else {
        await prisma.eventRole.create({
          data: {
            eventId: event.id,
            userId: dbUser.id,
            role: parsed.data.role,
            status: "waitlisted",
          },
        });
      }
      await logAudit({
        actorId: dbUser.id,
        eventId: event.id,
        entity: "event_role",
        entityId: event.id,
        action: "waitlisted",
        after: { role: parsed.data.role },
      });
      logger.info("registration.waitlisted", {
        actorId: dbUser.id,
        eventId: event.id,
        outcome: "success",
        metadata: { role: parsed.data.role },
      });
      revalidatePath(`/events/${event.slug}`);
      return { success: true, waitlisted: true };
    }
  }

  const status: EventRoleStatus =
    parsed.data.role === "participant" ? "accepted" : "applied";

  if (rejectedExisting) {
    await prisma.eventRole.update({
      where: { id: rejectedExisting.id },
      data: { status },
    });
  } else {
    await prisma.eventRole.create({
      data: {
        eventId: event.id,
        userId: dbUser.id,
        role: parsed.data.role as EventRoleType,
        status,
      },
    });
  }

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    entity: "event_role",
    entityId: event.id,
    action: "registered",
    after: { role: parsed.data.role, status },
  });

  logger.info("registration.registered", {
    actorId: dbUser.id,
    eventId: event.id,
    outcome: "success",
    metadata: { role: parsed.data.role, status },
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}

export async function updateRoleStatus(
  eventRoleId: string,
  newStatus: "accepted" | "rejected",
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = updateRoleStatusSchema.safeParse({ eventRoleId, newStatus });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const eventRole = await prisma.eventRole.findUnique({
    where: { id: parsed.data.eventRoleId },
    include: {
      event: { select: { id: true, slug: true, ownerId: true, deletedAt: true } },
    },
  });
  if (!eventRole || eventRole.event.deletedAt !== null) {
    return { error: "Role not found" };
  }

  const actorRoles = await prisma.eventRole.findMany({
    where: { eventId: eventRole.eventId, userId: dbUser.id },
    select: { role: true, status: true },
  });
  const resolved = resolveUserEventRoles(
    eventRole.event.ownerId,
    { id: dbUser.id, isAdmin: dbUser.isAdmin },
    actorRoles,
  );

  const perm = canManageRoleTarget(
    {
      id: dbUser.id,
      isAdmin: dbUser.isAdmin,
      isPrimaryOrganizer: resolved.isPrimaryOrganizer,
      isCoOrganizer: resolved.isCoOrganizer,
    },
    "accept_or_reject_application",
    {
      eventOwnerId: eventRole.event.ownerId,
      targetUserId: eventRole.userId,
      targetRole: eventRole.role,
    },
  );
  if (!perm.allowed) {
    logger.warn("registration.role_status_changed", {
      actorId: dbUser.id,
      eventId: eventRole.eventId,
      outcome: "denied",
      metadata: { eventRoleId: eventRole.id, targetRole: eventRole.role },
    });
    return { error: perm.reason };
  }

  if (parsed.data.newStatus === "accepted") {
    const targetRoles = await prisma.eventRole.findMany({
      where: { eventId: eventRole.eventId, userId: eventRole.userId },
      select: { id: true, role: true, status: true },
    });
    const otherRoles = targetRoles.filter((r) => r.id !== eventRole.id);
    const conflict = findRoleConflict(
      eventRole.role,
      otherRoles,
      eventRole.userId === eventRole.event.ownerId,
    );
    if (conflict) {
      return {
        error: `Cannot accept ${eventRole.role} because user holds conflicting ${conflict} role`,
      };
    }
  }

  await prisma.eventRole.update({
    where: { id: eventRole.id },
    data: { status: parsed.data.newStatus },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    entity: "event_role",
    entityId: eventRole.id,
    action: "role_status_changed",
    before: { status: eventRole.status },
    after: { status: parsed.data.newStatus },
  });

  logger.info("registration.role_status_changed", {
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    outcome: "success",
    metadata: {
      eventRoleId: eventRole.id,
      role: eventRole.role,
      status: parsed.data.newStatus,
    },
  });

  if (parsed.data.newStatus === "rejected" && eventRole.role === "participant") {
    await promoteFromWaitlist(eventRole.eventId);
  }

  revalidatePath(`/events/${eventRole.event.slug}`);
  revalidatePath(`/events/${eventRole.event.slug}/manage`);
  return { success: true };
}

export async function withdrawRegistration(eventRoleId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(eventRoleId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const eventRole = await prisma.eventRole.findUnique({
    where: { id: parsedId.data },
    include: {
      event: { select: { id: true, slug: true, ownerId: true, deletedAt: true } },
    },
  });
  if (!eventRole || eventRole.event.deletedAt !== null) {
    return { error: "Registration not found" };
  }
  if (eventRole.userId !== dbUser.id) return { error: "Not authorized" };
  if (
    eventRole.userId === eventRole.event.ownerId &&
    eventRole.role === "organizer"
  ) {
    return { error: "Event owner role cannot be withdrawn" };
  }
  if (eventRole.status === "rejected") {
    return { error: "Cannot withdraw a rejected registration" };
  }

  await prisma.eventRole.delete({ where: { id: eventRole.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    entity: "event_role",
    entityId: eventRole.id,
    action: "withdrawn",
    before: { role: eventRole.role, status: eventRole.status },
  });

  logger.info("registration.withdrawn", {
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    outcome: "success",
    metadata: { eventRoleId: eventRole.id, role: eventRole.role },
  });

  if (eventRole.role === "participant" && eventRole.status === "accepted") {
    await promoteFromWaitlist(eventRole.eventId);
  }

  revalidatePath(`/events/${eventRole.event.slug}`);
  revalidatePath(`/events/${eventRole.event.slug}/manage`);
  return { success: true };
}

export async function acceptInvitation(
  eventRoleId: string,
  options?: { attested18Plus?: boolean },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(eventRoleId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const eventRole = await prisma.eventRole.findUnique({
    where: { id: parsedId.data },
    include: {
      event: {
        select: { id: true, slug: true, ownerId: true, deletedAt: true, minAge: true },
      },
    },
  });
  if (!eventRole || eventRole.event.deletedAt !== null) {
    return { error: "Invitation not found" };
  }
  if (eventRole.userId !== dbUser.id) return { error: "Not authorized" };
  if (eventRole.status !== "invited") return { error: "No pending invitation" };

  const ageCheck = hasSatisfiedAgeAttestation({
    existingAttestedAt: dbUser.attested18PlusAt,
    submittedAttestation: options?.attested18Plus,
    dob: dbUser.dob,
    eventMinAge: eventRole.event.minAge,
  });
  if (!ageCheck.ok) return { error: ageCheck.error };

  if (!dbUser.attested18PlusAt && options?.attested18Plus === true) {
    await prisma.user.update({
      where: { id: dbUser.id },
      data: { attested18PlusAt: new Date() },
    });
  }

  const userRoles = await prisma.eventRole.findMany({
    where: { eventId: eventRole.eventId, userId: dbUser.id },
    select: { id: true, role: true, status: true },
  });
  const otherRoles = userRoles.filter((r) => r.id !== eventRole.id);
  const conflict = findRoleConflict(
    eventRole.role,
    otherRoles,
    eventRole.event.ownerId === dbUser.id,
  );
  if (conflict) {
    return {
      error: `Cannot accept ${eventRole.role} invitation while holding a ${conflict} role for this event`,
    };
  }

  await prisma.eventRole.update({
    where: { id: eventRole.id },
    data: { status: "accepted" },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    entity: "event_role",
    entityId: eventRole.id,
    action: "invitation_accepted",
    before: { status: "invited" },
    after: { status: "accepted" },
  });

  logger.info("registration.invitation_accepted", {
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    outcome: "success",
    metadata: { eventRoleId: eventRole.id, role: eventRole.role },
  });

  revalidatePath(`/events/${eventRole.event.slug}`);
  revalidatePath(`/events/${eventRole.event.slug}/manage`);
  return { success: true };
}

export async function declineInvitation(eventRoleId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(eventRoleId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const eventRole = await prisma.eventRole.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!eventRole || eventRole.event.deletedAt !== null) {
    return { error: "Invitation not found" };
  }
  if (eventRole.userId !== dbUser.id) return { error: "Not authorized" };
  if (eventRole.status !== "invited") return { error: "No pending invitation" };

  await prisma.eventRole.delete({ where: { id: eventRole.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    entity: "event_role",
    entityId: eventRole.id,
    action: "invitation_declined",
  });

  logger.info("registration.invitation_declined", {
    actorId: dbUser.id,
    eventId: eventRole.eventId,
    outcome: "success",
    metadata: { eventRoleId: eventRole.id, role: eventRole.role },
  });

  revalidatePath(`/events/${eventRole.event.slug}`);
  revalidatePath(`/events/${eventRole.event.slug}/manage`);
  return { success: true };
}

async function promoteFromWaitlist(eventId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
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
  role: InvitableRole,
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `invite:${dbUser.id}`);
  if (!rl.allowed) {
    return { error: "Too many requests. Please try again later." };
  }

  const parsed = inviteToEventSchema.safeParse({ eventId, email, role });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId, deletedAt: null },
    select: { id: true, slug: true, ownerId: true },
  });
  if (!event) return { error: "Event not found" };

  const actorRoles = await prisma.eventRole.findMany({
    where: { eventId: event.id, userId: dbUser.id },
    select: { role: true, status: true },
  });
  const resolved = resolveUserEventRoles(
    event.ownerId,
    { id: dbUser.id, isAdmin: dbUser.isAdmin },
    actorRoles,
  );

  const normalizedEmail = parsed.data.email.toLowerCase();
  const targetUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  const perm = canManageRoleTarget(
    {
      id: dbUser.id,
      isAdmin: dbUser.isAdmin,
      isPrimaryOrganizer: resolved.isPrimaryOrganizer,
      isCoOrganizer: resolved.isCoOrganizer,
    },
    "invite_role",
    {
      eventOwnerId: event.ownerId,
      targetUserId: targetUser?.id ?? "",
      targetRole: parsed.data.role,
    },
  );
  if (!perm.allowed) {
    logger.warn("registration.invited", {
      actorId: dbUser.id,
      eventId: event.id,
      outcome: "denied",
      metadata: { targetRole: parsed.data.role },
    });
    return { error: perm.reason };
  }

  if (!targetUser) {
    return { error: INVITE_USER_NOT_FOUND_ERROR };
  }

  const existingRoles = await prisma.eventRole.findMany({
    where: { eventId: event.id, userId: targetUser.id },
  });

  const activeSameRole = existingRoles.find(
    (r) => r.role === parsed.data.role && r.status !== "rejected",
  );
  if (activeSameRole) return { error: "User already has this role" };

  const conflict = findRoleConflict(
    parsed.data.role,
    existingRoles.map((r) => ({ role: r.role, status: r.status })),
    targetUser.id === event.ownerId,
  );
  if (conflict) {
    return {
      error: `Cannot invite as ${parsed.data.role} because user holds a ${conflict} role for this event`,
    };
  }

  const rejectedSameRole = existingRoles.find(
    (r) => r.role === parsed.data.role && r.status === "rejected",
  );

  const invitedRole = rejectedSameRole
    ? await prisma.eventRole.update({
        where: { id: rejectedSameRole.id },
        data: { status: "invited" },
      })
    : await prisma.eventRole.create({
        data: {
          eventId: event.id,
          userId: targetUser.id,
          role: parsed.data.role as EventRoleType,
          status: "invited",
        },
      });

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    entity: "event_role",
    entityId: invitedRole.id,
    action: "invited",
    after: { email: normalizedEmail, role: parsed.data.role },
  });

  logger.info("registration.invited", {
    actorId: dbUser.id,
    eventId: event.id,
    outcome: "success",
    metadata: { eventRoleId: invitedRole.id, role: parsed.data.role },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}
