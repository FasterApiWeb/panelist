"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { createEventSchema, slugify } from "@/lib/validation";
import { logAudit } from "./shared";
import { prisma } from "@panelist/db";
import { logger } from "@panelist/shared";

export type EventState = { error?: string; success?: boolean };

async function uniqueSlug(base: string): Promise<string> {
  const slug = slugify(base);
  let attempt = 0;
  while (true) {
    const candidate = attempt === 0 ? slug : `${slug}-${attempt}`;
    const existing = await prisma.event.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    attempt++;
  }
}

export async function createEvent(
  _prev: EventState,
  formData: FormData,
): Promise<EventState> {
  const user = await requireUser();

  const raw = {
    name: formData.get("name") as string,
    type: formData.get("type") as string,
    description: formData.get("description") as string,
    startsAt: formData.get("startsAt") as string,
    endsAt: formData.get("endsAt") as string,
    timezone: (formData.get("timezone") as string) || "UTC",
    location: formData.get("location") as string,
    zoomLink: formData.get("zoomLink") as string,
    parkingInfo: formData.get("parkingInfo") as string,
    isOnline: formData.get("isOnline") === "true",
    visibility: (formData.get("visibility") as string) || "public",
    topics: [],
    fields: [],
  };

  const parsed = createEventSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const data = parsed.data;
  const slug = await uniqueSlug(data.name);
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.create({
    data: {
      ownerId: dbUser.id,
      name: data.name,
      slug,
      type: data.type as "hackathon" | "conference" | "competition",
      description: data.description,
      startsAt: data.startsAt ? new Date(data.startsAt) : null,
      endsAt: data.endsAt ? new Date(data.endsAt) : null,
      timezone: data.timezone,
      location: data.location,
      zoomLink: data.zoomLink || null,
      parkingInfo: data.parkingInfo || null,
      isOnline: data.isOnline,
      visibility: data.visibility as "public" | "invite_only",
      topics: data.topics,
      fields: data.fields,
    },
  });

  await prisma.eventRole.create({
    data: {
      eventId: event.id,
      userId: dbUser.id,
      role: "organizer",
      status: "accepted",
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    entity: "event",
    entityId: event.id,
    action: "created",
    after: { name: event.name, type: event.type },
  });

  logger.info("event.created", {
    actorId: dbUser.id,
    eventId: event.id,
    outcome: "success",
    metadata: { type: event.type, visibility: event.visibility },
  });

  revalidatePath("/dashboard");
  revalidatePath("/events");
  redirect(`/events/${slug}`);
}

export async function deleteEvent(eventId: string): Promise<EventState> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { id: true, ownerId: true, status: true, name: true, deletedAt: true },
  });

  if (!event || event.deletedAt) return { error: "Event not found" };
  if (event.ownerId !== dbUser.id && !dbUser.isAdmin) {
    logger.warn("event.deleted", {
      actorId: dbUser.id,
      eventId: event.id,
      outcome: "denied",
    });
    return { error: "Not authorized" };
  }
  if (event.status !== "draft") {
    return { error: "Only draft events can be deleted" };
  }

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    entity: "event",
    entityId: event.id,
    action: "deleted",
    before: { name: event.name },
  });

  await prisma.event.update({
    where: { id: event.id },
    data: { deletedAt: new Date() },
  });

  logger.info("event.deleted", {
    actorId: dbUser.id,
    eventId: event.id,
    outcome: "success",
  });

  revalidatePath("/dashboard");
  revalidatePath("/events");
  redirect("/events");
}

export async function restoreEvent(eventId: string): Promise<EventState> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!dbUser.isAdmin) {
    logger.warn("event.restored", {
      actorId: dbUser.id,
      eventId,
      outcome: "denied",
    });
    return { error: "Not authorized" };
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, name: true, deletedAt: true },
  });

  if (!event) return { error: "Event not found" };
  if (!event.deletedAt) return { error: "Event is not deleted" };

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    entity: "event",
    entityId: event.id,
    action: "restored",
    before: { deletedAt: event.deletedAt },
  });

  await prisma.event.update({
    where: { id: event.id },
    data: { deletedAt: null },
  });

  logger.info("event.restored", {
    actorId: dbUser.id,
    eventId: event.id,
    outcome: "success",
  });

  revalidatePath("/admin");
  revalidatePath("/dashboard");
  revalidatePath("/events");
  return { success: true };
}

export async function duplicateEvent(eventId: string): Promise<EventState> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const source = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    include: {
      tracks: true,
      rubrics: { include: { criteria: true } },
    },
  });

  if (!source) return { error: "Event not found" };

  const isOrganizer = await prisma.eventRole.findFirst({
    where: {
      eventId: source.id,
      userId: dbUser.id,
      role: { in: ["organizer", "co_organizer"] },
      status: "accepted",
    },
  });
  if (!isOrganizer && source.ownerId !== dbUser.id && !dbUser.isAdmin) {
    return { error: "Not authorized" };
  }

  const slug = await uniqueSlug(`${source.name} Copy`);

  const clone = await prisma.event.create({
    data: {
      ownerId: dbUser.id,
      name: `${source.name} (Copy)`,
      slug,
      type: source.type,
      status: "draft",
      description: source.description,
      timezone: source.timezone,
      location: source.location,
      zoomLink: source.zoomLink,
      parkingInfo: source.parkingInfo,
      isOnline: source.isOnline,
      visibility: source.visibility,
      capacity: source.capacity,
      ageGroup: source.ageGroup,
      minAge: source.minAge,
      topics: source.topics,
      fields: source.fields,
      coverImage: source.coverImage,
      codeOfConduct: source.codeOfConduct,
      leaderboardVisibility: source.leaderboardVisibility,
      feedbackAttribution: source.feedbackAttribution,
      appealsEnabled: source.appealsEnabled,
      appealsWindowHours: source.appealsWindowHours,
      lateSubmissionsOk: source.lateSubmissionsOk,
    },
  });

  await prisma.eventRole.create({
    data: {
      eventId: clone.id,
      userId: dbUser.id,
      role: "organizer",
      status: "accepted",
    },
  });

  const rubricIdMap = new Map<string, string>();

  for (const rubric of source.rubrics) {
    const newRubric = await prisma.rubric.create({
      data: {
        eventId: clone.id,
        criteria: {
          create: rubric.criteria.map((c) => ({
            name: c.name,
            weight: c.weight,
            min: c.min,
            max: c.max,
            description: c.description,
            isPrimary: c.isPrimary,
          })),
        },
      },
    });
    rubricIdMap.set(rubric.id, newRubric.id);
  }

  for (const track of source.tracks) {
    await prisma.track.create({
      data: {
        eventId: clone.id,
        name: track.name,
        prize: track.prize,
        rubricId: track.rubricId ? rubricIdMap.get(track.rubricId) ?? null : null,
      },
    });
  }

  await logAudit({
    actorId: dbUser.id,
    eventId: clone.id,
    entity: "event",
    entityId: clone.id,
    action: "created",
    after: { name: clone.name, duplicatedFrom: source.id },
  });

  logger.info("event.duplicated", {
    actorId: dbUser.id,
    eventId: clone.id,
    outcome: "success",
    metadata: { sourceEventId: source.id },
  });

  revalidatePath("/dashboard");
  revalidatePath("/events");
  redirect(`/events/${slug}`);
}
