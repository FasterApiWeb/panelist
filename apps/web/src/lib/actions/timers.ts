"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { createTimerSchema, uuidSchema } from "@/lib/validation";
import { logAudit, requireOrganizerOrFail } from "./shared";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean; id?: string };

export async function createTimer(
  eventId: string,
  data: { name: string; durationMinutes: number; graceMinutes?: number },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = createTimerSchema.safeParse({
    eventId,
    name: data.name || "Main",
    durationMinutes: data.durationMinutes,
    graceMinutes: data.graceMinutes,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId, deletedAt: null },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(parsed.data.eventId, dbUser.id);
  if (authErr) return authErr;

  const endsAt = new Date(Date.now() + parsed.data.durationMinutes * 60_000);

  const timer = await prisma.timer.create({
    data: {
      eventId: parsed.data.eventId,
      name: parsed.data.name,
      endsAt,
      graceMinutes: parsed.data.graceMinutes ?? 0,
    },
  });

  await prisma.timerLog.create({
    data: { timerId: timer.id, action: "start", actorId: dbUser.id },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsed.data.eventId,
    entity: "timer",
    entityId: timer.id,
    action: "created",
    after: {
      name: parsed.data.name,
      durationMinutes: parsed.data.durationMinutes,
    },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, id: timer.id };
}

export async function pauseTimer(timerId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(timerId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const timer = await prisma.timer.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!timer || timer.event.deletedAt !== null) return { error: "Timer not found" };
  if (timer.pausedAt) return { error: "Timer is already paused" };

  const authErr = await requireOrganizerOrFail(timer.eventId, dbUser.id);
  if (authErr) return authErr;

  await prisma.timer.update({
    where: { id: timer.id },
    data: { pausedAt: new Date() },
  });

  await prisma.timerLog.create({
    data: { timerId: timer.id, action: "pause", actorId: dbUser.id },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: timer.eventId,
    entity: "timer",
    entityId: timer.id,
    action: "paused",
  });

  revalidatePath(`/events/${timer.event.slug}/manage`);
  return { success: true };
}

export async function resumeTimer(timerId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(timerId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const timer = await prisma.timer.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!timer || timer.event.deletedAt !== null) return { error: "Timer not found" };
  if (!timer.pausedAt) return { error: "Timer is not paused" };

  const authErr = await requireOrganizerOrFail(timer.eventId, dbUser.id);
  if (authErr) return authErr;

  const pausedDuration = Date.now() - timer.pausedAt.getTime();
  const newEndsAt = new Date(timer.endsAt.getTime() + pausedDuration);

  await prisma.timer.update({
    where: { id: timer.id },
    data: { endsAt: newEndsAt, pausedAt: null },
  });

  await prisma.timerLog.create({
    data: { timerId: timer.id, action: "resume", actorId: dbUser.id },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: timer.eventId,
    entity: "timer",
    entityId: timer.id,
    action: "resumed",
  });

  revalidatePath(`/events/${timer.event.slug}/manage`);
  return { success: true };
}

export async function deleteTimer(timerId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(timerId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const timer = await prisma.timer.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!timer || timer.event.deletedAt !== null) return { error: "Timer not found" };

  const authErr = await requireOrganizerOrFail(timer.eventId, dbUser.id);
  if (authErr) return authErr;

  await prisma.timer.delete({ where: { id: timer.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: timer.eventId,
    entity: "timer",
    entityId: timer.id,
    action: "deleted",
    before: { name: timer.name },
  });

  revalidatePath(`/events/${timer.event.slug}/manage`);
  return { success: true };
}
