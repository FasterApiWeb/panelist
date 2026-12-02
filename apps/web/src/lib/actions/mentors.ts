"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean };

export async function requestMentor(
  eventId: string,
  teamId: string,
  topic: string
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!topic.trim()) return { error: "Topic is required" };

  const team = await prisma.team.findUnique({
    where: { id: teamId },
    include: {
      members: { select: { userId: true } },
      event: { select: { slug: true, status: true } },
    },
  });
  if (!team) return { error: "Team not found" };
  if (!team.members.some((m) => m.userId === dbUser.id)) return { error: "Not on this team" };

  const pending = await prisma.mentorRequest.findFirst({
    where: { teamId, eventId, status: "pending" },
  });
  if (pending) return { error: "You already have a pending request" };

  await prisma.mentorRequest.create({
    data: { eventId, teamId, topic: topic.trim() },
  });

  revalidatePath(`/events/${team.event.slug}`);
  return { success: true };
}

export async function claimMentorRequest(requestId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const request = await prisma.mentorRequest.findUnique({
    where: { id: requestId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!request) return { error: "Request not found" };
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
    where: { id: requestId },
    data: { mentorId: dbUser.id, status: "in_progress" },
  });

  revalidatePath(`/events/${request.event.slug}`);
  return { success: true };
}

export async function completeMentorRequest(requestId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const request = await prisma.mentorRequest.findUnique({
    where: { id: requestId },
    include: { event: { select: { slug: true } } },
  });
  if (!request) return { error: "Request not found" };
  if (request.mentorId !== dbUser.id) return { error: "Not your request" };

  await prisma.mentorRequest.update({
    where: { id: requestId },
    data: { status: "completed" },
  });

  revalidatePath(`/events/${request.event.slug}`);
  return { success: true };
}

export async function cancelMentorRequest(requestId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const request = await prisma.mentorRequest.findUnique({
    where: { id: requestId },
    include: {
      team: { include: { members: { select: { userId: true } } } },
      event: { select: { slug: true } },
    },
  });
  if (!request) return { error: "Request not found" };

  const isTeamMember = request.team.members.some((m) => m.userId === dbUser.id);
  if (!isTeamMember) return { error: "Not authorized" };
  if (request.status === "completed") return { error: "Cannot cancel a completed request" };

  await prisma.mentorRequest.delete({ where: { id: requestId } });

  revalidatePath(`/events/${request.event.slug}`);
  return { success: true };
}
