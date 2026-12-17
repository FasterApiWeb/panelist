"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { uuidSchema } from "@/lib/validation";
import { canViewEvent } from "@/lib/visibility";
import { prisma } from "@panelist/db";
import { logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

const MAX_UPVOTE_TRACK = 10_000;
const recentUpvotes = new Set<string>();

function recordUpvote(userId: string, questionId: string): boolean {
  const key = `${userId}:${questionId}`;
  if (recentUpvotes.has(key)) return false;
  if (recentUpvotes.size >= MAX_UPVOTE_TRACK) {
    const oldest = recentUpvotes.values().next().value;
    if (oldest !== undefined) recentUpvotes.delete(oldest);
  }
  recentUpvotes.add(key);
  return true;
}

export async function askQuestion(eventId: string, body: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `qa:${dbUser.id}`);
  if (!rl.allowed) return { error: "Too many requests. Please try again later." };

  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const trimmed = typeof body === "string" ? body.trim() : "";
  if (!trimmed) return { error: "Question is required" };
  if (trimmed.length > 2000) return { error: "Question must be 2000 characters or less" };

  const event = await prisma.event.findUnique({
    where: { id: parsedId.data, deletedAt: null },
    select: { id: true, slug: true, status: true, visibility: true, ownerId: true, deletedAt: true },
  });
  if (!event) return { error: "Event not found" };

  const roles = await prisma.eventRole.findMany({
    where: { eventId: event.id, userId: dbUser.id },
    select: { role: true, status: true },
  });

  if (!canViewEvent(event, { id: dbUser.id, isAdmin: dbUser.isAdmin }, roles)) {
    return { error: "Event not found" };
  }

  const hasAcceptedRole =
    event.ownerId === dbUser.id ||
    roles.some((r) => r.status === "accepted");
  if (!hasAcceptedRole) return { error: "Must be part of this event" };

  const question = await prisma.question.create({
    data: { eventId: event.id, authorId: dbUser.id, body: trimmed },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    entity: "question",
    entityId: question.id,
    action: "created",
  });

  revalidatePath(`/events/${event.slug}`);
  return { success: true };
}

export async function answerQuestion(questionId: string, body: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(questionId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const trimmed = typeof body === "string" ? body.trim() : "";
  if (!trimmed) return { error: "Answer is required" };
  if (trimmed.length > 2000) return { error: "Answer must be 2000 characters or less" };

  const question = await prisma.question.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true, ownerId: true } } },
  });
  if (!question || question.event.deletedAt !== null) {
    return { error: "Question not found" };
  }

  const canAnswerRole = await prisma.eventRole.findFirst({
    where: {
      eventId: question.eventId,
      userId: dbUser.id,
      role: { in: ["organizer", "co_organizer", "judge", "mentor"] },
      status: "accepted",
    },
  });
  if (!canAnswerRole && question.event.ownerId !== dbUser.id) {
    return { error: "Only organizers, judges, and mentors can answer" };
  }

  const answer = await prisma.answer.create({
    data: { questionId: question.id, authorId: dbUser.id, body: trimmed },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: question.eventId,
    entity: "answer",
    entityId: answer.id,
    action: "created",
  });

  revalidatePath(`/events/${question.event.slug}`);
  return { success: true };
}

export async function upvoteQuestion(questionId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `qa:${dbUser.id}`);
  if (!rl.allowed) return { error: "Too many requests. Please try again later." };

  const parsedId = uuidSchema.safeParse(questionId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const question = await prisma.question.findUnique({
    where: { id: parsedId.data },
    include: {
      event: {
        select: { id: true, slug: true, status: true, visibility: true, ownerId: true, deletedAt: true },
      },
    },
  });
  if (!question || question.event.deletedAt !== null) {
    return { error: "Question not found" };
  }

  const roles = await prisma.eventRole.findMany({
    where: { eventId: question.eventId, userId: dbUser.id },
    select: { role: true, status: true },
  });
  if (!canViewEvent(question.event, { id: dbUser.id, isAdmin: dbUser.isAdmin }, roles)) {
    return { error: "Question not found" };
  }

  const hasAcceptedRole =
    question.event.ownerId === dbUser.id ||
    roles.some((r) => r.status === "accepted");
  if (!hasAcceptedRole) {
    return { error: "Must be part of this event to upvote" };
  }

  if (!recordUpvote(dbUser.id, question.id)) {
    return { error: "You have already upvoted this question" };
  }

  await prisma.question.update({
    where: { id: question.id },
    data: { upvotes: { increment: 1 } },
  });

  revalidatePath(`/events/${question.event.slug}`);
  return { success: true };
}

export async function deleteQuestion(questionId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(questionId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const question = await prisma.question.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true, ownerId: true } } },
  });
  if (!question || question.event.deletedAt !== null) {
    return { error: "Question not found" };
  }

  const isAuthor = question.authorId === dbUser.id;
  const isOrg = await prisma.eventRole.findFirst({
    where: {
      eventId: question.eventId,
      userId: dbUser.id,
      role: { in: ["organizer", "co_organizer"] },
      status: "accepted",
    },
  });
  if (!isAuthor && !isOrg && question.event.ownerId !== dbUser.id) {
    return { error: "Not authorized" };
  }

  await prisma.question.delete({ where: { id: question.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: question.eventId,
    entity: "question",
    entityId: question.id,
    action: "deleted",
  });

  revalidatePath(`/events/${question.event.slug}`);
  return { success: true };
}
