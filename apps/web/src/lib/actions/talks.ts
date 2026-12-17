"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import {
  scheduleTalkSchema,
  submitTalkSchema,
  updateTalkStatusSchema,
  uuidSchema,
} from "@/lib/validation";
import { prisma } from "@panelist/db";
import { requireOrganizerOrFail, logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

export async function submitTalk(
  eventId: string,
  data: { title: string; abstract?: string; format: string },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = submitTalkSchema.safeParse({ eventId, ...data });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId, deletedAt: null },
    select: { slug: true, type: true, status: true },
  });
  if (!event) return { error: "Event not found" };
  if (event.type !== "conference") return { error: "Not a conference" };

  const role = await prisma.eventRole.findFirst({
    where: { eventId: parsed.data.eventId, userId: dbUser.id, status: "accepted" },
  });
  if (!role) return { error: "You must be registered" };

  const talk = await prisma.talk.create({
    data: {
      eventId: parsed.data.eventId,
      title: parsed.data.title,
      abstract: parsed.data.abstract || null,
      format: parsed.data.format,
    },
  });

  await prisma.talkSpeaker.create({
    data: { talkId: talk.id, userId: dbUser.id },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsed.data.eventId,
    entity: "talk",
    entityId: talk.id,
    action: "submitted",
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}

export async function updateTalkStatus(
  talkId: string,
  status: string,
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = updateTalkStatusSchema.safeParse({ talkId, status });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const talk = await prisma.talk.findUnique({
    where: { id: parsed.data.talkId },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!talk || talk.event.deletedAt !== null) return { error: "Talk not found" };

  const authErr = await requireOrganizerOrFail(talk.event.id, dbUser.id);
  if (authErr) return authErr;

  const before = talk.status;
  await prisma.talk.update({
    where: { id: talk.id },
    data: { status: parsed.data.status },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: talk.event.id,
    entity: "talk",
    entityId: talk.id,
    action: "status_updated",
    before: { status: before },
    after: { status: parsed.data.status },
  });

  revalidatePath(`/events/${talk.event.slug}/manage`);
  return { success: true };
}

export async function scheduleTalk(
  talkId: string,
  data: { room?: string; startsAt?: string },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = scheduleTalkSchema.safeParse({ talkId, ...data });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const talk = await prisma.talk.findUnique({
    where: { id: parsed.data.talkId },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!talk || talk.event.deletedAt !== null) return { error: "Talk not found" };

  const authErr = await requireOrganizerOrFail(talk.event.id, dbUser.id);
  if (authErr) return authErr;

  await prisma.talk.update({
    where: { id: talk.id },
    data: {
      room: parsed.data.room || null,
      startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: talk.event.id,
    entity: "talk",
    entityId: talk.id,
    action: "scheduled",
    after: { room: parsed.data.room ?? null, startsAt: parsed.data.startsAt ?? null },
  });

  revalidatePath(`/events/${talk.event.slug}/manage`);
  return { success: true };
}

export async function deleteTalk(talkId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(talkId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const talk = await prisma.talk.findUnique({
    where: { id: parsedId.data },
    include: {
      event: { select: { id: true, slug: true, deletedAt: true } },
      speakers: { select: { userId: true } },
    },
  });
  if (!talk || talk.event.deletedAt !== null) return { error: "Talk not found" };

  const isSpeaker = talk.speakers.some((s) => s.userId === dbUser.id);
  const isOrganizer = await prisma.eventRole.findFirst({
    where: {
      eventId: talk.event.id,
      userId: dbUser.id,
      role: { in: ["organizer", "co_organizer"] },
      status: "accepted",
    },
  });
  if (!isSpeaker && !isOrganizer) return { error: "Not authorized" };

  await prisma.talk.delete({ where: { id: talk.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: talk.event.id,
    entity: "talk",
    entityId: talk.id,
    action: "deleted",
  });

  revalidatePath(`/events/${talk.event.slug}/manage`);
  return { success: true };
}
