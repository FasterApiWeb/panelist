"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import {
  submitSponsorshipRequestSchema,
  updateSponsorshipStatusSchema,
  uuidSchema,
} from "@/lib/validation";
import { PUBLIC_EVENT_DIRECTORY_WHERE } from "@/lib/visibility";
import { prisma } from "@panelist/db";
import { requireOrganizerOrFail, logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

export async function submitSponsorshipRequest(
  eventId: string,
  data: { orgName: string; contact: string; tier: string; message?: string },
): Promise<Result> {
  const parsed = submitSponsorshipRequestSchema.safeParse({
    eventId,
    ...data,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const reqHeaders = await headers();
  const ip = extractClientIp(reqHeaders);
  const rl = await checkRateLimit(
    "mutation_action",
    `sponsor:${ip}:${parsed.data.eventId}`,
  );
  if (!rl.allowed) {
    return { error: "Too many requests. Try again later." };
  }

  const event = await prisma.event.findFirst({
    where: {
      id: parsed.data.eventId,
      ...PUBLIC_EVENT_DIRECTORY_WHERE,
    },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const duplicate = await prisma.sponsorshipRequest.findFirst({
    where: {
      eventId: parsed.data.eventId,
      orgName: { equals: parsed.data.orgName, mode: "insensitive" },
      status: "pending",
    },
    select: { id: true },
  });
  if (duplicate) {
    return { error: "A pending sponsorship request for this organization already exists" };
  }

  await prisma.sponsorshipRequest.create({
    data: {
      eventId: parsed.data.eventId,
      orgName: parsed.data.orgName,
      contact: parsed.data.contact,
      tier: parsed.data.tier,
      message: parsed.data.message || null,
    },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true };
}

export async function updateSponsorshipRequestStatus(
  requestId: string,
  status: string,
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = updateSponsorshipStatusSchema.safeParse({ requestId, status });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const request = await prisma.sponsorshipRequest.findUnique({
    where: { id: parsed.data.requestId },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!request || request.event.deletedAt !== null) {
    return { error: "Request not found" };
  }

  const authErr = await requireOrganizerOrFail(request.event.id, dbUser.id);
  if (authErr) return authErr;

  await prisma.sponsorshipRequest.update({
    where: { id: request.id },
    data: { status: parsed.data.status },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: request.event.id,
    entity: "sponsorship_request",
    entityId: request.id,
    action: "status_updated",
    before: { status: request.status },
    after: { status: parsed.data.status },
  });

  revalidatePath(`/events/${request.event.slug}/manage`);
  return { success: true };
}

export async function deleteSponsorshipRequest(
  requestId: string,
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(requestId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const request = await prisma.sponsorshipRequest.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!request || request.event.deletedAt !== null) {
    return { error: "Request not found" };
  }

  const authErr = await requireOrganizerOrFail(request.event.id, dbUser.id);
  if (authErr) return authErr;

  await prisma.sponsorshipRequest.delete({ where: { id: request.id } });

  await logAudit({
    actorId: dbUser.id,
    eventId: request.event.id,
    entity: "sponsorship_request",
    entityId: request.id,
    action: "deleted",
  });

  revalidatePath(`/events/${request.event.slug}/manage`);
  return { success: true };
}
