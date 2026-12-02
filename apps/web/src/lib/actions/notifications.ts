"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean };

export async function getNotifications() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  return prisma.notification.findMany({
    where: { userId: dbUser.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}

export async function getUnreadCount() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  return prisma.notification.count({
    where: { userId: dbUser.id, readAt: null },
  });
}

export async function markAsRead(notificationId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const notification = await prisma.notification.findUnique({
    where: { id: notificationId },
  });
  if (!notification) return { error: "Not found" };
  if (notification.userId !== dbUser.id) return { error: "Not authorized" };

  await prisma.notification.update({
    where: { id: notificationId },
    data: { readAt: new Date() },
  });

  revalidatePath("/notifications");
  return { success: true };
}

export async function markAllAsRead(): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  await prisma.notification.updateMany({
    where: { userId: dbUser.id, readAt: null },
    data: { readAt: new Date() },
  });

  revalidatePath("/notifications");
  return { success: true };
}

export async function sendNotification(params: {
  userId: string;
  eventId?: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
}) {
  return prisma.notification.create({
    data: params,
  });
}
