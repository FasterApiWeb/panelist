"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { requireOrganizerOrFail, logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

export async function submitSponsorshipRequest(
  eventId: string,
  data: { orgName: string; contact: string; tier: string; message?: string }
): Promise<Result> {
  if (!data.orgName.trim()) return { error: "Organization name is required" };
  if (!data.contact.trim()) return { error: "Contact info is required" };

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  await prisma.sponsorshipRequest.create({
    data: {
      eventId,
      orgName: data.orgName.trim(),
      contact: data.contact.trim(),
      tier: data.tier,
      message: data.message?.trim() || null,
    },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}

export async function updateSponsorshipRequestStatus(
  requestId: string,
  status: string
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const request = await prisma.sponsorshipRequest.findUnique({
    where: { id: requestId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!request) return { error: "Request not found" };

  const authErr = await requireOrganizerOrFail(request.event.id, dbUser.id);
  if (authErr) return authErr;

  await prisma.sponsorshipRequest.update({
    where: { id: requestId },
    data: { status },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: request.event.id,
    entity: "sponsorship_request",
    entityId: requestId,
    action: "status_updated",
    after: { status },
  });

  revalidatePath(`/events/${request.event.slug}/manage`);
  return { success: true };
}

export async function deleteSponsorshipRequest(
  requestId: string
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const request = await prisma.sponsorshipRequest.findUnique({
    where: { id: requestId },
    include: { event: { select: { id: true, slug: true } } },
  });
  if (!request) return { error: "Request not found" };

  const authErr = await requireOrganizerOrFail(request.event.id, dbUser.id);
  if (authErr) return authErr;

  await prisma.sponsorshipRequest.delete({ where: { id: requestId } });

  revalidatePath(`/events/${request.event.slug}/manage`);
  return { success: true };
}
