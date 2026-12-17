"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import type { ActionResult } from "./shared";

export async function createSeries(
  name: string
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!name || name.trim().length === 0) {
    return { error: "Series name is required" };
  }
  if (name.length > 200) {
    return { error: "Name must be 200 characters or less" };
  }

  const series = await prisma.eventSeries.create({
    data: { name: name.trim(), ownerId: dbUser.id },
  });

  revalidatePath("/series");
  return { success: true, data: { id: series.id } };
}

export async function updateSeries(
  seriesId: string,
  name: string
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const series = await prisma.eventSeries.findUnique({
    where: { id: seriesId },
  });
  if (!series) return { error: "Series not found" };
  if (series.ownerId !== dbUser.id) return { error: "Not authorized" };

  if (!name || name.trim().length === 0) {
    return { error: "Series name is required" };
  }

  await prisma.eventSeries.update({
    where: { id: seriesId },
    data: { name: name.trim() },
  });

  revalidatePath("/series");
  return { success: true };
}

export async function deleteSeries(seriesId: string): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const series = await prisma.eventSeries.findUnique({
    where: { id: seriesId },
    include: { _count: { select: { events: true } } },
  });
  if (!series) return { error: "Series not found" };
  if (series.ownerId !== dbUser.id) return { error: "Not authorized" };
  if (series._count.events > 0) {
    return { error: "Remove all events from this series before deleting" };
  }

  await prisma.eventSeries.delete({ where: { id: seriesId } });

  revalidatePath("/series");
  return { success: true };
}

export async function addEventToSeries(
  eventId: string,
  seriesId: string
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const series = await prisma.eventSeries.findUnique({
    where: { id: seriesId },
  });
  if (!series) return { error: "Series not found" };
  if (series.ownerId !== dbUser.id) return { error: "Not authorized" };

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { ownerId: true, slug: true },
  });
  if (!event) return { error: "Event not found" };
  if (event.ownerId !== dbUser.id) return { error: "Not authorized" };

  await prisma.event.update({
    where: { id: eventId },
    data: { seriesId },
  });

  revalidatePath("/series");
  revalidatePath(`/events/${event.slug}`);
  return { success: true };
}

export async function removeEventFromSeries(
  eventId: string
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { ownerId: true, slug: true, seriesId: true },
  });
  if (!event) return { error: "Event not found" };
  if (event.ownerId !== dbUser.id) return { error: "Not authorized" };
  if (!event.seriesId) return { error: "Event is not in a series" };

  await prisma.event.update({
    where: { id: eventId },
    data: { seriesId: null },
  });

  revalidatePath("/series");
  revalidatePath(`/events/${event.slug}`);
  return { success: true };
}
