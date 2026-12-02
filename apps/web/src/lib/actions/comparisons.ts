"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { logAudit } from "./shared";
import type { ActionResult } from "./shared";

export async function submitComparison(data: {
  trackId: string;
  winnerId: string;
  loserId: string;
}): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (data.winnerId === data.loserId) {
    return { error: "Winner and loser must be different submissions" };
  }

  const track = await prisma.track.findUnique({
    where: { id: data.trackId },
    select: { eventId: true, event: { select: { slug: true, status: true } } },
  });
  if (!track) return { error: "Track not found" };
  if (!["judging", "live"].includes(track.event.status)) {
    return { error: "Comparisons can only be made during judging" };
  }

  const isJudge = await prisma.eventRole.findFirst({
    where: {
      eventId: track.eventId,
      userId: dbUser.id,
      role: "judge",
      status: "accepted",
    },
  });
  if (!isJudge) return { error: "Only judges can make comparisons" };

  const existing = await prisma.comparison.findFirst({
    where: {
      judgeId: dbUser.id,
      trackId: data.trackId,
      OR: [
        { winnerId: data.winnerId, loserId: data.loserId },
        { winnerId: data.loserId, loserId: data.winnerId },
      ],
    },
  });
  if (existing) return { error: "You already compared these two submissions" };

  const comparison = await prisma.comparison.create({
    data: {
      judgeId: dbUser.id,
      trackId: data.trackId,
      winnerId: data.winnerId,
      loserId: data.loserId,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: track.eventId,
    entity: "comparison",
    entityId: comparison.id,
    action: "submitted",
    after: { winnerId: data.winnerId, loserId: data.loserId },
  });

  revalidatePath(`/events/${track.event.slug}`);
  return { success: true };
}

export async function getComparisonPair(
  eventId: string,
  trackId: string,
  judgeId: string
): Promise<{ submissionA: { id: string; title: string; team: string }; submissionB: { id: string; title: string; team: string } } | null> {
  const submissions = await prisma.submission.findMany({
    where: { eventId, stage: "submitted", submissionTracks: { some: { trackId } } },
    select: { id: true, title: true, team: { select: { name: true } } },
  });

  if (submissions.length < 2) return null;

  const existing = await prisma.comparison.findMany({
    where: { judgeId, trackId },
    select: { winnerId: true, loserId: true },
  });

  const comparedPairs = new Set(
    existing.map((c) => [c.winnerId, c.loserId].sort().join("-"))
  );

  for (let i = 0; i < submissions.length; i++) {
    for (let j = i + 1; j < submissions.length; j++) {
      const key = [submissions[i].id, submissions[j].id].sort().join("-");
      if (!comparedPairs.has(key)) {
        return {
          submissionA: { id: submissions[i].id, title: submissions[i].title, team: submissions[i].team.name },
          submissionB: { id: submissions[j].id, title: submissions[j].title, team: submissions[j].team.name },
        };
      }
    }
  }

  return null;
}
