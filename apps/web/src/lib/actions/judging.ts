"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { scoreSubmissionSchema, uuidSchema } from "@/lib/validation";
import { requireOrganizer, logAudit } from "./shared";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean };

export async function autoAssignJudges(eventId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  if (!(await requireOrganizer(parsedId.data, dbUser.id))) {
    return { error: "Not authorized" };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsedId.data, deletedAt: null },
    select: { slug: true, status: true },
  });
  if (!event) return { error: "Event not found" };
  if (!["submissions_closed", "judging"].includes(event.status)) {
    return { error: "Event must be in 'submissions closed' or 'judging' state" };
  }

  const judges = await prisma.eventRole.findMany({
    where: { eventId: parsedId.data, role: "judge", status: "accepted" },
    select: { userId: true },
  });
  if (judges.length === 0) return { error: "No accepted judges" };

  const submissions = await prisma.submission.findMany({
    where: {
      eventId: parsedId.data,
      stage: { in: ["submitted", "shortlisted", "finalist"] },
    },
    include: { submissionTracks: true },
  });
  if (submissions.length === 0) return { error: "No submissions to judge" };

  const conflicts = await prisma.conflict.findMany({
    where: { judgeId: { in: judges.map((j) => j.userId) } },
  });

  const conflictSet = new Set(
    conflicts.map((c) => `${c.judgeId}:${c.submissionId || ""}`),
  );

  const existingAssignments = await prisma.assignment.findMany({
    where: { submission: { eventId: parsedId.data } },
    select: { judgeId: true, submissionId: true, trackId: true },
  });
  const existingSet = new Set(
    existingAssignments.map((a) => `${a.judgeId}:${a.submissionId}:${a.trackId}`),
  );

  const judgesPerProject = Math.min(3, judges.length);
  const assignments: { judgeId: string; submissionId: string; trackId: string }[] = [];
  const judgeCounts: Record<string, number> = {};
  judges.forEach((j) => {
    judgeCounts[j.userId] = 0;
  });

  existingAssignments.forEach((a) => {
    if (judgeCounts[a.judgeId] !== undefined) judgeCounts[a.judgeId]++;
  });

  for (const submission of submissions) {
    for (const st of submission.submissionTracks) {
      let assigned = 0;
      const sortedJudges = [...judges].sort(
        (a, b) => (judgeCounts[a.userId] || 0) - (judgeCounts[b.userId] || 0),
      );

      for (const judge of sortedJudges) {
        if (assigned >= judgesPerProject) break;
        const key = `${judge.userId}:${submission.id}:${st.trackId}`;
        if (existingSet.has(key)) {
          assigned++;
          continue;
        }
        if (conflictSet.has(`${judge.userId}:${submission.id}`)) continue;

        assignments.push({
          judgeId: judge.userId,
          submissionId: submission.id,
          trackId: st.trackId,
        });
        judgeCounts[judge.userId] = (judgeCounts[judge.userId] || 0) + 1;
        assigned++;
      }
    }
  }

  if (assignments.length > 0) {
    await prisma.assignment.createMany({ data: assignments, skipDuplicates: true });
  }

  await logAudit({
    actorId: dbUser.id,
    eventId: parsedId.data,
    entity: "assignment",
    entityId: parsedId.data,
    action: "auto_assigned",
    after: { count: assignments.length },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}

export async function scoreSubmission(
  assignmentId: string,
  scores: { criterionId: string; value: number }[],
  feedback?: { teamVisible?: string; privateNote?: string },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = scoreSubmissionSchema.safeParse({
    assignmentId,
    scores,
    feedback,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const assignment = await prisma.assignment.findUnique({
    where: { id: parsed.data.assignmentId },
    include: {
      submission: {
        include: {
          event: { select: { slug: true, status: true, deletedAt: true } },
        },
      },
      track: { include: { rubric: { include: { criteria: true } } } },
    },
  });
  if (!assignment || assignment.submission.event.deletedAt !== null) {
    return { error: "Assignment not found" };
  }
  if (assignment.judgeId !== dbUser.id) return { error: "Not your assignment" };
  if (assignment.submission.event.status !== "judging") {
    return { error: "Judging is not active" };
  }

  const rubric = assignment.track.rubric;
  if (!rubric) return { error: "No rubric for this track" };

  for (const score of parsed.data.scores) {
    const criterion = rubric.criteria.find((c) => c.id === score.criterionId);
    if (!criterion) return { error: `Invalid criterion: ${score.criterionId}` };
    if (
      !Number.isInteger(score.value) ||
      score.value < criterion.min ||
      score.value > criterion.max
    ) {
      return {
        error: `Score for "${criterion.name}" must be an integer between ${criterion.min} and ${criterion.max}`,
      };
    }
  }

  for (const score of parsed.data.scores) {
    await prisma.score.upsert({
      where: {
        assignmentId_criterionId: {
          assignmentId: assignment.id,
          criterionId: score.criterionId,
        },
      },
      create: {
        assignmentId: assignment.id,
        criterionId: score.criterionId,
        value: score.value,
      },
      update: { value: score.value },
    });
  }

  if (parsed.data.feedback) {
    await prisma.feedback.upsert({
      where: { assignmentId: assignment.id },
      create: {
        assignmentId: assignment.id,
        teamVisibleText: parsed.data.feedback.teamVisible || "",
        privateNote: parsed.data.feedback.privateNote || "",
      },
      update: {
        teamVisibleText: parsed.data.feedback.teamVisible || "",
        privateNote: parsed.data.feedback.privateNote || "",
      },
    });
  }

  const allCriteriaScored = rubric.criteria.every((c) =>
    parsed.data.scores.some((s) => s.criterionId === c.id),
  );
  if (allCriteriaScored) {
    await prisma.assignment.update({
      where: { id: assignment.id },
      data: { status: "done" },
    });
  }

  await logAudit({
    actorId: dbUser.id,
    eventId: assignment.submission.eventId,
    entity: "score",
    entityId: assignment.id,
    action: "scored",
    after: { scores: parsed.data.scores },
  });

  revalidatePath(`/events/${assignment.submission.event.slug}/manage`);
  return { success: true };
}

export async function finalizeResults(eventId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(eventId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  if (!(await requireOrganizer(parsedId.data, dbUser.id))) {
    return { error: "Not authorized" };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsedId.data, deletedAt: null },
    select: { slug: true, status: true },
  });
  if (!event) return { error: "Event not found" };
  if (event.status !== "judging") {
    return { error: "Event must be in judging state" };
  }

  const tracks = await prisma.track.findMany({
    where: { eventId: parsedId.data },
    include: { rubric: { include: { criteria: true } } },
  });

  await prisma.result.deleteMany({ where: { eventId: parsedId.data } });

  for (const track of tracks) {
    if (!track.rubric) continue;

    const submissions = await prisma.submission.findMany({
      where: {
        eventId: parsedId.data,
        submissionTracks: { some: { trackId: track.id } },
        stage: { in: ["submitted", "shortlisted", "finalist"] },
      },
      include: {
        assignments: {
          where: { trackId: track.id, status: "done" },
          include: { scores: true },
        },
      },
    });

    const scored: { submissionId: string; raw: number }[] = [];

    for (const submission of submissions) {
      if (submission.assignments.length === 0) continue;

      let totalWeighted = 0;
      let judgeCount = 0;

      for (const assignment of submission.assignments) {
        let weightedScore = 0;
        let totalWeight = 0;

        for (const criterion of track.rubric.criteria) {
          const score = assignment.scores.find(
            (s) => s.criterionId === criterion.id,
          );
          if (score) {
            weightedScore += score.value * criterion.weight;
            totalWeight += criterion.weight;
          }
        }

        if (totalWeight > 0) {
          totalWeighted += weightedScore / totalWeight;
          judgeCount++;
        }
      }

      if (judgeCount > 0) {
        scored.push({
          submissionId: submission.id,
          raw: totalWeighted / judgeCount,
        });
      }
    }

    scored.sort((a, b) => b.raw - a.raw);

    for (let i = 0; i < scored.length; i++) {
      await prisma.result.create({
        data: {
          eventId: parsedId.data,
          trackId: track.id,
          submissionId: scored[i].submissionId,
          raw: scored[i].raw,
          rank: i + 1,
        },
      });
    }
  }

  await logAudit({
    actorId: dbUser.id,
    eventId: parsedId.data,
    entity: "result",
    entityId: parsedId.data,
    action: "finalized",
  });

  revalidatePath(`/events/${event.slug}/manage`);
  revalidatePath(`/events/${event.slug}`);
  return { success: true };
}
