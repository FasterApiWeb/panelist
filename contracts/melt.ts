/**
 * Panelist Sprint 4 Contract — MELT Observability (Metrics, Events, Logs, Traces) (#25–#28)
 *
 * Canonical contract shared by SRE, DB, Backend, Frontend, DevOps, and QE.
 * Zero runtime dependencies; pure TypeScript.
 */

// ─── 1. Logs (`#25` — `packages/shared/src/logger.ts`) ────────────────────────

export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const LOG_OUTCOMES = [
  "success",
  "denied",
  "validation_error",
  "rate_limited",
  "not_found",
  "error",
] as const;
export type LogOutcome = (typeof LOG_OUTCOMES)[number];

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  service: "panelist-web";
  action: string;
  outcome: LogOutcome;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  actorId?: string;
  eventId?: string;
  durationMs?: number;
  errorCode?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Keys whose values MUST be redacted to `"[REDACTED]"` before emitting logs,
 * trace attributes, or audit snapshots.
 */
export const SENSITIVE_REDACT_KEYS = [
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "set-cookie",
  "accesstoken",
  "refreshtoken",
  "idtoken",
  "qrcode",
  "email",
  "phone",
  "dob",
  "database_url",
  "database_url_unpooled",
  "better_auth_secret",
  "resend_api_key",
] as const;

export function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return (
    (SENSITIVE_REDACT_KEYS as readonly string[]).includes(normalized) ||
    normalized.includes("secret") ||
    normalized.includes("password") ||
    normalized.includes("token")
  );
}

/**
 * Recursively redacts sensitive fields from metadata/audit snapshots so secrets
 * and PII never reach stdout logs or telemetry spans.
 */
export function redactTelemetryObject(
  input: unknown,
  depth: number = 0,
): unknown {
  if (depth > 5) return "[TRUNCATED]";
  if (input === null || input === undefined) return input;
  if (typeof input !== "object") return input;
  if (Array.isArray(input)) {
    return input.map((item) => redactTelemetryObject(item, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    out[k] = isSensitiveKey(k)
      ? "[REDACTED]"
      : redactTelemetryObject(v, depth + 1);
  }
  return out;
}

// ─── 2. Metrics (`#26` — Vercel Analytics & Speed Insights) ───────────────────

/**
 * Mounted in `apps/web/src/app/layout.tsx` (`<Analytics />` + `<SpeedInsights />`).
 *
 * CSP Compatibility Requirement (`apps/web/src/proxy.ts`):
 * When `@vercel/analytics` and `@vercel/speed-insights` are enabled, `proxy.ts` MUST
 * permit Vercel's telemetry script and beacon endpoints without re-introducing `'unsafe-inline'`:
 * - `script-src`: add `https://va.vercel-scripts.com`
 * - `connect-src`: add `https://vitals.vercel-insights.com`
 */
export const VERCEL_TELEMETRY_CSP = {
  scriptSrcOrigins: ["https://va.vercel-scripts.com"],
  connectSrcOrigins: ["https://vitals.vercel-insights.com"],
} as const;

// ─── 3. Traces (`#27` — OpenTelemetry via `@vercel/otel`) ────────────────────

export const OTEL_SERVICE_NAME = "panelist-web" as const;

export const OTEL_SPAN_PREFIXES = {
  serverAction: "action",
  apiRoute: "api",
  dbQuery: "db",
  auth: "auth",
} as const;

export interface TelemetryInitializationContract {
  /** Only initialize in Node.js server runtime (`process.env.NEXT_RUNTIME === "nodejs"`). */
  runtime: "nodejs";
  serviceName: typeof OTEL_SERVICE_NAME;
  /** Disable cleanly in Vitest or when `OTEL_SDK_DISABLED === "true"`. */
  skipWhenDisabled: true;
}

// ─── 4. Events (`#28` — Structured `audit_logs`) ────────────────────────────

export const AUDIT_CATEGORIES = [
  "auth",
  "rbac",
  "event",
  "registration",
  "judging",
  "ticket",
  "sponsor",
  "moderation",
  "admin",
  "domain",
] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

/** Standardized `<entity>.<action>` catalog for Sprint 1–4 domain mutations. */
export const AUDIT_EVENT_TAXONOMY = {
  eventCreated: { category: "event", entity: "event", action: "created" },
  eventStatusChanged: { category: "event", entity: "event", action: "status_changed" },
  eventDeleted: { category: "event", entity: "event", action: "deleted" },
  eventRestored: { category: "admin", entity: "event", action: "restored" },
  roleRegistered: { category: "registration", entity: "event_role", action: "registered" },
  roleWaitlisted: { category: "registration", entity: "event_role", action: "waitlisted" },
  roleInvited: { category: "rbac", entity: "event_role", action: "invited" },
  roleStatusChanged: { category: "rbac", entity: "event_role", action: "role_status_changed" },
  ticketIssued: { category: "ticket", entity: "ticket", action: "issued" },
  ticketCheckedIn: { category: "ticket", entity: "ticket", action: "checked_in" },
  scoreSubmitted: { category: "judging", entity: "score", action: "scored" },
  resultsFinalized: { category: "judging", entity: "result", action: "finalized" },
  sponsorConfirmed: { category: "sponsor", entity: "sponsor", action: "confirmed" },
  sponsorshipStatusUpdated: { category: "sponsor", entity: "sponsorship_request", action: "status_updated" },
  winnerContactConsentUpdated: { category: "sponsor", entity: "submission", action: "winner_consent_updated" },
  winnerContactViewed: { category: "sponsor", entity: "submission", action: "winner_contact_viewed" },
  reportResolved: { category: "moderation", entity: "report", action: "resolved" },
} as const satisfies Record<
  string,
  { category: AuditCategory; entity: string; action: string }
>;

export interface StructuredAuditInput {
  actorId: string;
  eventId?: string | null;
  category: AuditCategory;
  entity: string;
  entityId: string;
  action: string;
  requestId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
}
