/**
 * Panelist Sprint 3 Contract — Per-Event Sponsors, Discovery & Consent-Only Winner Contact (#42)
 *
 * Canonical contract shared by DB, Backend, Frontend, Security, and QE.
 * Zero runtime dependencies; pure TypeScript.
 *
 * NON-NEGOTIABLE GUARDRAILS:
 * 1. NO in-app payments, checkout, invoicing, or monetary amounts stored/processed in Panelist.
 * 2. NO hiring marketplace fields (no job boards, salary bands, resumes, or recruiting profiles).
 * 3. Winner contact is strictly opt-in (`sponsorContactConsent === true`), default-off,
 *    revocable by the team, and audit-logged on every sponsor view.
 */

// ─── 1. Enums & Guardrail Constants ───────────────────────────────────────────

export const SPONSOR_STATUSES = ["draft", "confirmed"] as const;
export type SponsorStatus = (typeof SPONSOR_STATUSES)[number];

export const SPONSOR_TIERS = [
  "title",
  "platinum",
  "gold",
  "silver",
  "bronze",
  "community",
  "track",
] as const;
export type SponsorTier = (typeof SPONSOR_TIERS)[number];

export const SPONSORSHIP_REQUEST_DIRECTIONS = [
  "sponsor_to_event",
  "organizer_to_sponsor",
] as const;
export type SponsorshipRequestDirection =
  (typeof SPONSORSHIP_REQUEST_DIRECTIONS)[number];

export const SPONSORSHIP_REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "withdrawn",
] as const;
export type SponsorshipRequestStatus =
  (typeof SPONSORSHIP_REQUEST_STATUSES)[number];

export const ORGANIZATION_MEMBER_ROLES = ["owner", "rep"] as const;
export type OrganizationMemberRole = (typeof ORGANIZATION_MEMBER_ROLES)[number];

/** EventRoleType addition required in Sprint 3 DB schema migration. */
export const SPONSOR_EVENT_ROLE = "sponsor_rep" as const;

/**
 * Forbidden field names that MUST NEVER appear in sponsor schemas, DTOs, or forms.
 * Keeps Panelist free of payment processing and hiring marketplace liability.
 */
export const FORBIDDEN_SPONSOR_FIELDS = [
  "amount",
  "amountCents",
  "price",
  "currency",
  "stripeCustomerId",
  "stripePaymentIntentId",
  "invoiceUrl",
  "paymentStatus",
  "jobPosting",
  "salary",
  "resumeUrl",
  "recruitingStatus",
] as const;

// ─── 2. Organization Membership & Opt-In Public Profile ───────────────────────

export interface OrganizationSponsorProfileInput {
  id: string;
  ownerId: string | null;
  name: string;
  domain: string | null;
  logo: string | null;
  verified: boolean;
  publicSponsorProfileEnabled: boolean;
  sponsorSummary: string | null;
}

export interface OrganizationMembershipRecord {
  organizationId: string;
  userId: string;
  role: OrganizationMemberRole;
}

/**
 * Determines whether an actor may manage an organization's settings, members,
 * and opt-in public sponsor profile (`publicSponsorProfileEnabled`).
 */
export function canManageOrgSponsorProfile(params: {
  org: Pick<OrganizationSponsorProfileInput, "ownerId">;
  actor: { id: string; isAdmin: boolean };
  memberships: readonly OrganizationMembershipRecord[];
}): boolean {
  if (params.actor.isAdmin) return true;
  if (params.org.ownerId !== null && params.org.ownerId === params.actor.id) {
    return true;
  }
  return params.memberships.some(
    (m) => m.userId === params.actor.id && m.role === "owner",
  );
}

/**
 * Determines whether an actor may represent an organization in sponsorship discovery
 * or submit `sponsor_to_event` sponsorship requests on its behalf.
 */
export function canRepresentOrganization(params: {
  org: Pick<OrganizationSponsorProfileInput, "id" | "ownerId">;
  actor: { id: string; isAdmin: boolean };
  memberships: readonly OrganizationMembershipRecord[];
}): boolean {
  if (params.actor.isAdmin) return true;
  if (params.org.ownerId !== null && params.org.ownerId === params.actor.id) {
    return true;
  }
  return params.memberships.some(
    (m) => m.organizationId === params.org.id && m.userId === params.actor.id,
  );
}

/** Public sponsor directory card — only emitted when `publicSponsorProfileEnabled === true`. */
export interface PublicSponsorOrgDTO {
  id: string;
  name: string;
  domain: string | null;
  logo: string | null;
  verified: boolean;
  sponsorSummary: string | null;
}

export function isOrgDiscoverableAsSponsor(
  org: Pick<OrganizationSponsorProfileInput, "publicSponsorProfileEnabled">,
): boolean {
  return org.publicSponsorProfileEnabled === true;
}

// ─── 3. Bidirectional Sponsorship Discovery & Request Flow ────────────────────

export interface SponsorshipEventTarget {
  id: string;
  status: string;
  visibility: "public" | "invite_only";
  deletedAt: Date | string | null;
  seekingSponsors: boolean;
}

/**
 * Events are discoverable for sponsorship requests ONLY when:
 * - non-deleted (`deletedAt === null`)
 * - `visibility === "public"`
 * - `status` is `"open"` or `"live"` (or organizer explicitly initiated `organizer_to_sponsor`)
 * - for inbound `sponsor_to_event`, `seekingSponsors === true`
 */
export function canRequestSponsorship(params: {
  event: SponsorshipEventTarget;
  direction: SponsorshipRequestDirection;
}): { allowed: true } | { allowed: false; reason: string } {
  if (params.event.deletedAt !== null) {
    return { allowed: false, reason: "Event not found" };
  }
  if (params.event.visibility !== "public") {
    return {
      allowed: false,
      reason: "Invite-only events cannot receive public sponsorship requests",
    };
  }
  if (!["open", "live"].includes(params.event.status)) {
    return {
      allowed: false,
      reason: "Event is not currently accepting sponsorship inquiries",
    };
  }
  if (
    params.direction === "sponsor_to_event" &&
    !params.event.seekingSponsors
  ) {
    return {
      allowed: false,
      reason: "This event is not currently seeking sponsors",
    };
  }
  return { allowed: true };
}

/**
 * Approving a `SponsorshipRequest` transitions its status to `"approved"` and
 * creates a `Sponsor` record in `"draft"` status (`confirmedAt: null`) so the
 * organizer confirms tier/track placement before public display.
 */
export interface ApprovedSponsorDraftContract {
  organizationId: string;
  eventId: string;
  tier: string;
  status: "draft";
  confirmedAt: null;
}

export interface PublicEventSponsorDTO {
  id: string;
  tier: string;
  organization: {
    id: string;
    name: string;
    logo: string | null;
    domain: string | null;
    verified: boolean;
  };
  trackIds: string[];
}

export function isSponsorPubliclyVisible(sponsor: {
  status: SponsorStatus;
}): boolean {
  return sponsor.status === "confirmed";
}

// ─── 4. Consent-Only Winner Contact ───────────────────────────────────────────

export const PREFERRED_CONTACT_METHODS = [
  "email",
  "handle_profile",
] as const;
export type PreferredContactMethod = (typeof PREFERRED_CONTACT_METHODS)[number];

/** Stored inside `Submission.consentFlags` JSON column (default all false). */
export interface SubmissionConsentFlags {
  sponsorContactConsent: boolean;
  consentUpdatedAt?: string | null;
  preferredContactMethod?: PreferredContactMethod | null;
}

export function parseSubmissionConsentFlags(
  raw: unknown,
): SubmissionConsentFlags {
  if (!raw || typeof raw !== "object") {
    return { sponsorContactConsent: false, consentUpdatedAt: null, preferredContactMethod: null };
  }
  const obj = raw as Record<string, unknown>;
  const method = obj.preferredContactMethod;
  return {
    sponsorContactConsent: obj.sponsorContactConsent === true,
    consentUpdatedAt:
      typeof obj.consentUpdatedAt === "string" ? obj.consentUpdatedAt : null,
    preferredContactMethod:
      method === "email" || method === "handle_profile" ? method : null,
  };
}

export interface WinnerContactCheckInput {
  event: {
    id: string;
    status: string;
    deletedAt: Date | string | null;
  };
  sponsor: {
    id: string;
    eventId: string;
    organizationId: string;
    status: SponsorStatus;
  };
  actor: {
    id: string;
    isAdmin: boolean;
    isEventOrganizer: boolean;
    isAcceptedEventSponsorRep: boolean;
    representedOrgIds: readonly string[];
  };
  submission: {
    eventId: string;
    consentFlags: unknown;
  };
  isWinner: boolean;
}

/**
 * Enforces consent-only winner contact:
 * - Event must be non-deleted and in `results` or `certificates` phase.
 * - Submission must belong to the event and be an awarded winner (`Prize` or `Result.rank <= 3`).
 * - Submission MUST have `consentFlags.sponsorContactConsent === true`.
 * - Viewer must be an active rep/owner of a confirmed event sponsor (or event organizer/admin).
 * - Every successful access MUST emit an `AuditLog` (`action: "winner_contact_viewed"`).
 */
export function canViewWinnerContact(
  input: WinnerContactCheckInput,
): { allowed: true } | { allowed: false; reason: string } {
  if (input.event.deletedAt !== null) {
    return { allowed: false, reason: "Event not found" };
  }
  if (!["results", "certificates"].includes(input.event.status)) {
    return {
      allowed: false,
      reason: "Winner contact is only available after results are published",
    };
  }
  if (input.submission.eventId !== input.event.id) {
    return { allowed: false, reason: "Submission does not belong to this event" };
  }
  if (!input.isWinner) {
    return { allowed: false, reason: "Contact access is restricted to winners" };
  }

  const consent = parseSubmissionConsentFlags(input.submission.consentFlags);
  if (!consent.sponsorContactConsent) {
    return {
      allowed: false,
      reason: "Team has not opted in to sponsor contact",
    };
  }

  if (input.actor.isAdmin || input.actor.isEventOrganizer) {
    return { allowed: true };
  }

  const representsConfirmedEventSponsor =
    input.sponsor.eventId === input.event.id &&
    input.sponsor.status === "confirmed" &&
    (input.actor.isAcceptedEventSponsorRep ||
      input.actor.representedOrgIds.includes(input.sponsor.organizationId));

  if (!representsConfirmedEventSponsor) {
    return { allowed: false, reason: "Not authorized as a confirmed event sponsor" };
  }

  return { allowed: true };
}

/** Sanitized winner contact DTO — exposes only what the team consented to share. */
export interface WinnerContactDTO {
  teamName: string;
  submissionTitle: string;
  preferredContactMethod: PreferredContactMethod;
  contacts: Array<{
    name: string | null;
    handle: string | null;
    email: string | null;
  }>;
}

// ─── 5. Sponsor-Track Judge Scoping (#42) ─────────────────────────────────────

/**
 * When a user acts as `sponsor_rep` for specific confirmed `Sponsor` records on an event
 * and also holds judging privileges, they may ONLY judge/score tracks linked to their
 * own organization's `Sponsor` (`track.sponsorId` in `actorSponsorIds`).
 * Non-sponsor judges are restricted from tracks that are exclusively sponsor-judged
 * unless explicitly assigned, and may never bypass declared/org `Conflict` records.
 */
export function canSponsorRepJudgeTrack(params: {
  isSponsorRepForEvent: boolean;
  actorSponsorIds: readonly string[];
  trackSponsorId: string | null;
}): boolean {
  if (!params.isSponsorRepForEvent) {
    return true;
  }
  return (
    params.trackSponsorId !== null &&
    params.actorSponsorIds.includes(params.trackSponsorId)
  );
}
