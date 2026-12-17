"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { requireOrganizerOrFail, logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

export async function submitTalk(
  eventId: string,
  data: { title: string; abstract?: string; format: string }
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!data.title.trim()) return { error: "Title is required" };

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { slug: true, type: true, status: true },
  });
  if (!event) return { error: "Event not found" };
  if (event.type !== "conference") return { error: "Not a conference" };

  const role = await prisma.eventRole.findFirst({
    where: { eventId, userId: dbUser.id, status: "accepted" },
  });
  if (!role) return { error: "You must be registered" };

  const talk = await prisma.talk.create({
    data: {
      eventId,
      title: data.title.trim(),
      abstract: data.abstract?.trim() || null,
      format: data.format as "talk" | "workshop" | "panel",
    },
  });

  await prisma.talkSpeaker.create({
    data: { talkId: talk.id, userId: dbUser.id },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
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
  status: string
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const talk = await prisma.talk.findUnique({
    where: { id: talkId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!talk) return { error: "Talk not found" };

  const authErr = await requireOrganizerOrFail(talk.event.id, dbUser.id);
  if (authErr) return authErr;

  const before = talk.status;
  await prisma.talk.update({
    where: { id: talkId },
    data: { status: status as "submitted" | "accepted" | "rejected" | "waitlisted" | "confirmed" },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: talk.event.id,
    entity: "talk",
    entityId: talkId,
    action: "status_updated",
    before: { status: before },
    after: { status },
  });

  revalidatePath(`/events/${talk.event.slug}/manage`);
  return { success: true };
}

export async function scheduleTalk(
  talkId: string,
  data: { room?: string; startsAt?: string }
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const talk = await prisma.talk.findUnique({
    where: { id: talkId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!talk) return { error: "Talk not found" };

  const authErr = await requireOrganizerOrFail(talk.event.id, dbUser.id);
  if (authErr) return authErr;

  await prisma.talk.update({
    where: { id: talkId },
    data: {
      room: data.room || null,
      startsAt: data.startsAt ? new Date(data.startsAt) : null,
    },
  });

  revalidatePath(`/events/${talk.event.slug}/manage`);
  return { success: true };
}

export async function deleteTalk(talkId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const talk = await prisma.talk.findUnique({
    where: { id: talkId },
    include: {
      event: { select: { id: true, slug: true } },
      speakers: { select: { userId: true } },
    },
  });
  if (!talk) return { error: "Talk not found" };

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

  await prisma.talk.delete({ where: { id: talkId } });

  await logAudit({
    actorId: dbUser.id,
    eventId: talk.event.id,
    entity: "talk",
    entityId: talkId,
    action: "deleted",
  });

  revalidatePath(`/events/${talk.event.slug}/manage`);
  return { success: true };
}
