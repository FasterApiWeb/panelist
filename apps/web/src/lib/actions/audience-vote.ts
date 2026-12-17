"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { uuidSchema } from "@/lib/validation";
import { prisma } from "@panelist/db";
import { logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

export async function castVote(
  eventId: string,
  submissionId: string,
  slug: string,
): Promise<Result> {
  void slug;
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `vote:${dbUser.id}`);
  if (!rl.allowed) {
    return { error: "Too many requests. Please try again later." };
  }

  const parsedEventId = uuidSchema.safeParse(eventId);
  if (!parsedEventId.success) return { error: parsedEventId.error.issues[0].message };
  const parsedSubId = uuidSchema.safeParse(submissionId);
  if (!parsedSubId.success) return { error: parsedSubId.error.issues[0].message };

  const event = await prisma.event.findUnique({
    where: { id: parsedEventId.data, deletedAt: null },
    select: { status: true, slug: true },
  });
  if (!event) return { error: "Event not found" };
  if (event.status !== "judging" && event.status !== "live") {
    return { error: "Voting is not open" };
  }

  const role = await prisma.eventRole.findFirst({
    where: { eventId: parsedEventId.data, userId: dbUser.id, status: "accepted" },
  });
  if (!role) return { error: "You must be a participant to vote" };

  const submission = await prisma.submission.findFirst({
    where: {
      id: parsedSubId.data,
      eventId: parsedEventId.data,
      stage: { in: ["submitted", "shortlisted", "finalist"] },
    },
    select: { id: true },
  });
  if (!submission) return { error: "Submission not found in this event" };

  const existing = await prisma.audienceVote.findUnique({
    where: { eventId_userId: { eventId: parsedEventId.data, userId: dbUser.id } },
  });
  if (existing) return { error: "You have already voted" };

  await prisma.audienceVote.create({
    data: {
      eventId: parsedEventId.data,
      userId: dbUser.id,
      submissionId: parsedSubId.data,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsedEventId.data,
    entity: "audience_vote",
    entityId: parsedSubId.data,
    action: "cast",
  });
  revalidatePath(`/events/${event.slug}`);
  return { success: true };
}

export async function removeVote(
  eventId: string,
  slug: string,
): Promise<Result> {
  void slug;
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedEventId = uuidSchema.safeParse(eventId);
  if (!parsedEventId.success) return { error: parsedEventId.error.issues[0].message };

  const event = await prisma.event.findUnique({
    where: { id: parsedEventId.data, deletedAt: null },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const existing = await prisma.audienceVote.findUnique({
    where: { eventId_userId: { eventId: parsedEventId.data, userId: dbUser.id } },
  });
  if (!existing) return { error: "No vote to remove" };

  await prisma.audienceVote.delete({
    where: { id: existing.id },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsedEventId.data,
    entity: "audience_vote",
    entityId: existing.id,
    action: "removed",
  });
  revalidatePath(`/events/${event.slug}`);
  return { success: true };
}
