"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { requireOrganizerOrFail, logAudit } from "./shared";
import type { ActionResult } from "./shared";

export async function submitAppeal(
  resultId: string,
  reason: string
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!reason || reason.trim().length === 0) {
    return { error: "Appeal reason is required" };
  }
  if (reason.length > 2000) {
    return { error: "Reason must be 2000 characters or less" };
  }

  const result = await prisma.result.findUnique({
    where: { id: resultId },
    include: {
      submission: { select: { teamId: true } },
      event: { select: { slug: true, status: true } },
    },
  });
  if (!result) return { error: "Result not found" };
  if (result.event.status !== "results") {
    return { error: "Appeals can only be submitted during the results phase" };
  }

  const isMember = await prisma.teamMember.findFirst({
    where: { teamId: result.submission.teamId, userId: dbUser.id },
  });
  if (!isMember) return { error: "Only team members can appeal their results" };

  const existing = await prisma.appeal.findFirst({
    where: { resultId, teamId: result.submission.teamId },
  });
  if (existing) return { error: "An appeal has already been submitted for this result" };

  const appeal = await prisma.appeal.create({
    data: {
      resultId,
      teamId: result.submission.teamId,
      reason: reason.trim(),
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: result.eventId,
    entity: "appeal",
    entityId: appeal.id,
    action: "submitted",
    after: { resultId, reason: reason.trim() },
  });

  revalidatePath(`/events/${result.event.slug}`);
  return { success: true };
}

export async function decideAppeal(
  appealId: string,
  decision: string
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!decision || decision.trim().length === 0) {
    return { error: "Decision is required" };
  }

  const appeal = await prisma.appeal.findUnique({
    where: { id: appealId },
    include: {
      result: {
        include: { event: { select: { id: true, slug: true } } },
      },
    },
  });
  if (!appeal) return { error: "Appeal not found" };
  if (appeal.decision) return { error: "Appeal already decided" };

  const authCheck = await requireOrganizerOrFail(appeal.result.event.id, dbUser.id);
  if (authCheck) return authCheck;

  await prisma.appeal.update({
    where: { id: appealId },
    data: {
      decision: decision.trim(),
      decidedBy: dbUser.id,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: appeal.result.event.id,
    entity: "appeal",
    entityId: appealId,
    action: "decided",
    after: { decision: decision.trim() },
  });

  revalidatePath(`/events/${appeal.result.event.slug}/manage`);
  return { success: true };
}
