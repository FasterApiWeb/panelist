// Server-only query helper (never "use server").

import { prisma } from "@panelist/db";
import { logger } from "@panelist/shared";
import { isValidUuid } from "@/lib/auth-rbac";
import { logAudit } from "@/lib/actions/shared";
import {
  canViewWinnerContact,
  isSponsorPubliclyVisible,
  parseSubmissionConsentFlags,
  type PublicEventSponsorDTO,
  type PublicSponsorOrgDTO,
  type SponsorStatus,
  type WinnerContactDTO,
} from "@/lib/sponsors";
import {
  canViewEvent,
  PUBLIC_EVENT_DIRECTORY_WHERE,
  resolveUserEventRoles,
} from "@/lib/visibility";

export async function listPublicSponsorDirectory(
  search?: string,
): Promise<PublicSponsorOrgDTO[]> {
  const trimmed = search?.trim();
  return prisma.organization.findMany({
    where: {
      publicSponsorProfileEnabled: true,
      ...(trimmed ? { name: { contains: trimmed, mode: "insensitive" } } : {}),
    },
    select: {
      id: true,
      name: true,
      domain: true,
      logo: true,
      verified: true,
      sponsorSummary: true,
    },
    orderBy: [{ verified: "desc" }, { name: "asc" }],
    take: 50,
  });
}

export async function listSeekingSponsorEvents(search?: string) {
  const trimmed = search?.trim();
  return prisma.event.findMany({
    where: {
      ...PUBLIC_EVENT_DIRECTORY_WHERE,
      seekingSponsors: true,
      status: { in: ["open", "live"] },
      ...(trimmed ? { name: { contains: trimmed, mode: "insensitive" } } : {}),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      type: true,
      status: true,
      startsAt: true,
      endsAt: true,
      location: true,
      isOnline: true,
      topics: true,
      _count: {
        select: {
          sponsors: { where: { status: "confirmed" } },
        },
      },
    },
    orderBy: { startsAt: "asc" },
    take: 50,
  });
}

export interface EventSponsorManagementItem {
  id: string;
  organizationId: string;
  tier: string;
  status: SponsorStatus;
  confirmedAt: string | null;
  organization: {
    id: string;
    name: string;
    logo: string | null;
    domain: string | null;
    verified: boolean;
  };
  tracks: Array<{ id: string; name: string }>;
}

export interface EventSponsorshipRequestItem {
  id: string;
  eventId: string;
  organizationId: string | null;
  initiatorUserId: string | null;
  direction: string;
  orgName: string;
  contact: string;
  tier: string;
  message: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export async function listEventSponsorsAndRequests(
  eventId: string,
  actor: { id: string; isAdmin?: boolean } | null,
): Promise<{
  isOrganizer: boolean;
  publicSponsors: PublicEventSponsorDTO[];
  sponsors: EventSponsorManagementItem[];
  requests: EventSponsorshipRequestItem[];
} | null> {
  if (!isValidUuid(eventId)) return null;

  const event = await prisma.event.findFirst({
    where: { id: eventId, deletedAt: null },
    select: {
      id: true,
      ownerId: true,
      status: true,
      visibility: true,
      deletedAt: true,
    },
  });
  if (!event) return null;

  const roles = actor
    ? await prisma.eventRole.findMany({
        where: { eventId: event.id, userId: actor.id },
        select: { role: true, status: true },
      })
    : [];

  if (!canViewEvent(event, actor, roles)) {
    return null;
  }

  const resolved = resolveUserEventRoles(event.ownerId, actor, roles);
  const isPrivileged = resolved.isOrganizer || resolved.isAdmin;

  const rawSponsors = await prisma.sponsor.findMany({
    where: {
      eventId: event.id,
      ...(isPrivileged ? {} : { status: "confirmed" }),
    },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          logo: true,
          domain: true,
          verified: true,
        },
      },
      tracks: {
        select: { id: true, name: true },
      },
    },
    orderBy: [{ status: "desc" }, { tier: "asc" }],
  });

  const sponsors: EventSponsorManagementItem[] = rawSponsors.map((s) => ({
    id: s.id,
    organizationId: s.organizationId,
    tier: s.tier,
    status: (s.status === "draft" ? "draft" : "confirmed") as SponsorStatus,
    confirmedAt: s.confirmedAt?.toISOString() ?? null,
    organization: s.organization,
    tracks: s.tracks,
  }));

  const publicSponsors: PublicEventSponsorDTO[] = sponsors
    .filter((s) => isSponsorPubliclyVisible(s))
    .map((s) => ({
      id: s.id,
      tier: s.tier,
      organization: s.organization,
      trackIds: s.tracks.map((t) => t.id),
    }));

  if (!isPrivileged) {
    return {
      isOrganizer: false,
      publicSponsors,
      sponsors: [],
      requests: [],
    };
  }

  const rawRequests = await prisma.sponsorshipRequest.findMany({
    where: { eventId: event.id },
    orderBy: { createdAt: "desc" },
  });

  const requests: EventSponsorshipRequestItem[] = rawRequests.map((r) => ({
    id: r.id,
    eventId: r.eventId,
    organizationId: r.organizationId,
    initiatorUserId: r.initiatorUserId,
    direction: r.direction,
    orgName: r.orgName,
    contact: r.contact,
    tier: r.tier,
    message: r.message,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));

  return {
    isOrganizer: true,
    publicSponsors,
    sponsors,
    requests,
  };
}

export async function getActorSponsorScopeForEvent(
  eventId: string,
  userId: string,
): Promise<{ isSponsorRepForEvent: boolean; actorSponsorIds: string[] }> {
  const sponsorRepRole = await prisma.eventRole.findFirst({
    where: {
      eventId,
      userId,
      role: "sponsor_rep",
      status: "accepted",
    },
    select: { id: true },
  });

  if (!sponsorRepRole) {
    return { isSponsorRepForEvent: false, actorSponsorIds: [] };
  }

  const sponsors = await prisma.sponsor.findMany({
    where: {
      eventId,
      status: "confirmed",
      organization: {
        OR: [{ ownerId: userId }, { members: { some: { userId } } }],
      },
    },
    select: { id: true },
  });

  return {
    isSponsorRepForEvent: true,
    actorSponsorIds: sponsors.map((s) => s.id),
  };
}

export async function getWinnerContactForSponsor(
  eventId: string,
  submissionId: string,
  actor: { id: string; isAdmin?: boolean },
): Promise<
  | { allowed: true; data: WinnerContactDTO }
  | { allowed: false; reason: string }
> {
  if (!isValidUuid(eventId) || !isValidUuid(submissionId)) {
    return { allowed: false, reason: "Invalid ID format" };
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      ownerId: true,
      status: true,
      deletedAt: true,
    },
  });
  if (!event || event.deletedAt !== null) {
    return { allowed: false, reason: "Event not found" };
  }

  const [submission, prize, eventRoles, orgs] = await Promise.all([
    prisma.submission.findUnique({
      where: { id: submissionId },
      select: {
        id: true,
        eventId: true,
        title: true,
        consentFlags: true,
        team: {
          select: {
            name: true,
            members: {
              select: {
                user: {
                  select: {
                    name: true,
                    displayName: true,
                    handle: true,
                    email: true,
                  },
                },
              },
            },
          },
        },
        results: {
          where: { eventId: event.id, rank: { lte: 3 } },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.prize.findFirst({
      where: {
        winnerSubmissionId: submissionId,
        notAwarded: false,
        track: { eventId: event.id },
      },
      select: { id: true },
    }),
    prisma.eventRole.findMany({
      where: { eventId: event.id, userId: actor.id },
      select: { role: true, status: true },
    }),
    prisma.organization.findMany({
      where: {
        OR: [{ ownerId: actor.id }, { members: { some: { userId: actor.id } } }],
      },
      select: { id: true },
    }),
  ]);

  if (!submission) {
    return { allowed: false, reason: "Submission not found" };
  }

  const resolved = resolveUserEventRoles(event.ownerId, actor, eventRoles);
  const representedOrgIds = orgs.map((o) => o.id);

  const confirmedSponsor =
    representedOrgIds.length > 0
      ? await prisma.sponsor.findFirst({
          where: {
            eventId: event.id,
            status: "confirmed",
            organizationId: { in: representedOrgIds },
          },
          select: {
            id: true,
            eventId: true,
            organizationId: true,
            status: true,
          },
        })
      : null;

  const isWinner = Boolean(prize || submission.results.length > 0);
  const check = canViewWinnerContact({
    event: {
      id: event.id,
      status: event.status,
      deletedAt: event.deletedAt,
    },
    sponsor: confirmedSponsor ?? {
      id: "",
      eventId: event.id,
      organizationId: "",
      status: "draft",
    },
    actor: {
      id: actor.id,
      isAdmin: Boolean(actor.isAdmin),
      isEventOrganizer: resolved.isOrganizer,
      isAcceptedEventSponsorRep:
        resolved.isSponsorRep && confirmedSponsor !== null,
      representedOrgIds,
    },
    submission: {
      eventId: submission.eventId,
      consentFlags: submission.consentFlags,
    },
    isWinner,
  });

  if (!check.allowed) {
    logger.warn("sponsor.winner_contact_viewed", {
      actorId: actor.id,
      eventId: event.id,
      outcome: "denied",
      metadata: { submissionId: submission.id, reason: check.reason },
    });
    return { allowed: false, reason: check.reason };
  }

  const consent = parseSubmissionConsentFlags(submission.consentFlags);
  const preferredContactMethod =
    consent.preferredContactMethod ?? "handle_profile";

  const dto: WinnerContactDTO = {
    teamName: submission.team.name,
    submissionTitle: submission.title,
    preferredContactMethod,
    contacts: submission.team.members.map((m) => ({
      name: m.user.displayName ?? m.user.name,
      handle: m.user.handle,
      email: preferredContactMethod === "email" ? m.user.email : null,
    })),
  };

  await logAudit({
    actorId: actor.id,
    eventId: event.id,
    category: "sponsor",
    entity: "submission",
    entityId: submission.id,
    action: "winner_contact_viewed",
    metadata: {
      sponsorId: confirmedSponsor?.id ?? null,
      preferredContactMethod,
    },
  });

  logger.info("sponsor.winner_contact_viewed", {
    actorId: actor.id,
    eventId: event.id,
    outcome: "success",
    metadata: {
      submissionId: submission.id,
      sponsorId: confirmedSponsor?.id ?? null,
      preferredContactMethod,
    },
  });

  return { allowed: true, data: dto };
}
