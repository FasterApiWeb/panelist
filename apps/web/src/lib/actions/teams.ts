"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { logAudit } from "./shared";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean; id?: string };

export async function createTeam(eventId: string, name: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { id: true, slug: true, status: true },
  });
  if (!event) return { error: "Event not found" };
  if (!["open", "live"].includes(event.status)) return { error: "Event is not accepting teams" };

  const isParticipant = await prisma.eventRole.findFirst({
    where: { eventId, userId: dbUser.id, role: "participant", status: "accepted" },
  });
  if (!isParticipant) return { error: "Must be a registered participant" };

  const existingMembership = await prisma.teamMember.findFirst({
    where: { userId: dbUser.id, team: { eventId } },
  });
  if (existingMembership) return { error: "Already on a team for this event" };

  if (!name || name.trim().length === 0) return { error: "Team name is required" };

  const team = await prisma.team.create({
    data: {
      eventId,
      name: name.trim(),
      captainId: dbUser.id,
      members: { create: { userId: dbUser.id } },
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "team",
    entityId: team.id,
    action: "created",
    after: { name: name.trim() },
  });

  revalidatePath(`/events/${event.slug}`);
  return { success: true, id: team.id };
}

export async function joinTeam(teamId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      event: { select: { id: true, slug: true, status: true } },
      _count: { select: { members: true } },
    },
  });
  if (!team) return { error: "Team not found" };
  if (team.locked) return { error: "Team is locked" };

  const isParticipant = await prisma.eventRole.findFirst({
    where: { eventId: team.eventId, userId: dbUser.id, role: "participant", status: "accepted" },
  });
  if (!isParticipant) return { error: "Must be a registered participant" };

  const existing = await prisma.teamMember.findFirst({
    where: { userId: dbUser.id, team: { eventId: team.eventId } },
  });
  if (existing) return { error: "Already on a team for this event" };

  await prisma.teamMember.create({
    data: { teamId, userId: dbUser.id },
  });

  revalidatePath(`/events/${team.event.slug}`);
  return { success: true };
}

export async function leaveTeam(teamId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: { event: { select: { slug: true } } },
  });
  if (!team) return { error: "Team not found" };

  if (team.captainId === dbUser.id) {
    return { error: "Captain cannot leave. Transfer captaincy first or delete the team." };
  }

  const membership = await prisma.teamMember.findFirst({
    where: { teamId, userId: dbUser.id },
  });
  if (!membership) return { error: "Not on this team" };

  await prisma.teamMember.delete({ where: { id: membership.id } });
  revalidatePath(`/events/${team.event.slug}`);
  return { success: true };
}

export async function deleteTeam(teamId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      event: { select: { id: true, slug: true } },
      _count: { select: { submissions: true } },
    },
  });
  if (!team) return { error: "Team not found" };
  if (team.captainId !== dbUser.id) return { error: "Only the captain can delete the team" };
  if (team._count.submissions > 0) return { error: "Cannot delete a team with submissions" };

  await prisma.team.delete({ where: { id: teamId } });

  await logAudit({
    actorId: dbUser.id,
    eventId: team.eventId,
    entity: "team",
    entityId: teamId,
    action: "deleted",
    before: { name: team.name },
  });

  revalidatePath(`/events/${team.event.slug}`);
  return { success: true };
}

export async function transferCaptaincy(teamId: string, newCaptainId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      event: { select: { id: true, slug: true } },
      members: { select: { userId: true } },
    },
  });
  if (!team) return { error: "Team not found" };
  if (team.captainId !== dbUser.id) return { error: "Only the captain can transfer captaincy" };

  const isMember = team.members.some((m) => m.userId === newCaptainId);
  if (!isMember) return { error: "New captain must be a team member" };

  await prisma.team.update({
    where: { id: teamId },
    data: { captainId: newCaptainId },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: team.eventId,
    entity: "team",
    entityId: teamId,
    action: "captaincy_transferred",
    before: { captainId: dbUser.id },
    after: { captainId: newCaptainId },
  });

  revalidatePath(`/events/${team.event.slug}`);
  return { success: true };
}

export async function toggleTeamLock(teamId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!team) return { error: "Team not found" };
  if (team.captainId !== dbUser.id) return { error: "Only the captain can lock/unlock the team" };

  await prisma.team.update({
    where: { id: teamId },
    data: { locked: !team.locked },
  });

  revalidatePath(`/events/${team.event.slug}`);
  return { success: true };
}

export async function removeMember(teamId: string, memberId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!team) return { error: "Team not found" };
  if (team.captainId !== dbUser.id) return { error: "Only the captain can remove members" };
  if (memberId === dbUser.id) return { error: "Cannot remove yourself. Use leave or delete." };

  const membership = await prisma.teamMember.findFirst({
    where: { teamId, userId: memberId },
  });
  if (!membership) return { error: "User is not on this team" };

  await prisma.teamMember.delete({ where: { id: membership.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: team.eventId,
    entity: "team_member",
    entityId: membership.id,
    action: "removed",
    before: { userId: memberId },
  });

  revalidatePath(`/events/${team.event.slug}`);
  return { success: true };
}
