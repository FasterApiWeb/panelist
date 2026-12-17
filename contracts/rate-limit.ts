/**
 * Panelist Sprint 1 Contract — API Rate Limiting, Validation & Error Contracts (#6, #41)
 *
 * Canonical contract shared by Backend, SRE, Frontend, and QE.
 */

// ─── 1. Rate Limit Tiers ──────────────────────────────────────────────────────

export type RateLimitTierId =
  | "public_read"
  | "handle_check"
  | "export_csv"
  | "auth_magic_link"
  | "mutation_action";

export interface RateLimitTierConfig {
  id: RateLimitTierId;
  /** Maximum requests allowed within `windowSeconds`. */
  limit: number;
  /** Sliding/fixed window duration in seconds. */
  windowSeconds: number;
  /** Partition key strategy. */
  keyBy: "ip" | "user_or_ip" | "user_and_event";
  /** Route or action scope covered by this tier. */
  appliesTo: readonly string[];
}

export const RATE_LIMIT_TIERS: Record<RateLimitTierId, RateLimitTierConfig> = {
  public_read: {
    id: "public_read",
    limit: 60,
    windowSeconds: 60,
    keyBy: "ip",
    appliesTo: ["GET /api/events"],
  },
  handle_check: {
    id: "handle_check",
    limit: 20,
    windowSeconds: 60,
    keyBy: "ip",
    appliesTo: ["GET /api/handle-check"],
  },
  export_csv: {
    id: "export_csv",
    limit: 10,
    windowSeconds: 60,
    keyBy: "user_and_event",
    appliesTo: ["GET /api/events/[eventId]/export"],
  },
  auth_magic_link: {
    id: "auth_magic_link",
    limit: 5,
    windowSeconds: 300,
    keyBy: "ip",
    appliesTo: ["POST /api/auth/sign-in/magic-link"],
  },
  mutation_action: {
    id: "mutation_action",
    limit: 30,
    windowSeconds: 60,
    keyBy: "user_or_ip",
    appliesTo: [
      "registerForEvent",
      "inviteToEvent",
      "submitSponsorshipRequest",
      "submitReport",
      "castVote",
      "checkIn",
    ],
  },
} as const;

// ─── 2. Rate Limit Headers & 429 Error Contract ───────────────────────────────

export interface RateLimitDecision {
  allowed: boolean;
  tier: RateLimitTierId;
  limit: number;
  remaining: number;
  /** Unix epoch timestamp (seconds) when the current window resets. */
  resetEpochSeconds: number;
  /** Seconds until retry when `allowed === false`. */
  retryAfterSeconds: number;
}

export interface RateLimitHeaders {
  "X-RateLimit-Limit": string;
  "X-RateLimit-Remaining": string;
  "X-RateLimit-Reset": string;
  "Retry-After"?: string;
}

export function buildRateLimitHeaders(
  decision: RateLimitDecision,
): RateLimitHeaders {
  const headers: RateLimitHeaders = {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(Math.max(0, decision.remaining)),
    "X-RateLimit-Reset": String(decision.resetEpochSeconds),
  };

  if (!decision.allowed) {
    headers["Retry-After"] = String(Math.max(1, decision.retryAfterSeconds));
  }

  return headers;
}

export interface RateLimitErrorResponse {
  error: string;
  code: "RATE_LIMIT_EXCEEDED";
  tier: RateLimitTierId;
  retryAfterSeconds: number;
}

export function buildRateLimitErrorBody(
  decision: RateLimitDecision,
): RateLimitErrorResponse {
  return {
    error: "Too many requests. Please try again later.",
    code: "RATE_LIMIT_EXCEEDED",
    tier: decision.tier,
    retryAfterSeconds: Math.max(1, decision.retryAfterSeconds),
  };
}

/**
 * Rate limiter storage contract:
 * - Production/serverless (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` set):
 *   sliding-window via Upstash Redis REST API (no in-memory drift across Vercel lambdas).
 * - Local dev / CI / fallback when Redis env vars are absent:
 *   bounded in-memory token/window store (max 10,000 keys with periodic sweep) so
 *   `next build`, local dev, and Vitest never require Redis network access.
 * - Never block health/static assets; fail open on transient Redis errors with structured warning.
 */
export interface RateLimiterBackendContract {
  check(key: string, tier: RateLimitTierConfig): Promise<RateLimitDecision>;
}

// ─── 3. API Parameter Validation Contract (#6) ────────────────────────────────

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

/**
 * Reference parser/validator for `GET /api/events` query parameters.
 * Rejects non-integer, negative, or out-of-range `limit`/`offset`, and invalid
 * `type`/`status` (including `status=draft`, which is never publicly listable).
 * Backend binds the exact same rules in Zod (`z.coerce.number().int()...`) and returns HTTP 400.
 */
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
