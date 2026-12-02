"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

export async function castVote(
  eventId: string,
  submissionId: string,
  slug: string
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { status: true },
  });
  if (!event) return { error: "Event not found" };
  if (event.status !== "judging" && event.status !== "live")
    return { error: "Voting is not open" };

  const role = await prisma.eventRole.findFirst({
    where: { eventId, userId: dbUser.id, status: "accepted" },
  });
  if (!role) return { error: "You must be a participant to vote" };

  const existing = await prisma.audienceVote.findUnique({
    where: { eventId_userId: { eventId, userId: dbUser.id } },
  });
  if (existing) return { error: "You have already voted" };

  await prisma.audienceVote.create({
    data: { eventId, userId: dbUser.id, submissionId },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "audience_vote",
    entityId: submissionId,
    action: "cast",
  });
  revalidatePath(`/events/${slug}`);
  return { success: true };
}

export async function removeVote(
  eventId: string,
  slug: string
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const existing = await prisma.audienceVote.findUnique({
    where: { eventId_userId: { eventId, userId: dbUser.id } },
  });
  if (!existing) return { error: "No vote to remove" };

  await prisma.audienceVote.delete({
    where: { id: existing.id },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "audience_vote",
    entityId: existing.id,
    action: "removed",
  });
  revalidatePath(`/events/${slug}`);
  return { success: true };
}
