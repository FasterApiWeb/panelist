"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { resolveReportSchema, submitReportSchema } from "@/lib/validation";
import { prisma } from "@panelist/db";
import { logger } from "@panelist/shared";
import { logAudit, type ActionResult } from "./shared";

async function targetExists(
  targetType: "submission" | "user" | "team" | "event",
  targetId: string,
): Promise<boolean> {
  switch (targetType) {
    case "event":
      return Boolean(
        await prisma.event.findUnique({
          where: { id: targetId, deletedAt: null },
          select: { id: true },
        }),
      );
    case "submission":
      return Boolean(
        await prisma.submission.findUnique({
          where: { id: targetId },
          select: { id: true },
        }),
      );
    case "team":
      return Boolean(
        await prisma.team.findUnique({
          where: { id: targetId },
          select: { id: true },
        }),
      );
    case "user":
      return Boolean(
        await prisma.user.findUnique({
          where: { id: targetId },
          select: { id: true },
        }),
      );
  }
}

export async function submitReport(data: {
  targetType: string;
  targetId: string;
  reason: string;
}): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `report:${dbUser.id}`);
  if (!rl.allowed) {
    logger.warn("report.submitted", {
      actorId: dbUser.id,
      outcome: "rate_limited",
    });
    return { error: "Too many requests. Please try again later." };
  }

  const parsed = submitReportSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const exists = await targetExists(parsed.data.targetType, parsed.data.targetId);
  if (!exists) {
    return { error: "Reported target not found" };
  }

  const existing = await prisma.report.findFirst({
    where: {
      reporterId: dbUser.id,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      status: "pending",
    },
  });
  if (existing) return { error: "You already have a pending report for this" };

  const report = await prisma.report.create({
    data: {
      reporterId: dbUser.id,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      reason: parsed.data.reason,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    entity: "report",
    entityId: report.id,
    action: "submitted",
    after: { targetType: parsed.data.targetType, targetId: parsed.data.targetId },
  });

  logger.info("report.submitted", {
    actorId: dbUser.id,
    outcome: "success",
    metadata: {
      reportId: report.id,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
    },
  });

  return { success: true };
}

export async function resolveReport(
  reportId: string,
  data: { status: string; action?: string },
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = resolveReportSchema.safeParse({ reportId, ...data });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const report = await prisma.report.findUnique({
    where: { id: parsed.data.reportId },
  });
  if (!report) return { error: "Report not found" };
  if (report.status !== "pending") return { error: "Report already resolved" };

  const adminCheck = await prisma.user.findUnique({
    where: { id: dbUser.id },
    select: { isAdmin: true },
  });
  if (!adminCheck?.isAdmin) {
    logger.warn("report.resolved", {
      actorId: dbUser.id,
      outcome: "denied",
      metadata: { reportId: report.id },
    });
    return { error: "Only admins can resolve reports" };
  }

  await prisma.report.update({
    where: { id: report.id },
    data: {
      status: parsed.data.status,
      action: parsed.data.action || null,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    entity: "report",
    entityId: report.id,
    action: "resolved",
    before: { status: report.status },
    after: { status: parsed.data.status, action: parsed.data.action ?? null },
  });

  logger.info("report.resolved", {
    actorId: dbUser.id,
    outcome: "success",
    metadata: { reportId: report.id, status: parsed.data.status },
  });

  revalidatePath("/admin");
  return { success: true };
}
