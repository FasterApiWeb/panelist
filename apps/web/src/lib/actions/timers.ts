"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { logAudit, requireOrganizerOrFail } from "./shared";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean; id?: string };

export async function createTimer(
  eventId: string,
  data: { name: string; durationMinutes: number; graceMinutes?: number }
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const authErr = await requireOrganizerOrFail(eventId, dbUser.id);
  if (authErr) return authErr;

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const endsAt = new Date(Date.now() + data.durationMinutes * 60_000);

  const timer = await prisma.timer.create({
    data: {
      eventId,
      name: data.name || "Main",
      endsAt,
      graceMinutes: data.graceMinutes ?? 0,
    },
  });

  await prisma.timerLog.create({
    data: { timerId: timer.id, action: "start", actorId: dbUser.id },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "timer",
    entityId: timer.id,
    action: "created",
    after: { name: data.name, durationMinutes: data.durationMinutes },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, id: timer.id };
}

export async function pauseTimer(timerId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const timer = await prisma.timer.findUnique({
    where: { id: timerId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!timer) return { error: "Timer not found" };
  if (timer.pausedAt) return { error: "Timer is already paused" };

  const authErr = await requireOrganizerOrFail(timer.eventId, dbUser.id);
  if (authErr) return authErr;

  await prisma.timer.update({
    where: { id: timerId },
    data: { pausedAt: new Date() },
  });

  await prisma.timerLog.create({
    data: { timerId, action: "pause", actorId: dbUser.id },
  });

  revalidatePath(`/events/${timer.event.slug}/manage`);
  return { success: true };
}

export async function resumeTimer(timerId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const timer = await prisma.timer.findUnique({
    where: { id: timerId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!timer) return { error: "Timer not found" };
  if (!timer.pausedAt) return { error: "Timer is not paused" };

  const authErr = await requireOrganizerOrFail(timer.eventId, dbUser.id);
  if (authErr) return authErr;

  const pausedDuration = Date.now() - timer.pausedAt.getTime();
  const newEndsAt = new Date(timer.endsAt.getTime() + pausedDuration);

  await prisma.timer.update({
    where: { id: timerId },
    data: { endsAt: newEndsAt, pausedAt: null },
  });

  await prisma.timerLog.create({
    data: { timerId, action: "resume", actorId: dbUser.id },
  });

  revalidatePath(`/events/${timer.event.slug}/manage`);
  return { success: true };
}

export async function deleteTimer(timerId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const timer = await prisma.timer.findUnique({
    where: { id: timerId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!timer) return { error: "Timer not found" };

  const authErr = await requireOrganizerOrFail(timer.eventId, dbUser.id);
  if (authErr) return authErr;

  await prisma.timer.delete({ where: { id: timerId } });

  await logAudit({
    actorId: dbUser.id,
    eventId: timer.eventId,
    entity: "timer",
    entityId: timerId,
    action: "deleted",
    before: { name: timer.name },
  });

  revalidatePath(`/events/${timer.event.slug}/manage`);
  return { success: true };
}
