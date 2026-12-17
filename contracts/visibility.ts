/**
 * Panelist Sprint 1 Contract — Visibility, Multi-Role Resolution, Judge Scoping & DTO Sanitization (#40)
 *
 * Canonical contract shared by Backend, Frontend, and QE.
 * Pure TypeScript (zero runtime dependencies) so it can be imported directly
 * by server actions, API routes, RSC pages, and Vitest specs.
 */

export const EVENT_VISIBILITIES = ["public", "invite_only"] as const;
export type EventVisibility = (typeof EVENT_VISIBILITIES)[number];

export const EVENT_STATUSES = [
  "draft",
  "open",
  "live",
  "grace_time",
  "submissions_closed",
  "judging",
  "results",
  "certificates",
  "paused",
  "cancelled",
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

export const EVENT_TYPES = ["hackathon", "conference", "competition"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_ROLE_TYPES = [
  "organizer",
  "co_organizer",
  "judge",
  "mentor",
  "participant",
  "speaker",
  "volunteer",
] as const;
export type EventRoleType = (typeof EVENT_ROLE_TYPES)[number];

export const EVENT_ROLE_STATUSES = [
  "applied",
  "invited",
  "accepted",
  "rejected",
  "waitlisted",
] as const;
export type EventRoleStatus = (typeof EVENT_ROLE_STATUSES)[number];

export const LEADERBOARD_VISIBILITIES = [
  "hidden",
  "after_judging",
  "public",
] as const;
export type LeaderboardVisibility = (typeof LEADERBOARD_VISIBILITIES)[number];

export interface VisibilityEventInput {
  id: string;
  ownerId: string;
  status: EventStatus;
  visibility: EventVisibility;
  deletedAt: Date | string | null;
  leaderboardVisibility?: LeaderboardVisibility | string | null;
  hideAddress?: boolean;
}

export interface VisibilityActorInput {
  id: string;
  isAdmin?: boolean;
}

export interface ActorEventRole {
  role: EventRoleType;
  status: EventRoleStatus;
}

export interface ResolvedEventRoles {
  isOwner: boolean;
  isAdmin: boolean;
  isPrimaryOrganizer: boolean;
  isCoOrganizer: boolean;
  /** True for event owner OR accepted organizer OR accepted co_organizer. */
  isOrganizer: boolean;
  isJudge: boolean;
  isMentor: boolean;
  isParticipant: boolean;
  isSpeaker: boolean;
  isVolunteer: boolean;
  acceptedRoles: EventRoleType[];
  invitedRoles: EventRoleType[];
  appliedRoles: EventRoleType[];
  waitlistedRoles: EventRoleType[];
  rejectedRoles: EventRoleType[];
  /** True when actor is owner or has at least one accepted EventRole. */
  hasAnyActiveRole: boolean;
  /** True when actor has at least one pending EventRole invitation. */
  hasPendingInvitation: boolean;
}

/**
 * Resolves ALL roles a user holds in a single event.
 * Replaces the `userRoles[0]` anti-pattern so multi-role users (e.g. organizer + judge,
 * or rejected participant + accepted judge) resolve every capability deterministically.
 */
export function resolveUserEventRoles(
  ownerId: string,
  actor: VisibilityActorInput | null,
  roles: readonly ActorEventRole[],
): ResolvedEventRoles {
  const actorId = actor?.id ?? null;
  const isOwner = actorId !== null && ownerId === actorId;
  const isAdmin = Boolean(actor?.isAdmin);

  const acceptedRoles: EventRoleType[] = [];
  const invitedRoles: EventRoleType[] = [];
  const appliedRoles: EventRoleType[] = [];
  const waitlistedRoles: EventRoleType[] = [];
  const rejectedRoles: EventRoleType[] = [];

  for (const entry of roles) {
    switch (entry.status) {
      case "accepted":
        acceptedRoles.push(entry.role);
        break;
      case "invited":
        invitedRoles.push(entry.role);
        break;
      case "applied":
        appliedRoles.push(entry.role);
        break;
      case "waitlisted":
        waitlistedRoles.push(entry.role);
        break;
      case "rejected":
        rejectedRoles.push(entry.role);
        break;
    }
  }

  const isPrimaryOrganizer = isOwner || acceptedRoles.includes("organizer");
  const isCoOrganizer = acceptedRoles.includes("co_organizer");
  const isOrganizer = isPrimaryOrganizer || isCoOrganizer;
  const isJudge = acceptedRoles.includes("judge");
  const isMentor = acceptedRoles.includes("mentor");
  const isParticipant = acceptedRoles.includes("participant");
  const isSpeaker = acceptedRoles.includes("speaker");
  const isVolunteer = acceptedRoles.includes("volunteer");

  return {
    isOwner,
    isAdmin,
    isPrimaryOrganizer,
    isCoOrganizer,
    isOrganizer,
    isJudge,
    isMentor,
    isParticipant,
    isSpeaker,
    isVolunteer,
    acceptedRoles,
    invitedRoles,
    appliedRoles,
    waitlistedRoles,
    rejectedRoles,
    hasAnyActiveRole: isOwner || acceptedRoles.length > 0,
    hasPendingInvitation: invitedRoles.length > 0,
  };
}

/**
 * Canonical visibility predicate for any single-event read path (`/events/[slug]`,
 * event management, exports, registrations, Q&A, submissions).
 *
 * Rules (#40):
 * 1. Soft-deleted events (`deletedAt != null`) are never visible on user-facing paths;
 *    only platform admins on `/admin` may inspect them.
 * 2. Draft events (`status === "draft"`) are visible only to the event owner,
 *    accepted organizers/co-organizers, or admins.
 * 3. Invite-only events (`visibility === "invite_only"`) are visible only to the owner,
 *    admins, or users holding an `accepted` or `invited` EventRole for that event.
 * 4. Public non-draft, non-deleted events are visible to everyone (including anonymous).
 */
export function canViewEvent(
  event: VisibilityEventInput,
  actor: VisibilityActorInput | null,
  actorRoles: readonly ActorEventRole[] = [],
  options: { allowAdminDeleted?: boolean } = {},
): boolean {
  const resolved = resolveUserEventRoles(event.ownerId, actor, actorRoles);

  if (event.deletedAt !== null) {
    return Boolean(options.allowAdminDeleted && resolved.isAdmin);
  }

  if (event.status === "draft") {
    return resolved.isOrganizer || resolved.isAdmin;
  }

  if (event.visibility === "invite_only") {
    return (
      resolved.isOrganizer ||
      resolved.isAdmin ||
      resolved.hasAnyActiveRole ||
      resolved.hasPendingInvitation
    );
  }

  return event.visibility === "public";
}

/**
 * Predicate for public event directory listings (`/events` browse & `GET /api/events`).
 * Draft, invite-only, and soft-deleted events MUST NEVER appear in public directory queries.
 */
export function isPubliclyListableEvent(event: VisibilityEventInput): boolean {
  return (
    event.deletedAt === null &&
    event.visibility === "public" &&
    event.status !== "draft"
  );
}

/**
 * Required Prisma `where` clause for public directory queries (`GET /api/events` and
 * the public browse section of `/events`).
 */
export const PUBLIC_EVENT_DIRECTORY_WHERE = {
  deletedAt: null,
  visibility: "public",
  status: { not: "draft" as const },
} as const;

/**
 * Required Prisma `where` filter when loading judge assignments on `/events/[slug]`.
 * Prevents cross-event assignment leakage (`events/[slug]/page.tsx:165`).
 */
export interface JudgeAssignmentWhereContract {
  judgeId: string;
  submission: {
    eventId: string;
  };
}

export function buildJudgeAssignmentWhere(
  judgeId: string,
  eventId: string,
): JudgeAssignmentWhereContract {
  return {
    judgeId,
    submission: { eventId },
  };
}

/**
 * Determines whether the event leaderboard section is visible to the current viewer,
 * and separately whether raw/normalized numeric scores may be included in the DTO.
 */
export function getLeaderboardAccess(
  event: Pick<VisibilityEventInput, "status" | "leaderboardVisibility">,
  roles: Pick<ResolvedEventRoles, "isOrganizer" | "isJudge" | "isAdmin">,
): { canViewSection: boolean; canViewRawScores: boolean } {
  const isPrivileged = roles.isOrganizer || roles.isJudge || roles.isAdmin;
  const resultsPhase =
    event.status === "results" || event.status === "certificates";
  const visibility = event.leaderboardVisibility ?? "hidden";

  const canViewRawScores = isPrivileged;
  const canViewSection =
    isPrivileged ||
    (resultsPhase && visibility !== "hidden") ||
    (visibility === "public" && resultsPhase);

  return { canViewSection, canViewRawScores };
}

/**
 * Determines whether sensitive event logistics (`zoomLink`, `parkingInfo`, exact `location`
 * when `hideAddress` is true) may be serialized to the client.
 */
export function canViewEventLogistics(
  event: Pick<VisibilityEventInput, "hideAddress">,
  roles: Pick<ResolvedEventRoles, "isOrganizer" | "isAdmin" | "hasAnyActiveRole">,
): { canViewMeetingLink: boolean; canViewFullAddress: boolean } {
  const isMember = roles.isOrganizer || roles.isAdmin || roles.hasAnyActiveRole;
  return {
    canViewMeetingLink: isMember,
    canViewFullAddress: !event.hideAddress || isMember,
  };
}

// ─── Sanitized DTO Shapes ─────────────────────────────────────────────────────

/** Safe public user identity (never includes `email`, `phone`, or `dob`). */
export interface PublicUserIdentityDTO {
  id: string;
  name: string | null;
  displayName: string | null;
  handle: string | null;
}

/** Privileged user identity (organizers / admins on management views only). */
export interface OrganizerUserIdentityDTO extends PublicUserIdentityDTO {
  email: string;
}

/** Public `/api/events` & `/events` card DTO — omits owner email & private logistics. */
export interface PublicEventSummaryDTO {
  id: string;
  name: string;
  slug: string;
  type: EventType;
  status: EventStatus;
  startsAt: string | null;
  endsAt: string | null;
  location: string | null;
  isOnline: boolean;
  visibility: EventVisibility;
  topics: string[];
  coverImage: string | null;
  owner: Pick<PublicUserIdentityDTO, "name" | "handle">;
  participantCount: number;
}

/** Event detail DTO gated by viewer role. */
export interface EventDetailDTO extends PublicEventSummaryDTO {
  description: string | null;
  timezone: string;
  zoomLink: string | null;
  parkingInfo: string | null;
  hideAddress: boolean;
  capacity: number | null;
  minAge: number;
  leaderboardVisibility: LeaderboardVisibility;
}

/** Participant-facing team DTO — strips member emails (`events/[slug]/page.tsx:92,141`). */
export interface TeamMemberPublicDTO {
  userId: string;
  user: PublicUserIdentityDTO;
}

export interface TeamPublicDTO {
  id: string;
  name: string;
  captainId: string;
  locked: boolean;
  members: TeamMemberPublicDTO[];
}

/** Judge-facing scoring assignment DTO — privateNote visible only to assigned judge / organizer. */
export interface JudgeAssignmentDTO {
  id: string;
  eventId: string;
  status: "pending" | "done";
  submission: {
    id: string;
    title: string;
    description: string | null;
    repoUrl: string | null;
    demoUrl: string | null;
    team: { name: string };
  };
  track: {
    name: string;
    rubric: {
      criteria: Array<{
        id: string;
        name: string;
        weight: number;
        min: number;
        max: number;
        description: string | null;
        isPrimary: boolean;
      }>;
    } | null;
  };
  scores: Array<{ criterionId: string; value: number }>;
  feedback: {
    teamVisibleText: string;
    privateNote: string;
  } | null;
}

/** Team-facing feedback DTO — strips `privateNote` permanently. */
export interface ParticipantFeedbackDTO {
  assignmentId: string;
  teamVisibleText: string;
}

/** Leaderboard row DTO — strips `raw`, `normalized`, and `overrideReason` unless authorized. */
export interface LeaderboardEntryDTO {
  id: string;
  rank: number | null;
  raw: number | null;
  normalized: number | null;
  overrideReason: string | null;
  track: { name: string };
  submission: {
    title: string;
    team: { name: string };
  };
}

export function sanitizeLeaderboardEntry(
  entry: LeaderboardEntryDTO,
  canViewRawScores: boolean,
): LeaderboardEntryDTO {
  if (canViewRawScores) return entry;
  return {
    ...entry,
    raw: null,
    normalized: null,
    overrideReason: null,
  };
}

/** Public profile DTO (`/u/[handle]`) — only public, non-draft, non-deleted events & certs. */
export interface PublicProfileDTO {
  handle: string;
  displayName: string | null;
  name: string | null;
  city: string | null;
  headline: string | null;
  bio: string | null;
  skills: string[];
  links: Record<string, string>;
  eventRoles: Array<{
    id: string;
    role: EventRoleType;
    event: {
      name: string;
      slug: string;
      type: EventType;
    };
  }>;
  certificates: Array<{
    id: string;
    kind: string;
    place: number | null;
    event: {
      name: string;
      slug: string;
    };
  }>;
}
