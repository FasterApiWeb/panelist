"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { isValidTransition } from "@/lib/validation";
import { logAudit } from "./shared";
import { prisma } from "@panelist/db";
import type { EventStatus } from "@panelist/db";
import { logger } from "@panelist/shared";

type Result = { error?: string; success?: boolean };

async function getOrganizerEvent(eventId: string, userId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    include: {
      tracks: true,
      eventRoles: { where: { userId, role: { in: ["organizer", "co_organizer"] }, status: "accepted" } },
      _count: { select: { submissions: true } },
    },
  });
  if (!event) return null;
  if (event.eventRoles.length === 0) return null;
  return event;
}

export async function transitionEventStatus(
  eventId: string,
  targetStatus: string
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);
  const event = await getOrganizerEvent(eventId, dbUser.id);

  if (!event) return { error: "Event not found or not authorized" };

  if (!isValidTransition(event.status, targetStatus)) {
    return { error: `Cannot move from "${event.status}" to "${targetStatus}"` };
  }

  if (targetStatus === "open") {
    if (!event.name) return { error: "Event must have a name" };
    if (!event.startsAt) return { error: "Event must have a start date" };
    if (event.tracks.length === 0) return { error: "Event must have at least one track" };
  }

  if (targetStatus === "judging") {
    const rubricCount = await prisma.rubric.count({
      where: { eventId: event.id, criteria: { some: {} } },
    });
    if (rubricCount === 0) return { error: "At least one rubric with criteria is required" };
  }

  const previousStatus = event.status;

  await prisma.event.update({
    where: { id: event.id },
    data: { status: targetStatus as EventStatus },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    entity: "event",
    entityId: event.id,
    action: "status_changed",
    before: { status: previousStatus },
    after: { status: targetStatus },
  });

  logger.info("event.status_changed", {
    actorId: dbUser.id,
    eventId: event.id,
    outcome: "success",
    metadata: { from: previousStatus, to: targetStatus },
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  revalidatePath("/events");
  revalidatePath("/dashboard");
  return { success: true };
}
