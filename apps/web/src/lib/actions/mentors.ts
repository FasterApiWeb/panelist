"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { uuidSchema } from "@/lib/validation";
import { prisma } from "@panelist/db";
import { logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

export async function requestMentor(
  eventId: string,
  teamId: string,
  topic: string,
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedEventId = uuidSchema.safeParse(eventId);
  if (!parsedEventId.success) return { error: parsedEventId.error.issues[0].message };
  const parsedTeamId = uuidSchema.safeParse(teamId);
  if (!parsedTeamId.success) return { error: parsedTeamId.error.issues[0].message };

  const trimmedTopic = typeof topic === "string" ? topic.trim() : "";
  if (!trimmedTopic) return { error: "Topic is required" };
  if (trimmedTopic.length > 500) return { error: "Topic must be 500 characters or less" };

  const team = await prisma.team.findUnique({
    where: { id: parsedTeamId.data },
    include: {
      members: { select: { userId: true } },
      event: { select: { id: true, slug: true, status: true, deletedAt: true } },
    },
  });
  if (!team || team.event.deletedAt !== null) return { error: "Team not found" };
  if (team.eventId !== parsedEventId.data) {
    return { error: "Team does not belong to this event" };
  }
  if (!team.members.some((m) => m.userId === dbUser.id)) {
    return { error: "Not on this team" };
  }

  const pending = await prisma.mentorRequest.findFirst({
    where: { teamId: team.id, eventId: parsedEventId.data, status: "pending" },
  });
  if (pending) return { error: "You already have a pending request" };

  const created = await prisma.mentorRequest.create({
    data: { eventId: parsedEventId.data, teamId: team.id, topic: trimmedTopic },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsedEventId.data,
    entity: "mentor_request",
    entityId: created.id,
    action: "created",
    after: { teamId: team.id },
  });

  revalidatePath(`/events/${team.event.slug}`);
  return { success: true };
}

export async function claimMentorRequest(requestId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(requestId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const request = await prisma.mentorRequest.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!request || request.event.deletedAt !== null) return { error: "Request not found" };
  if (request.status !== "pending") return { error: "Request already claimed" };

  const isMentor = await prisma.eventRole.findFirst({
    where: {
      eventId: request.eventId,
      userId: dbUser.id,
      role: "mentor",
      status: "accepted",
    },
  });
  if (!isMentor) return { error: "Only mentors can claim requests" };

  await prisma.mentorRequest.update({
    where: { id: request.id },
    data: { mentorId: dbUser.id, status: "in_progress" },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: request.eventId,
    entity: "mentor_request",
    entityId: request.id,
    action: "claimed",
  });

  revalidatePath(`/events/${request.event.slug}`);
  return { success: true };
}

export async function completeMentorRequest(requestId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(requestId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const request = await prisma.mentorRequest.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { slug: true, deletedAt: true } } },
  });
  if (!request || request.event.deletedAt !== null) return { error: "Request not found" };
  if (request.mentorId !== dbUser.id) return { error: "Not your request" };

  await prisma.mentorRequest.update({
    where: { id: request.id },
    data: { status: "completed" },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: request.eventId,
    entity: "mentor_request",
    entityId: request.id,
    action: "completed",
  });

  revalidatePath(`/events/${request.event.slug}`);
  return { success: true };
}

export async function cancelMentorRequest(requestId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(requestId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const request = await prisma.mentorRequest.findUnique({
    where: { id: parsedId.data },
    include: {
      team: { include: { members: { select: { userId: true } } } },
      event: { select: { slug: true, deletedAt: true } },
    },
  });
  if (!request || request.event.deletedAt !== null) return { error: "Request not found" };

  const isTeamMember = request.team.members.some((m) => m.userId === dbUser.id);
  if (!isTeamMember) return { error: "Not authorized" };
  if (request.status === "completed") {
    return { error: "Cannot cancel a completed request" };
  }

  await prisma.mentorRequest.delete({ where: { id: request.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: request.eventId,
    entity: "mentor_request",
    entityId: request.id,
    action: "cancelled",
  });

  revalidatePath(`/events/${request.event.slug}`);
  return { success: true };
}
