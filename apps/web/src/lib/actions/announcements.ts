"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { logAudit, requireOrganizerOrFail } from "./shared";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean };

export async function createAnnouncement(
  eventId: string,
  data: { body: string; urgent?: boolean; pinned?: boolean; audienceRole?: string }
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const authErr = await requireOrganizerOrFail(eventId, dbUser.id);
  if (authErr) return authErr;

  if (!data.body.trim()) return { error: "Announcement body is required" };

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const announcement = await prisma.announcement.create({
    data: {
      eventId,
      authorId: dbUser.id,
      body: data.body.trim(),
      urgent: data.urgent ?? false,
      pinned: data.pinned ?? false,
      audienceRole: data.audienceRole || null,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "announcement",
    entityId: announcement.id,
    action: "created",
    after: { urgent: data.urgent, pinned: data.pinned },
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}

export async function deleteAnnouncement(announcementId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const announcement = await prisma.announcement.findUnique({
    where: { id: announcementId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!announcement) return { error: "Announcement not found" };

  const authErr = await requireOrganizerOrFail(announcement.eventId, dbUser.id);
  if (authErr) return authErr;

  await prisma.announcement.delete({ where: { id: announcementId } });

  revalidatePath(`/events/${announcement.event.slug}`);
  revalidatePath(`/events/${announcement.event.slug}/manage`);
  return { success: true };
}

export async function togglePin(announcementId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const announcement = await prisma.announcement.findUnique({
    where: { id: announcementId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!announcement) return { error: "Announcement not found" };

  const authErr = await requireOrganizerOrFail(announcement.eventId, dbUser.id);
  if (authErr) return authErr;

  await prisma.announcement.update({
    where: { id: announcementId },
    data: { pinned: !announcement.pinned },
  });

  revalidatePath(`/events/${announcement.event.slug}`);
  revalidatePath(`/events/${announcement.event.slug}/manage`);
  return { success: true };
}
