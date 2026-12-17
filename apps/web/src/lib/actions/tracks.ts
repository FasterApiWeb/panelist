"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { trackSchema, criterionSchema, uuidSchema } from "@/lib/validation";
import { requireOrganizer, logAudit } from "./shared";
import { prisma } from "@panelist/db";
import { logger } from "@panelist/shared";

type Result = { error?: string; success?: boolean; id?: string };

export async function createTrack(eventId: string, formData: FormData): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedEventId = uuidSchema.safeParse(eventId);
  if (!parsedEventId.success) return { error: parsedEventId.error.issues[0].message };

  if (!(await requireOrganizer(parsedEventId.data, dbUser.id))) {
    return { error: "Not authorized" };
  }

  const sponsorIdRaw = formData.get("sponsorId");
  const sponsorId =
    typeof sponsorIdRaw === "string" && sponsorIdRaw.trim()
      ? sponsorIdRaw.trim()
      : undefined;

  const parsed = trackSchema.safeParse({
    name: formData.get("name"),
    prize: formData.get("prize") || undefined,
    sponsorId,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const event = await prisma.event.findUnique({
    where: { id: parsedEventId.data, deletedAt: null },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  if (parsed.data.sponsorId) {
    const sponsor = await prisma.sponsor.findFirst({
      where: {
        id: parsed.data.sponsorId,
        eventId: parsedEventId.data,
        status: "confirmed",
      },
      select: { id: true },
    });
    if (!sponsor) {
      return { error: "Sponsor must belong to this event and be confirmed" };
    }
  }

  const rubric = await prisma.rubric.create({ data: { eventId: parsedEventId.data } });

  const track = await prisma.track.create({
    data: {
      eventId: parsedEventId.data,
      name: parsed.data.name,
      prize: parsed.data.prize || null,
      sponsorId: parsed.data.sponsorId ?? null,
      rubricId: rubric.id,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsedEventId.data,
    category: "event",
    entity: "track",
    entityId: track.id,
    action: "created",
    after: { name: track.name, sponsorId: track.sponsorId },
  });

  logger.info("track.created", {
    actorId: dbUser.id,
    eventId: parsedEventId.data,
    outcome: "success",
    metadata: { trackId: track.id, sponsorId: track.sponsorId },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, id: track.id };
}

export async function deleteTrack(trackId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(trackId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const track = await prisma.track.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!track || track.event.deletedAt !== null) return { error: "Track not found" };
  if (!(await requireOrganizer(track.eventId, dbUser.id))) {
    return { error: "Not authorized" };
  }

  await logAudit({
    actorId: dbUser.id,
    eventId: track.eventId,
    entity: "track",
    entityId: track.id,
    action: "deleted",
    before: { name: track.name },
  });

  await prisma.track.delete({ where: { id: track.id } });
  revalidatePath(`/events/${track.event.slug}/manage`);
  return { success: true };
}

export async function addCriterion(
  rubricId: string,
  data: {
    name: string;
    weight: number;
    min?: number;
    max?: number;
    description?: string;
    isPrimary?: boolean;
  },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(rubricId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const rubric = await prisma.rubric.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!rubric || rubric.event.deletedAt !== null) return { error: "Rubric not found" };
  if (rubric.lockedAt) return { error: "Rubric is locked" };
  if (!(await requireOrganizer(rubric.eventId, dbUser.id))) {
    return { error: "Not authorized" };
  }

  const parsed = criterionSchema.safeParse(data);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  if (parsed.data.isPrimary) {
    await prisma.criterion.updateMany({
      where: { rubricId: rubric.id },
      data: { isPrimary: false },
    });
  }

  const criterion = await prisma.criterion.create({
    data: { rubricId: rubric.id, ...parsed.data },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: rubric.eventId,
    entity: "criterion",
    entityId: criterion.id,
    action: "created",
    after: { name: criterion.name, weight: criterion.weight },
  });

  revalidatePath(`/events/${rubric.event.slug}/manage`);
  return { success: true, id: criterion.id };
}

export async function deleteCriterion(criterionId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(criterionId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const criterion = await prisma.criterion.findUnique({
    where: { id: parsedId.data },
    include: {
      rubric: {
        include: { event: { select: { id: true, slug: true, deletedAt: true } } },
      },
    },
  });
  if (!criterion || criterion.rubric.event.deletedAt !== null) {
    return { error: "Criterion not found" };
  }
  if (criterion.rubric.lockedAt) return { error: "Rubric is locked" };
  if (!(await requireOrganizer(criterion.rubric.eventId, dbUser.id))) {
    return { error: "Not authorized" };
  }

  await prisma.criterion.delete({ where: { id: criterion.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: criterion.rubric.eventId,
    entity: "criterion",
    entityId: criterion.id,
    action: "deleted",
    before: { name: criterion.name },
  });

  revalidatePath(`/events/${criterion.rubric.event.slug}/manage`);
  return { success: true };
}
