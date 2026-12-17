// Server-only query helper (never "use server").

import { prisma } from "@panelist/db";

export async function getComparisonPair(
  eventId: string,
  trackId: string,
  judgeId: string,
): Promise<{
  submissionA: { id: string; title: string; team: string };
  submissionB: { id: string; title: string; team: string };
} | null> {
  const submissions = await prisma.submission.findMany({
    where: {
      eventId,
      event: { deletedAt: null },
      stage: { in: ["submitted", "shortlisted", "finalist"] },
      submissionTracks: { some: { trackId } },
    },
    select: { id: true, title: true, team: { select: { name: true } } },
  });

  if (submissions.length < 2) return null;

  const existing = await prisma.comparison.findMany({
    where: { judgeId, trackId, track: { eventId } },
    select: { winnerId: true, loserId: true },
  });

  const comparedPairs = new Set(
    existing.map((c) => [c.winnerId, c.loserId].sort().join("-")),
  );

  for (let i = 0; i < submissions.length; i++) {
    for (let j = i + 1; j < submissions.length; j++) {
      const key = [submissions[i].id, submissions[j].id].sort().join("-");
      if (!comparedPairs.has(key)) {
        return {
          submissionA: {
            id: submissions[i].id,
            title: submissions[i].title,
            team: submissions[i].team.name,
          },
          submissionB: {
            id: submissions[j].id,
            title: submissions[j].title,
            team: submissions[j].team.name,
          },
        };
      }
    }
  }

  return null;
}
