/**
 * Auth, RBAC, registration integrity, safe redirects, CSV neutralization, and API query validation (#39, #41, #6).
 * Pure TypeScript (zero runtime side-effects) so it can be imported in proxy, RSC, server actions, and tests.
 */

import type { EventRoleStatus, EventRoleType, EventVisibility } from "./visibility";

// ─── 1. Registration Role Allowlist (#39) ──────────────────────────────────────

export const SELF_REGISTRATION_ROLES = [
  "participant",
  "judge",
  "mentor",
  "speaker",
] as const;
export type SelfRegistrationRole = (typeof SELF_REGISTRATION_ROLES)[number];

export const INVITABLE_ROLES = [
  "judge",
  "mentor",
  "co_organizer",
  "speaker",
  "participant",
  "sponsor_rep",
] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export const ROLE_DECISION_STATUSES = ["accepted", "rejected"] as const;
export type RoleDecisionStatus = (typeof ROLE_DECISION_STATUSES)[number];

export function isSelfRegistrationRole(
  role: string,
): role is SelfRegistrationRole {
  return (SELF_REGISTRATION_ROLES as readonly string[]).includes(role);
}

// ─── 2. Invite-Only Enforcement (#39) ─────────────────────────────────────────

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

export const CONFLICTING_ROLES_MAP: Record<EventRoleType, readonly EventRoleType[]> = {
  participant: ["organizer", "co_organizer", "judge", "mentor", "sponsor_rep"],
  judge: ["participant"],
  mentor: ["participant"],
  organizer: ["participant"],
  co_organizer: ["participant"],
  speaker: [],
  volunteer: [],
  sponsor_rep: ["participant"],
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

export function canManageRoleTarget(
  actor: {
    id: string;
    isAdmin: boolean;
    isPrimaryOrganizer: boolean;
    isCoOrganizer: boolean;
  },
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
      return {
        allowed: false,
        reason: "Only the event owner or admin can delete an event",
      };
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

export const INVITE_USER_NOT_FOUND_ERROR =
  "No Panelist account found for that email. Ask them to sign up first, then invite again." as const;

// ─── 6. 18+ Age Attestation Contract (#39) ───────────────────────────────────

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

export function sanitizeNextUrl(
  raw: string | null | undefined,
  fallback: string = DEFAULT_POST_AUTH_PATH,
): string {
  if (!raw || typeof raw !== "string") return fallback;

  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return fallback;

  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) return fallback;

  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }

  if (/[\u0000-\u001F\u007F\\]/.test(decoded)) return fallback;

  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (!decoded.startsWith("/") || decoded.startsWith("//")) return fallback;

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://panelist.local");
  } catch {
    return fallback;
  }

  if (parsed.origin !== "https://panelist.local") return fallback;
  if (parsed.pathname.startsWith("//")) return fallback;

  if (parsed.pathname === "/login" || parsed.pathname === "/signup") {
    return fallback;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

// ─── 8. Organization Ownership Contract (#41 / #6) ────────────────────────────

export function canManageOrganization(
  org: { ownerId: string | null },
  actor: { id: string; isAdmin: boolean },
): boolean {
  if (actor.isAdmin) return true;
  return org.ownerId !== null && org.ownerId === actor.id;
}

// ─── 9. Ticket Token Entropy & Authorization (#41 / #6) ───────────────────────

export const TICKET_QR_PREFIX = "PNL-";
export const TICKET_QR_MIN_ENTROPY_BYTES = 16;
export const TICKET_QR_REGEX = /^PNL-[0-9A-F]{32}$/;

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

export function neutralizeCsvCell(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined) return "";
  let str = String(value);

  if (
    CSV_FORMULA_TRIGGER_RE.test(str) ||
    CSV_FORMULA_TRIGGER_RE.test(str.trimStart())
  ) {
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

// ─── 11. API Query & UUID Validation (#6) ─────────────────────────────────────

export interface ApiValidationFieldError {
  field: string;
  message: string;
}

export interface ApiErrorResponse {
  error: string;
  code:
    | "VALIDATION_ERROR"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "RATE_LIMIT_EXCEEDED";
  details?: ApiValidationFieldError[];
}

export const EVENTS_LIST_QUERY_BOUNDS = {
  defaultLimit: 20,
  minLimit: 1,
  maxLimit: 100,
  defaultOffset: 0,
  minOffset: 0,
  maxOffset: 10_000,
} as const;

export const EXPORT_TYPES = ["participants", "scores", "results"] as const;
export type ExportType = (typeof EXPORT_TYPES)[number];

export const UUID_V4_OR_ANY_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_V4_OR_ANY_REGEX.test(value);
}

export interface EventsListQueryParams {
  type?: "hackathon" | "conference" | "competition";
  status?:
    | "open"
    | "live"
    | "grace_time"
    | "submissions_closed"
    | "judging"
    | "results"
    | "certificates"
    | "paused"
    | "cancelled";
  limit: number;
  offset: number;
}

export function validateEventsListQuery(
  searchParams: URLSearchParams,
):
  | { ok: true; data: EventsListQueryParams }
  | { ok: false; response: ApiErrorResponse } {
  const details: ApiValidationFieldError[] = [];

  const rawType = searchParams.get("type");
  const allowedTypes = ["hackathon", "conference", "competition"] as const;
  let type: EventsListQueryParams["type"];
  if (rawType !== null && rawType !== "") {
    if (!(allowedTypes as readonly string[]).includes(rawType)) {
      details.push({
        field: "type",
        message: `type must be one of: ${allowedTypes.join(", ")}`,
      });
    } else {
      type = rawType as EventsListQueryParams["type"];
    }
  }

  const rawStatus = searchParams.get("status");
  const allowedPublicStatuses = [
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
  let status: EventsListQueryParams["status"];
  if (rawStatus !== null && rawStatus !== "") {
    if (!(allowedPublicStatuses as readonly string[]).includes(rawStatus)) {
      details.push({
        field: "status",
        message: `status must be one of: ${allowedPublicStatuses.join(", ")}`,
      });
    } else {
      status = rawStatus as EventsListQueryParams["status"];
    }
  }

  const rawLimit = searchParams.get("limit");
  let limit: number = EVENTS_LIST_QUERY_BOUNDS.defaultLimit;
  if (rawLimit !== null && rawLimit !== "") {
    if (!/^-?\d+$/.test(rawLimit)) {
      details.push({ field: "limit", message: "limit must be an integer" });
    } else {
      const parsed = Number(rawLimit);
      if (
        parsed < EVENTS_LIST_QUERY_BOUNDS.minLimit ||
        parsed > EVENTS_LIST_QUERY_BOUNDS.maxLimit
      ) {
        details.push({
          field: "limit",
          message: `limit must be between ${EVENTS_LIST_QUERY_BOUNDS.minLimit} and ${EVENTS_LIST_QUERY_BOUNDS.maxLimit}`,
        });
      } else {
        limit = parsed;
      }
    }
  }

  const rawOffset = searchParams.get("offset");
  let offset: number = EVENTS_LIST_QUERY_BOUNDS.defaultOffset;
  if (rawOffset !== null && rawOffset !== "") {
    if (!/^-?\d+$/.test(rawOffset)) {
      details.push({ field: "offset", message: "offset must be an integer" });
    } else {
      const parsed = Number(rawOffset);
      if (
        parsed < EVENTS_LIST_QUERY_BOUNDS.minOffset ||
        parsed > EVENTS_LIST_QUERY_BOUNDS.maxOffset
      ) {
        details.push({
          field: "offset",
          message: `offset must be between ${EVENTS_LIST_QUERY_BOUNDS.minOffset} and ${EVENTS_LIST_QUERY_BOUNDS.maxOffset}`,
        });
      } else {
        offset = parsed;
      }
    }
  }

  if (details.length > 0) {
    return {
      ok: false,
      response: {
        error: details[0].message,
        code: "VALIDATION_ERROR",
        details,
      },
    };
  }

  return {
    ok: true,
    data: {
      ...(type ? { type } : {}),
      ...(status ? { status } : {}),
      limit,
      offset,
    },
  };
}
