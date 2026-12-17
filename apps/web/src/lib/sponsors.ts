/**
 * Per-Event Sponsors, Discovery & Consent-Only Winner Contact (#42).
 * Pure TypeScript (zero runtime dependencies) matching `contracts/sponsors.ts`.
 */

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

export const SPONSOR_EVENT_ROLE = "sponsor_rep" as const;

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

const FORBIDDEN_SPONSOR_FIELDS_LOWER = new Set<string>(
  FORBIDDEN_SPONSOR_FIELDS.map((field) => field.toLowerCase()),
);

/**
 * Returns the first forbidden payment/hiring field key found in an input object, or null.
 */
export function findForbiddenSponsorField(input: unknown): string | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (FORBIDDEN_SPONSOR_FIELDS_LOWER.has(key.toLowerCase())) {
      return key;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const nested = findForbiddenSponsorField(value);
      if (nested) return nested;
    }
  }
  return null;
}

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
  role: OrganizationMemberRole | string;
}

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

export interface SponsorshipEventTarget {
  id: string;
  status: string;
  visibility: "public" | "invite_only";
  deletedAt: Date | string | null;
  seekingSponsors: boolean;
}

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
  status: SponsorStatus | string;
}): boolean {
  return sponsor.status === "confirmed";
}

export const PREFERRED_CONTACT_METHODS = [
  "email",
  "handle_profile",
] as const;
export type PreferredContactMethod = (typeof PREFERRED_CONTACT_METHODS)[number];

export interface SubmissionConsentFlags {
  sponsorContactConsent: boolean;
  consentUpdatedAt?: string | null;
  preferredContactMethod?: PreferredContactMethod | null;
}

export function parseSubmissionConsentFlags(
  raw: unknown,
): SubmissionConsentFlags {
  if (!raw || typeof raw !== "object") {
    return {
      sponsorContactConsent: false,
      consentUpdatedAt: null,
      preferredContactMethod: null,
    };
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
    status: SponsorStatus | string;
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
    return {
      allowed: false,
      reason: "Not authorized as a confirmed event sponsor",
    };
  }

  return { allowed: true };
}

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
