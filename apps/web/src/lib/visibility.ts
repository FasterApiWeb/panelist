/**
 * Event visibility, multi-role resolution, judge scoping, and DTO sanitization (#40).
 * Pure TypeScript (zero runtime dependencies) so it can be imported anywhere.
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
  "sponsor_rep",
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
  isSponsorRep: boolean;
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
 * Resolves ALL roles a user holds in a single event, replacing the `userRoles[0]` anti-pattern.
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
  const isSponsorRep = acceptedRoles.includes("sponsor_rep");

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
    isSponsorRep,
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
 * Canonical visibility predicate for any single-event read path.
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

export function isPubliclyListableEvent(event: VisibilityEventInput): boolean {
  return (
    event.deletedAt === null &&
    event.visibility === "public" &&
    event.status !== "draft"
  );
}

/**
 * Required Prisma `where` clause for public directory queries (`/events` and `GET /api/events`).
 */
export const PUBLIC_EVENT_DIRECTORY_WHERE = {
  deletedAt: null,
  visibility: "public" as const,
  status: { not: "draft" as const },
} as const;

export interface JudgeAssignmentWhereContract {
  judgeId: string;
  submission: {
    eventId: string;
  };
}

/**
 * Scopes judge assignment queries strictly to the target event.
 */
export function buildJudgeAssignmentWhere(
  judgeId: string,
  eventId: string,
): JudgeAssignmentWhereContract {
  return {
    judgeId,
    submission: { eventId },
  };
}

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

export interface PublicUserIdentityDTO {
  id: string;
  name: string | null;
  displayName: string | null;
  handle: string | null;
}

export interface OrganizerUserIdentityDTO extends PublicUserIdentityDTO {
  email: string;
}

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

export interface ParticipantFeedbackDTO {
  assignmentId: string;
  teamVisibleText: string;
}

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

/**
 * Validates that a user-supplied URL uses an http: or https: scheme before rendering in href.
 */
export function safeHref(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}
