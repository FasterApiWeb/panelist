"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean };

export async function askQuestion(eventId: string, body: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!body.trim()) return { error: "Question is required" };

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { slug: true, status: true },
  });
  if (!event) return { error: "Event not found" };

  const hasRole = await prisma.eventRole.findFirst({
    where: { eventId, userId: dbUser.id, status: "accepted" },
  });
  if (!hasRole) return { error: "Must be part of this event" };

  await prisma.question.create({
    data: { eventId, authorId: dbUser.id, body: body.trim() },
  });

  revalidatePath(`/events/${event.slug}`);
  return { success: true };
}

export async function answerQuestion(questionId: string, body: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!body.trim()) return { error: "Answer is required" };

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!question) return { error: "Question not found" };

  const isOrgOrMentor = await prisma.eventRole.findFirst({
    where: {
      eventId: question.eventId,
      userId: dbUser.id,
      role: { in: ["organizer", "co_organizer", "mentor"] },
      status: "accepted",
    },
  });
  if (!isOrgOrMentor) return { error: "Only organizers and mentors can answer" };

  await prisma.answer.create({
    data: { questionId, authorId: dbUser.id, body: body.trim() },
  });

  revalidatePath(`/events/${question.event.slug}`);
  return { success: true };
}

export async function upvoteQuestion(questionId: string): Promise<Result> {
  const user = await requireUser();
  await ensureDbUser(user);

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { event: { select: { slug: true } } },
  });
  if (!question) return { error: "Question not found" };

  await prisma.question.update({
    where: { id: questionId },
    data: { upvotes: { increment: 1 } },
  });

  revalidatePath(`/events/${question.event.slug}`);
  return { success: true };
}

export async function deleteQuestion(questionId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!question) return { error: "Question not found" };

  const isAuthor = question.authorId === dbUser.id;
  const isOrg = await prisma.eventRole.findFirst({
    where: {
      eventId: question.eventId,
      userId: dbUser.id,
      role: { in: ["organizer", "co_organizer"] },
      status: "accepted",
    },
  });
  if (!isAuthor && !isOrg) return { error: "Not authorized" };

  await prisma.question.delete({ where: { id: questionId } });

  revalidatePath(`/events/${question.event.slug}`);
  return { success: true };
}
