/**
 * Panelist Sprint 1 Contract — Auth, RBAC, Registration Integrity, Safe Redirects & Ownership (#39, #41, #6)
 *
 * Canonical contract shared by Backend, Frontend, and QE.
 */

import type { EventRoleStatus, EventRoleType, EventVisibility } from "./visibility";

// ─── 1. Registration Role Allowlist (#39) ──────────────────────────────────────

/**
 * Only these roles may be self-selected via `registerForEvent()`.
 * Privileged roles (`organizer`, `co_organizer`) and unimplemented self-reg roles
 * (`volunteer`) MUST be rejected by Zod and server-side validation.
 */
export const SELF_REGISTRATION_ROLES = [
  "participant",
  "judge",
  "mentor",
  "speaker",
] as const;
export type SelfRegistrationRole = (typeof SELF_REGISTRATION_ROLES)[number];

/** Roles that organizers/co-organizers may invite via `inviteToEvent()`. */
export const INVITABLE_ROLES = [
  "judge",
  "mentor",
  "co_organizer",
  "speaker",
  "participant",
] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

/** Roles allowed on `updateRoleStatus()` target transitions. */
export const ROLE_DECISION_STATUSES = ["accepted", "rejected"] as const;
export type RoleDecisionStatus = (typeof ROLE_DECISION_STATUSES)[number];

export function isSelfRegistrationRole(
  role: string,
): role is SelfRegistrationRole {
  return (SELF_REGISTRATION_ROLES as readonly string[]).includes(role);
}

// ─── 2. Invite-Only Enforcement (#39) ─────────────────────────────────────────

/**
 * Self-registration is ONLY allowed on `public` events in `open` or `live` status.
 * On `invite_only` events, users must hold an existing `invited` EventRole and use
 * `acceptInvitation()`.
 */
export function canSelfRegisterForEvent(
  visibility: EventVisibility,
  status: string,
): { allowed: true } | { allowed: false; reason: string } {
  if (visibility === "invite_only") {
    return {
      allowed: false,
      reason: "This event is invite-only. Accept an invitation to join.",
    };
  }
  if (status !== "open" && status !== "live") {
    return { allowed: false, reason: "Registration is not open" };
  }
  return { allowed: true };
}

// ─── 3. Bidirectional Role Conflict Matrix (#39) ──────────────────────────────

/**
 * Bidirectional conflict pairs within the SAME event:
 * - A `participant` cannot simultaneously be `organizer`, `co_organizer`, `judge`, or `mentor`.
 * - Conversely, an active (`accepted` or `applied` or `invited`) `organizer`, `co_organizer`,
 *   `judge`, or `mentor` cannot register as `participant`, and an active `participant`
 *   cannot apply/accept `judge`, `mentor`, `organizer`, or `co_organizer`.
 * - `speaker` and `volunteer` do not conflict with judging/organizing unless explicitly
 *   flagged via `Conflict`, though a `participant` who also judges is always blocked.
 */
export const CONFLICTING_ROLES_MAP: Record<EventRoleType, readonly EventRoleType[]> = {
  participant: ["organizer", "co_organizer", "judge", "mentor"],
  judge: ["participant"],
  mentor: ["participant"],
  organizer: ["participant"],
  co_organizer: ["participant"],
  speaker: [],
  volunteer: [],
} as const;

export interface ExistingRoleRecord {
  role: EventRoleType;
  status: EventRoleStatus;
}

const ACTIVE_CONFLICT_STATUSES: readonly EventRoleStatus[] = [
  "accepted",
  "invited",
  "applied",
  "waitlisted",
];

/**
 * Checks whether granting or applying for `targetRole` conflicts with any non-rejected
 * role the user already holds (or owns) in the same event.
 */
export function findRoleConflict(
  targetRole: EventRoleType,
  existingRoles: readonly ExistingRoleRecord[],
  isEventOwner: boolean,
): EventRoleType | null {
  const disallowed = CONFLICTING_ROLES_MAP[targetRole];

  if (isEventOwner && disallowed.includes("organizer")) {
    return "organizer";
  }

  for (const existing of existingRoles) {
    if (!ACTIVE_CONFLICT_STATUSES.includes(existing.status)) continue;
    if (disallowed.includes(existing.role)) {
      return existing.role;
    }
  }

  return null;
}

// ─── 4. Owner Protection & Co-Organizer Permission Boundaries (#39) ───────────

export type RoleManagementAction =
  | "accept_or_reject_application"
  | "remove_role"
  | "invite_role"
  | "delete_event"
  | "manage_co_organizers";

export interface RoleTargetContext {
  eventOwnerId: string;
  targetUserId: string;
  targetRole: EventRoleType;
}

/**
 * Enforces owner protection and co-organizer boundaries:
 * - No user (including co-organizers, other organizers, or the owner via role mutation)
 *   may reject, revoke, or demote the event owner's `organizer` role.
 * - Only the event owner or primary `organizer` (or platform `isAdmin`) may add/remove
 *   `co_organizer` or `organizer` roles or delete a draft event.
 * - `co_organizer` may manage `participant`, `judge`, `mentor`, `speaker`, `volunteer`.
 */
export function canManageRoleTarget(
  actor: { id: string; isAdmin: boolean; isPrimaryOrganizer: boolean; isCoOrganizer: boolean },
  action: RoleManagementAction,
  target: RoleTargetContext,
): { allowed: true } | { allowed: false; reason: string } {
  const isTargetOwner = target.targetUserId === target.eventOwnerId;

  if (
    isTargetOwner &&
    target.targetRole === "organizer" &&
    (action === "accept_or_reject_application" || action === "remove_role")
  ) {
    return {
      allowed: false,
      reason: "Event owner role cannot be modified or removed",
    };
  }

  if (action === "delete_event") {
    if (actor.id !== target.eventOwnerId && !actor.isAdmin) {
      return { allowed: false, reason: "Only the event owner or admin can delete an event" };
    }
    return { allowed: true };
  }

  const touchesOrganizerTier =
    target.targetRole === "organizer" || target.targetRole === "co_organizer";

  if (action === "manage_co_organizers" || touchesOrganizerTier) {
    if (!actor.isPrimaryOrganizer && !actor.isAdmin) {
      return {
        allowed: false,
        reason: "Only the event owner or primary organizer can manage organizer roles",
      };
    }
    return { allowed: true };
  }

  if (!actor.isPrimaryOrganizer && !actor.isCoOrganizer && !actor.isAdmin) {
    return { allowed: false, reason: "Not authorized" };
  }

  return { allowed: true };
}

// ─── 5. Honest Invitation Persistence Contract (#39) ──────────────────────────

/**
 * Current `EventRole` schema requires `userId` (`users.id` UUID).
 * Until an email-based `EventInvitation` table is introduced in a schema migration,
 * `inviteToEvent(eventId, email, role)` MUST NOT silently succeed when no user exists
 * for `email` (`registration.ts:285`).
 */
export type InvitePersistenceOutcome =
  | {
      code: "INVITED_EXISTING_USER";
      success: true;
      eventRoleId: string;
    }
  | {
      code: "USER_NOT_FOUND";
      success: false;
      error: "No Panelist account found for that email. Ask them to sign up first, then invite again.";
    }
  | {
      code: "ALREADY_HAS_ROLE";
      success: false;
      error: string;
    }
  | {
      code: "ROLE_CONFLICT";
      success: false;
      error: string;
    };

// ─── 6. 18+ Age Attestation Contract (#39) ───────────────────────────────────

/**
 * Panelist is strictly 18+ (per `panelist-architect/SKILL.md`, `Event.minAge = 18`,
 * and `SignupForm`). `terms/page.tsx` MUST be aligned from "13 years old" to "18 years old".
 *
 * Schema addition (owned by `db` in Sprint 1):
 *   User.attested18PlusAt DateTime? @map("attested_18_plus_at")
 *
 * Enforcement:
 * - Signup flow requires `attested18Plus === true` before sending magic link / completing onboarding.
 * - `registerForEvent()` requires either `dbUser.attested18PlusAt !== null` OR
 *   explicit `attested18Plus: true` passed in the registration payload (which persists
 *   `attested18PlusAt = new Date()` on `User`).
 * - If `dbUser.dob` is present and age < `Math.max(18, event.minAge)`, registration is rejected.
 */
export interface AttestationInput {
  attested18Plus: boolean;
}

export const ATTESTATION_ERROR_MESSAGE =
  "You must confirm that you are at least 18 years old to use Panelist and register for events.";

export function hasSatisfiedAgeAttestation(params: {
  existingAttestedAt: Date | string | null;
  submittedAttestation?: boolean;
  dob?: Date | string | null;
  eventMinAge?: number;
  now?: Date;
}): { ok: true } | { ok: false; error: string } {
  const minAge = Math.max(18, params.eventMinAge ?? 18);

  if (params.dob) {
    const birthDate = new Date(params.dob);
    const now = params.now ?? new Date();
    let age = now.getUTCFullYear() - birthDate.getUTCFullYear();
    const monthDiff = now.getUTCMonth() - birthDate.getUTCMonth();
    if (
      monthDiff < 0 ||
      (monthDiff === 0 && now.getUTCDate() < birthDate.getUTCDate())
    ) {
      age--;
    }
    if (age < minAge) {
      return {
        ok: false,
        error: `You must be at least ${minAge} years old for this event.`,
      };
    }
  }

  if (params.existingAttestedAt || params.submittedAttestation === true) {
    return { ok: true };
  }

  return { ok: false, error: ATTESTATION_ERROR_MESSAGE };
}

// ─── 7. Safe Post-Login Redirect Contract (#41) ───────────────────────────────

export const DEFAULT_POST_AUTH_PATH = "/dashboard";

/**
 * Validates and normalizes any user-supplied `next` / `callbackURL` redirect target
 * across `src/proxy.ts`, `/login`, and `/signup`.
 *
 * Rejects:
 * - Null/empty/non-string values -> returns `fallback`
 * - Absolute URLs (`https://evil.com`, `http://...`, `javascript:...`, `data:...`)
 * - Protocol-relative URLs (`//evil.com`, `///evil.com`)
 * - Backslash/control-char tricks (`/\evil.com`, `\/evil.com`, `\n`, `\r`, `\0`)
 * - Percent-encoded bypass attempts (`/%2f/evil.com`, `/%5cevil.com`)
 * - Auth loop paths (`/login`, `/signup`)
 */
export function sanitizeNextUrl(
  raw: string | null | undefined,
  fallback: string = DEFAULT_POST_AUTH_PATH,
): string {
  if (!raw || typeof raw !== "string") return fallback;

  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  // Reject control characters and backslashes before or after single decode.
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) return fallback;

  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }

  if (/[\u0000-\u001F\u007F\\]/.test(decoded)) return fallback;

  // Must start with a single `/` and NOT `//` on either raw or decoded strings.
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (!decoded.startsWith("/") || decoded.startsWith("//")) return fallback;

  // Parse relative to a fixed dummy origin to reject scheme/host smuggling.
  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://panelist.local");
  } catch {
    return fallback;
  }

  if (parsed.origin !== "https://panelist.local") return fallback;
  if (parsed.pathname.startsWith("//")) return fallback;

  // Prevent redirect loops back into auth entrypoints.
  if (parsed.pathname === "/login" || parsed.pathname === "/signup") {
    return fallback;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

// ─── 8. Organization Ownership Contract (#41 / #6) ────────────────────────────

/**
 * Schema addition (owned by `db` in Sprint 1):
 *   Organization.ownerId String? @map("owner_id") @db.Uuid (or non-null after backfill)
 *
 * Authorization rule for `updateOrganization` & `deleteOrganization`:
 * - `org.ownerId !== null && org.ownerId === actor.id` OR `actor.isAdmin === true`
 * - Legacy unowned orgs (`ownerId === null`) can only be mutated/deleted by `isAdmin`.
 * - `createOrganization` sets `ownerId = dbUser.id`.
 */
export function canManageOrganization(
  org: { ownerId: string | null },
  actor: { id: string; isAdmin: boolean },
): boolean {
  if (actor.isAdmin) return true;
  return org.ownerId !== null && org.ownerId === actor.id;
}

// ─── 9. Ticket Token Entropy & Authorization (#41 / #6) ───────────────────────

/**
 * Replaces `PNL-${randomUUID().slice(0, 8)}` (32-bit entropy) with a prefix +
 * at least 128 bits (16 random bytes = 32 hex chars) from `crypto.randomBytes(16)`.
 * Format: `PNL-<32 uppercase hex chars>` (total length 36, 128 bits CSPRNG entropy).
 */
export const TICKET_QR_PREFIX = "PNL-";
export const TICKET_QR_MIN_ENTROPY_BYTES = 16;
export const TICKET_QR_REGEX = /^PNL-[0-9A-F]{32}$/;

/**
 * Ticket visibility boundary:
 * - Organizer / co-organizer of `eventId` (or admin): may list/issue/check-in event tickets.
 * - Ticket holder (`eventRole.userId === actor.id` and `eventRole.status === "accepted"`):
 *   may view ONLY their own ticket's `qrCode` and check-in status.
 * - Other participants/judges/public: MUST NOT see anyone else's `qrCode`.
 */
export function canViewTicketQrCode(params: {
  ticketOwnerUserId: string;
  actorId: string;
  actorIsEventOrganizer: boolean;
  actorIsAdmin: boolean;
}): boolean {
  return (
    params.actorIsAdmin ||
    params.actorIsEventOrganizer ||
    params.ticketOwnerUserId === params.actorId
  );
}

// ─── 10. CSV Formula Neutralization (#6) ──────────────────────────────────────

const CSV_FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) in CSV exports
 * (`/api/events/[eventId]/export`) and applies RFC 4180 quoting.
 */
export function neutralizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);

  // Prefix formula-leading payloads (including leading whitespace before formula chars if trimmed).
  if (CSV_FORMULA_TRIGGER_RE.test(str) || CSV_FORMULA_TRIGGER_RE.test(str.trimStart())) {
    str = `'${str}`;
  }

  if (
    str.includes(",") ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
