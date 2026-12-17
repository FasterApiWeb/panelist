"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { submitComparisonSchema } from "@/lib/validation";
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

  const parsed = submitComparisonSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  if (parsed.data.winnerId === parsed.data.loserId) {
    return { error: "Winner and loser must be different submissions" };
  }

  const track = await prisma.track.findUnique({
    where: { id: parsed.data.trackId },
    select: {
      eventId: true,
      event: { select: { slug: true, status: true, deletedAt: true } },
    },
  });
  if (!track || track.event.deletedAt !== null) {
    return { error: "Track not found" };
  }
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

  const validSubmissionsCount = await prisma.submission.count({
    where: {
      id: { in: [parsed.data.winnerId, parsed.data.loserId] },
      eventId: track.eventId,
      stage: { in: ["submitted", "shortlisted", "finalist"] },
      submissionTracks: { some: { trackId: parsed.data.trackId } },
    },
  });
  if (validSubmissionsCount !== 2) {
    return { error: "Both submissions must belong to this event and track" };
  }

  const existing = await prisma.comparison.findFirst({
    where: {
      judgeId: dbUser.id,
      trackId: parsed.data.trackId,
      OR: [
        { winnerId: parsed.data.winnerId, loserId: parsed.data.loserId },
        { winnerId: parsed.data.loserId, loserId: parsed.data.winnerId },
      ],
    },
  });
  if (existing) return { error: "You already compared these two submissions" };

  const comparison = await prisma.comparison.create({
    data: {
      judgeId: dbUser.id,
      trackId: parsed.data.trackId,
      winnerId: parsed.data.winnerId,
      loserId: parsed.data.loserId,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: track.eventId,
    entity: "comparison",
    entityId: comparison.id,
    action: "submitted",
    after: { winnerId: parsed.data.winnerId, loserId: parsed.data.loserId },
  });

  revalidatePath(`/events/${track.event.slug}`);
  return { success: true };
}
