"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { trackSchema, criterionSchema } from "@/lib/validation";
import { requireOrganizer, logAudit } from "./shared";
import { prisma } from "@panelist/db";

type Result = { error?: string; success?: boolean; id?: string };

export async function createTrack(eventId: string, formData: FormData): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);
  if (!(await requireOrganizer(eventId, dbUser.id))) return { error: "Not authorized" };

  const parsed = trackSchema.safeParse({
    name: formData.get("name"),
    prize: formData.get("prize") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { slug: true } });
  if (!event) return { error: "Event not found" };

  const rubric = await prisma.rubric.create({ data: { eventId } });

  const track = await prisma.track.create({
    data: {
      eventId,
      name: parsed.data.name,
      prize: parsed.data.prize || null,
      rubricId: rubric.id,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "track",
    entityId: track.id,
    action: "created",
    after: { name: track.name },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, id: track.id };
}

export async function deleteTrack(trackId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const track = await prisma.track.findUnique({
    where: { id: trackId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!track) return { error: "Track not found" };
  if (!(await requireOrganizer(track.eventId, dbUser.id))) return { error: "Not authorized" };

  await logAudit({
    actorId: dbUser.id,
    eventId: track.eventId,
    entity: "track",
    entityId: track.id,
    action: "deleted",
    before: { name: track.name },
  });

  await prisma.track.delete({ where: { id: trackId } });
  revalidatePath(`/events/${track.event.slug}/manage`);
  return { success: true };
}

export async function addCriterion(
  rubricId: string,
  data: { name: string; weight: number; min?: number; max?: number; description?: string; isPrimary?: boolean }
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rubric = await prisma.rubric.findUnique({
    where: { id: rubricId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!rubric) return { error: "Rubric not found" };
  if (rubric.lockedAt) return { error: "Rubric is locked" };
  if (!(await requireOrganizer(rubric.eventId, dbUser.id))) return { error: "Not authorized" };

  const parsed = criterionSchema.safeParse(data);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  if (parsed.data.isPrimary) {
    await prisma.criterion.updateMany({
      where: { rubricId },
      data: { isPrimary: false },
    });
  }

  const criterion = await prisma.criterion.create({
    data: { rubricId, ...parsed.data },
  });

  revalidatePath(`/events/${rubric.event.slug}/manage`);
  return { success: true, id: criterion.id };
}

export async function deleteCriterion(criterionId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const criterion = await prisma.criterion.findUnique({
    where: { id: criterionId },
    include: { rubric: { include: { event: { select: { id: true, slug: true } } } } },
  });
  if (!criterion) return { error: "Criterion not found" };
  if (criterion.rubric.lockedAt) return { error: "Rubric is locked" };
  if (!(await requireOrganizer(criterion.rubric.eventId, dbUser.id))) return { error: "Not authorized" };

  await prisma.criterion.delete({ where: { id: criterionId } });
  revalidatePath(`/events/${criterion.rubric.event.slug}/manage`);
  return { success: true };
}
