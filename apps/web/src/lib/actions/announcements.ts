"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { createAnnouncementSchema, uuidSchema } from "@/lib/validation";
import { logAudit, requireOrganizerOrFail } from "./shared";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean };

export async function createAnnouncement(
  eventId: string,
  data: { body: string; urgent?: boolean; pinned?: boolean; audienceRole?: string },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = createAnnouncementSchema.safeParse({ eventId, ...data });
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

  const announcement = await prisma.announcement.create({
    data: {
      eventId: parsed.data.eventId,
      authorId: dbUser.id,
      body: parsed.data.body,
      urgent: parsed.data.urgent ?? false,
      pinned: parsed.data.pinned ?? false,
      audienceRole: parsed.data.audienceRole || null,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsed.data.eventId,
    entity: "announcement",
    entityId: announcement.id,
    action: "created",
    after: { urgent: parsed.data.urgent ?? false, pinned: parsed.data.pinned ?? false },
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}

export async function deleteAnnouncement(announcementId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(announcementId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const announcement = await prisma.announcement.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!announcement || announcement.event.deletedAt !== null) {
    return { error: "Announcement not found" };
  }

  const authErr = await requireOrganizerOrFail(announcement.eventId, dbUser.id);
  if (authErr) return authErr;

  await prisma.announcement.delete({ where: { id: announcement.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: announcement.eventId,
    entity: "announcement",
    entityId: announcement.id,
    action: "deleted",
  });

  revalidatePath(`/events/${announcement.event.slug}`);
  revalidatePath(`/events/${announcement.event.slug}/manage`);
  return { success: true };
}

export async function togglePin(announcementId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(announcementId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const announcement = await prisma.announcement.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!announcement || announcement.event.deletedAt !== null) {
    return { error: "Announcement not found" };
  }

  const authErr = await requireOrganizerOrFail(announcement.eventId, dbUser.id);
  if (authErr) return authErr;

  const nextPinned = !announcement.pinned;
  await prisma.announcement.update({
    where: { id: announcement.id },
    data: { pinned: nextPinned },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: announcement.eventId,
    entity: "announcement",
    entityId: announcement.id,
    action: "pin_toggled",
    before: { pinned: announcement.pinned },
    after: { pinned: nextPinned },
  });

  revalidatePath(`/events/${announcement.event.slug}`);
  revalidatePath(`/events/${announcement.event.slug}/manage`);
  return { success: true };
}
