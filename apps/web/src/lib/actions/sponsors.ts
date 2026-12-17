"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import {
  canRepresentOrganization,
  canRequestSponsorship,
  isOrgDiscoverableAsSponsor,
  type SponsorshipRequestDirection,
} from "@/lib/sponsors";
import {
  submitSponsorshipRequestSchema,
  toggleEventSeekingSponsorsSchema,
  updateSponsorshipStatusSchema,
  uuidSchema,
  validateSponsorPayload,
} from "@/lib/validation";
import { PUBLIC_EVENT_DIRECTORY_WHERE } from "@/lib/visibility";
import { prisma } from "@panelist/db";
import { logger } from "@panelist/shared";
import { requireOrganizerOrFail, logAudit, type ActionResult } from "./shared";

type Result = { error?: string; success?: boolean; id?: string };

export interface SubmitSponsorshipRequestInput {
  eventId: string;
  direction: SponsorshipRequestDirection;
  organizationId: string;
  orgName?: string;
  contact: string;
  tier: string;
  message?: string;
}

export interface LegacySubmitSponsorshipRequestData {
  orgName: string;
  contact: string;
  tier: string;
  message?: string;
  direction?: SponsorshipRequestDirection;
  organizationId?: string;
}

export async function toggleEventSeekingSponsors(
  eventId: string,
  seekingSponsors: boolean,
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `sponsor-toggle:${dbUser.id}`);
  if (!rl.allowed) {
    return { error: "Too many requests. Try again later." };
  }

  const parsed = toggleEventSeekingSponsorsSchema.safeParse({
    eventId,
    seekingSponsors,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId, deletedAt: null },
    select: { id: true, slug: true, seekingSponsors: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(event.id, dbUser.id);
  if (authErr) {
    logger.warn("event.seeking_sponsors_updated", {
      actorId: dbUser.id,
      eventId: event.id,
      outcome: "denied",
    });
    return authErr;
  }

  await prisma.event.update({
    where: { id: event.id },
    data: { seekingSponsors: parsed.data.seekingSponsors },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    category: "sponsor",
    entity: "event",
    entityId: event.id,
    action: "seeking_sponsors_updated",
    before: { seekingSponsors: event.seekingSponsors },
    after: { seekingSponsors: parsed.data.seekingSponsors },
  });

  logger.info("event.seeking_sponsors_updated", {
    actorId: dbUser.id,
    eventId: event.id,
    outcome: "success",
    metadata: { seekingSponsors: parsed.data.seekingSponsors },
  });

  revalidatePath(`/events/${event.slug}`);
  revalidatePath(`/events/${event.slug}/manage`);
  revalidatePath("/sponsors");
  return { success: true };
}

export async function submitSponsorshipRequest(
  input: SubmitSponsorshipRequestInput,
): Promise<Result>;
export async function submitSponsorshipRequest(
  eventId: string,
  data: LegacySubmitSponsorshipRequestData,
): Promise<Result>;
export async function submitSponsorshipRequest(
  eventIdOrInput: string | SubmitSponsorshipRequestInput,
  maybeData?: LegacySubmitSponsorshipRequestData,
): Promise<Result> {
  const isObjectCall = typeof eventIdOrInput === "object";
  const rawPayload: Record<string, unknown> = isObjectCall
    ? { ...eventIdOrInput }
    : { eventId: eventIdOrInput, ...(maybeData ?? {}) };

  const validation = validateSponsorPayload(
    submitSponsorshipRequestSchema,
    rawPayload,
  );
  if (!validation.ok) {
    logger.warn("sponsorship_request.created", {
      outcome: "validation_error",
    });
    return { error: validation.error };
  }

  const parsed = validation.data;
  const usesOrgFlow =
    isObjectCall ||
    parsed.direction !== undefined ||
    parsed.organizationId !== undefined;

  if (!usesOrgFlow) {
    const reqHeaders = await headers();
    const ip = extractClientIp(reqHeaders);
    const rl = await checkRateLimit(
      "mutation_action",
      `sponsor:${ip}:${parsed.eventId}`,
    );
    if (!rl.allowed) {
      logger.warn("sponsorship_request.created", {
        eventId: parsed.eventId,
        outcome: "rate_limited",
      });
      return { error: "Too many requests. Try again later." };
    }

    const event = await prisma.event.findFirst({
      where: {
        id: parsed.eventId,
        ...PUBLIC_EVENT_DIRECTORY_WHERE,
      },
      select: {
        id: true,
        slug: true,
        status: true,
        visibility: true,
        deletedAt: true,
        seekingSponsors: true,
      },
    });
    if (!event) return { error: "Event not found" };

    if (event.status !== undefined) {
      const reqCheck = canRequestSponsorship({
        event: {
          id: event.id ?? parsed.eventId,
          status: event.status,
          visibility: event.visibility ?? "public",
          deletedAt: event.deletedAt ?? null,
          seekingSponsors: Boolean(event.seekingSponsors),
        },
        direction: "sponsor_to_event",
      });
      if (!reqCheck.allowed) {
        return { error: reqCheck.reason };
      }
    }

    const orgName = parsed.orgName!;
    const duplicate = await prisma.sponsorshipRequest.findFirst({
      where: {
        eventId: parsed.eventId,
        orgName: { equals: orgName, mode: "insensitive" },
        status: "pending",
      },
      select: { id: true },
    });
    if (duplicate) {
      return {
        error: "A pending sponsorship request for this organization already exists",
      };
    }

    const created = await prisma.sponsorshipRequest.create({
      data: {
        eventId: parsed.eventId,
        orgName,
        contact: parsed.contact,
        tier: parsed.tier,
        message: parsed.message || null,
      },
    });

    logger.info("sponsorship_request.created", {
      eventId: parsed.eventId,
      outcome: "success",
      metadata: {
        requestId: created.id,
        direction: "sponsor_to_event",
        tier: parsed.tier,
      },
    });

    revalidatePath(`/events/${event.slug}/manage`);
    return { success: true, id: created.id };
  }

  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit(
    "mutation_action",
    `sponsor:${dbUser.id}:${parsed.eventId}`,
  );
  if (!rl.allowed) {
    logger.warn("sponsorship_request.created", {
      actorId: dbUser.id,
      eventId: parsed.eventId,
      outcome: "rate_limited",
    });
    return { error: "Too many requests. Try again later." };
  }

  if (!parsed.organizationId) {
    return { error: "Organization is required" };
  }

  const direction: SponsorshipRequestDirection =
    parsed.direction ?? "sponsor_to_event";

  const event = await prisma.event.findFirst({
    where: { id: parsed.eventId, deletedAt: null },
    select: {
      id: true,
      slug: true,
      status: true,
      visibility: true,
      deletedAt: true,
      seekingSponsors: true,
    },
  });
  if (!event) return { error: "Event not found" };

  const eligibility = canRequestSponsorship({
    event: {
      id: event.id,
      status: event.status,
      visibility: event.visibility,
      deletedAt: event.deletedAt,
      seekingSponsors: event.seekingSponsors,
    },
    direction,
  });
  if (!eligibility.allowed) {
    return { error: eligibility.reason };
  }

  const org = await prisma.organization.findUnique({
    where: { id: parsed.organizationId },
    include: {
      members: {
        where: { userId: dbUser.id },
        select: { organizationId: true, userId: true, role: true },
      },
    },
  });
  if (!org) return { error: "Organization not found" };

  if (direction === "sponsor_to_event") {
    const canRep = canRepresentOrganization({
      org: { id: org.id, ownerId: org.ownerId ?? null },
      actor: { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) },
      memberships: org.members,
    });
    if (!canRep) {
      logger.warn("sponsorship_request.created", {
        actorId: dbUser.id,
        eventId: event.id,
        outcome: "denied",
        metadata: { organizationId: org.id, direction },
      });
      return { error: "Not authorized to represent this organization" };
    }
  } else {
    const authErr = await requireOrganizerOrFail(event.id, dbUser.id);
    if (authErr) {
      logger.warn("sponsorship_request.created", {
        actorId: dbUser.id,
        eventId: event.id,
        outcome: "denied",
        metadata: { organizationId: org.id, direction },
      });
      return authErr;
    }
    if (!isOrgDiscoverableAsSponsor(org)) {
      return {
        error: "This organization has not opted into public sponsor discovery",
      };
    }
  }

  const existingSponsor = await prisma.sponsor.findUnique({
    where: {
      eventId_organizationId: {
        eventId: event.id,
        organizationId: org.id,
      },
    },
    select: { id: true, status: true },
  });
  if (existingSponsor) {
    return {
      error: "This organization already has a sponsorship record for this event",
    };
  }

  const resolvedOrgName = parsed.orgName?.trim() || org.name;
  const duplicate = await prisma.sponsorshipRequest.findFirst({
    where: {
      eventId: event.id,
      status: "pending",
      OR: [
        { organizationId: org.id },
        { orgName: { equals: resolvedOrgName, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });
  if (duplicate) {
    return {
      error: "A pending sponsorship request for this organization already exists",
    };
  }

  const created = await prisma.sponsorshipRequest.create({
    data: {
      eventId: event.id,
      organizationId: org.id,
      initiatorUserId: dbUser.id,
      direction,
      orgName: resolvedOrgName,
      contact: parsed.contact,
      tier: parsed.tier,
      message: parsed.message || null,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: event.id,
    category: "sponsor",
    entity: "sponsorship_request",
    entityId: created.id,
    action: "created",
    after: {
      direction,
      organizationId: org.id,
      tier: parsed.tier,
    },
  });

  logger.info("sponsorship_request.created", {
    actorId: dbUser.id,
    eventId: event.id,
    outcome: "success",
    metadata: {
      requestId: created.id,
      direction,
      organizationId: org.id,
      tier: parsed.tier,
    },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  revalidatePath("/organizations");
  return { success: true, id: created.id };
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
    include: {
      event: { select: { id: true, slug: true, deletedAt: true } },
      organization: {
        select: {
          id: true,
          ownerId: true,
          members: {
            where: { userId: dbUser.id },
            select: { organizationId: true, userId: true, role: true },
          },
        },
      },
    },
  });
  if (!request || request.event.deletedAt !== null) {
    return { error: "Request not found" };
  }

  if (request.direction === "organizer_to_sponsor") {
    if (!request.organizationId || !request.organization) {
      return { error: "Organization not found" };
    }
    const canRespondForOrg = canRepresentOrganization({
      org: {
        id: request.organization.id,
        ownerId: request.organization.ownerId ?? null,
      },
      actor: { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) },
      memberships: request.organization.members,
    });
    if (!canRespondForOrg) {
      logger.warn("sponsorship_request.status_updated", {
        actorId: dbUser.id,
        eventId: request.event.id,
        outcome: "denied",
        metadata: {
          requestId: request.id,
          direction: request.direction,
          organizationId: request.organizationId,
        },
      });
      return { error: "Not authorized to respond for this organization" };
    }
  } else {
    const authErr = await requireOrganizerOrFail(request.event.id, dbUser.id);
    if (authErr) {
      logger.warn("sponsorship_request.status_updated", {
        actorId: dbUser.id,
        eventId: request.event.id,
        outcome: "denied",
        metadata: { requestId: request.id, direction: request.direction },
      });
      return authErr;
    }
  }

  let sponsorId: string | undefined;

  if (parsed.data.status === "approved") {
    const txResult = await prisma.$transaction(async (tx) => {
      await tx.sponsorshipRequest.update({
        where: { id: request.id },
        data: { status: "approved" },
      });

      let organizationId = request.organizationId;
      if (!organizationId) {
        const existingOrg = await tx.organization.findFirst({
          where: { name: { equals: request.orgName, mode: "insensitive" } },
          select: { id: true },
        });
        if (existingOrg) {
          organizationId = existingOrg.id;
        } else {
          const createdOrg = await tx.organization.create({
            data: {
              ownerId: request.initiatorUserId ?? null,
              name: request.orgName,
            },
            select: { id: true },
          });
          organizationId = createdOrg.id;
        }
      }

      const existingSponsor = await tx.sponsor.findUnique({
        where: {
          eventId_organizationId: {
            eventId: request.event.id,
            organizationId,
          },
        },
        select: { id: true, status: true },
      });

      if (!existingSponsor) {
        const createdSponsor = await tx.sponsor.create({
          data: {
            eventId: request.event.id,
            organizationId,
            tier: request.tier,
            status: "draft",
            confirmedAt: null,
          },
          select: { id: true },
        });
        return createdSponsor.id;
      }

      if (existingSponsor.status !== "confirmed") {
        await tx.sponsor.update({
          where: { id: existingSponsor.id },
          data: {
            tier: request.tier,
            status: "draft",
            confirmedAt: null,
          },
        });
      }

      return existingSponsor.id;
    });
    sponsorId = txResult;
  } else {
    await prisma.sponsorshipRequest.update({
      where: { id: request.id },
      data: { status: "rejected" },
    });
  }

  await logAudit({
    actorId: dbUser.id,
    eventId: request.event.id,
    category: "sponsor",
    entity: "sponsorship_request",
    entityId: request.id,
    action: "status_updated",
    before: { status: request.status },
    after: {
      status: parsed.data.status,
      ...(sponsorId ? { sponsorId, sponsorStatus: "draft" } : {}),
    },
  });

  logger.info("sponsorship_request.status_updated", {
    actorId: dbUser.id,
    eventId: request.event.id,
    outcome: "success",
    metadata: {
      requestId: request.id,
      status: parsed.data.status,
      ...(sponsorId ? { sponsorId } : {}),
    },
  });

  revalidatePath(`/events/${request.event.slug}/manage`);
  revalidatePath(`/events/${request.event.slug}`);
  revalidatePath("/organizations");
  return { success: true, ...(sponsorId ? { id: sponsorId } : {}) };
}

export async function confirmSponsor(sponsorId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(sponsorId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const sponsor = await prisma.sponsor.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!sponsor || sponsor.event.deletedAt !== null) {
    return { error: "Sponsor not found" };
  }

  const authErr = await requireOrganizerOrFail(sponsor.event.id, dbUser.id);
  if (authErr) {
    logger.warn("sponsor.confirmed", {
      actorId: dbUser.id,
      eventId: sponsor.event.id,
      outcome: "denied",
      metadata: { sponsorId: sponsor.id },
    });
    return authErr;
  }

  if (sponsor.status === "confirmed") {
    return { error: "Sponsor is already confirmed" };
  }

  await prisma.sponsor.update({
    where: { id: sponsor.id },
    data: {
      status: "confirmed",
      confirmedAt: new Date(),
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: sponsor.event.id,
    category: "sponsor",
    entity: "sponsor",
    entityId: sponsor.id,
    action: "confirmed",
    before: { status: sponsor.status },
    after: { status: "confirmed" },
  });

  logger.info("sponsor.confirmed", {
    actorId: dbUser.id,
    eventId: sponsor.event.id,
    outcome: "success",
    metadata: { sponsorId: sponsor.id, organizationId: sponsor.organizationId },
  });

  revalidatePath(`/events/${sponsor.event.slug}/manage`);
  revalidatePath(`/events/${sponsor.event.slug}`);
  return { success: true, id: sponsor.id };
}

export async function removeSponsor(sponsorId: string): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(sponsorId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const sponsor = await prisma.sponsor.findUnique({
    where: { id: parsedId.data },
    include: { event: { select: { id: true, slug: true, deletedAt: true } } },
  });
  if (!sponsor || sponsor.event.deletedAt !== null) {
    return { error: "Sponsor not found" };
  }

  const authErr = await requireOrganizerOrFail(sponsor.event.id, dbUser.id);
  if (authErr) {
    logger.warn("sponsor.removed", {
      actorId: dbUser.id,
      eventId: sponsor.event.id,
      outcome: "denied",
      metadata: { sponsorId: sponsor.id },
    });
    return authErr;
  }

  await prisma.$transaction(async (tx) => {
    await tx.track.updateMany({
      where: { sponsorId: sponsor.id },
      data: { sponsorId: null },
    });
    await tx.sponsor.delete({
      where: { id: sponsor.id },
    });
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: sponsor.event.id,
    category: "sponsor",
    entity: "sponsor",
    entityId: sponsor.id,
    action: "removed",
    before: {
      organizationId: sponsor.organizationId,
      tier: sponsor.tier,
      status: sponsor.status,
    },
  });

  logger.info("sponsor.removed", {
    actorId: dbUser.id,
    eventId: sponsor.event.id,
    outcome: "success",
    metadata: { sponsorId: sponsor.id, organizationId: sponsor.organizationId },
  });

  revalidatePath(`/events/${sponsor.event.slug}/manage`);
  revalidatePath(`/events/${sponsor.event.slug}`);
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
    category: "sponsor",
    entity: "sponsorship_request",
    entityId: request.id,
    action: "deleted",
  });

  logger.info("sponsorship_request.deleted", {
    actorId: dbUser.id,
    eventId: request.event.id,
    outcome: "success",
    metadata: { requestId: request.id },
  });

  revalidatePath(`/events/${request.event.slug}/manage`);
  return { success: true };
}
