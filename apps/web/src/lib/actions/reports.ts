"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import type { ActionResult } from "./shared";

const VALID_TARGET_TYPES = ["submission", "user", "team", "event"] as const;

export async function submitReport(data: {
  targetType: string;
  targetId: string;
  reason: string;
}): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!VALID_TARGET_TYPES.includes(data.targetType as typeof VALID_TARGET_TYPES[number])) {
    return { error: "Invalid target type" };
  }
  if (!data.reason || data.reason.trim().length === 0) {
    return { error: "Report reason is required" };
  }
  if (data.reason.length > 2000) {
    return { error: "Reason must be 2000 characters or less" };
  }

  const existing = await prisma.report.findFirst({
    where: {
      reporterId: dbUser.id,
      targetType: data.targetType,
      targetId: data.targetId,
      status: "pending",
    },
  });
  if (existing) return { error: "You already have a pending report for this" };

  await prisma.report.create({
    data: {
      reporterId: dbUser.id,
      targetType: data.targetType,
      targetId: data.targetId,
      reason: data.reason.trim(),
    },
  });

  return { success: true };
}

export async function resolveReport(
  reportId: string,
  data: { status: string; action?: string }
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!["reviewed", "dismissed"].includes(data.status)) {
    return { error: "Status must be reviewed or dismissed" };
  }

  const report = await prisma.report.findUnique({ where: { id: reportId } });
  if (!report) return { error: "Report not found" };
  if (report.status !== "pending") return { error: "Report already resolved" };

  const adminCheck = await prisma.user.findUnique({
    where: { id: dbUser.id },
    select: { isAdmin: true },
  });
  if (!adminCheck?.isAdmin) return { error: "Only admins can resolve reports" };

  await prisma.report.update({
    where: { id: reportId },
    data: {
      status: data.status,
      action: data.action?.trim() || null,
    },
  });

  revalidatePath("/admin");
  return { success: true };
}
