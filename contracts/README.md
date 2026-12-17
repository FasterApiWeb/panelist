# Panelist Architecture & Delivery Contracts

Canonical TypeScript contracts, predicates, and validation specifications for Sprints 1–4 (`#40`, `#39`, `#41`, `#6`, `#42`, `#25`–`#28`). Owned by the **Principal Architect**; consumed by **DB**, **Backend**, **Frontend**, **SRE**, and **QE/QA**.

## Files

| File | Issues | Purpose |
| --- | --- | --- |
| [`visibility.ts`](./visibility.ts) | `#40` | `canViewEvent()`, `isPubliclyListableEvent()`, `PUBLIC_EVENT_DIRECTORY_WHERE`, `resolveUserEventRoles()`, `buildJudgeAssignmentWhere()`, `getLeaderboardAccess()`, `canViewEventLogistics()`, and sanitized DTO shapes (`PublicEventSummaryDTO`, `TeamPublicDTO`, `JudgeAssignmentDTO`, `ParticipantFeedbackDTO`, `LeaderboardEntryDTO`, `PublicProfileDTO`). |
| [`auth-rbac.ts`](./auth-rbac.ts) | `#39`, `#41`, `#6` | `SELF_REGISTRATION_ROLES`, `INVITABLE_ROLES`, `canSelfRegisterForEvent()`, `CONFLICTING_ROLES_MAP`, `findRoleConflict()`, `canManageRoleTarget()`, `InvitePersistenceOutcome`, `hasSatisfiedAgeAttestation()`, `sanitizeNextUrl()`, `canManageOrganization()`, `TICKET_QR_*` entropy rules, `canViewTicketQrCode()`, and `neutralizeCsvCell()`. |
| [`rate-limit.ts`](./rate-limit.ts) | `#6`, `#41` | `RATE_LIMIT_TIERS`, `RateLimitDecision`, `buildRateLimitHeaders()`, `buildRateLimitErrorBody()`, `RateLimiterBackendContract`, `validateEventsListQuery()`, `isValidUuid()`, and `ApiErrorResponse`. |
| [`sponsors.ts`](./sponsors.ts) | `#42` | `SPONSOR_STATUSES` (`draft`/`confirmed`), `SPONSOR_TIERS`, `SPONSORSHIP_REQUEST_DIRECTIONS`, `FORBIDDEN_SPONSOR_FIELDS` (no payments/hiring), `canManageOrgSponsorProfile()`, `canRepresentOrganization()`, `isOrgDiscoverableAsSponsor()`, `canRequestSponsorship()`, `parseSubmissionConsentFlags()`, `canViewWinnerContact()`, and `canSponsorRepJudgeTrack()`. |
| [`melt.ts`](./melt.ts) | `#25`–`#28` | `StructuredLogEntry` (`#25`), `SENSITIVE_REDACT_KEYS` & `redactTelemetryObject()`, `VERCEL_TELEMETRY_CSP` (`#26`), `OTEL_SERVICE_NAME` & `TelemetryInitializationContract` (`#27`), `AUDIT_CATEGORIES`, `AUDIT_EVENT_TAXONOMY`, and `StructuredAuditInput` (`#28`). |

## Why Zero-Dependency Pure TypeScript

`contracts/` intentionally has **zero external runtime dependencies** (no `zod`, `@prisma/client`, or `next/headers` imports). That keeps it:
1. Directly importable by server actions, API routes, RSC pages, `@panelist/shared`, and Vitest specs without circular dependencies or `"use client"` / server-only contamination.
2. Safe for Vercel Next.js builds (where `apps/web` is the deployable app root) when re-exported or implemented via `@panelist/shared` or `apps/web/src/lib/`.
3. Directly runnable and syntax-checked in Node (`node --experimental-strip-types`) even in clean worktrees without `node_modules`.

## How Each Role Consumes `contracts/`

### Backend (`apps/web/src/lib/`, `apps/web/src/app/api/`)
- Implement Zod v4 schemas in `apps/web/src/lib/validation.ts` matching the exact enum tuples and bounds in `contracts/`:
  - `SELF_REGISTRATION_ROLES` and `INVITABLE_ROLES` (`auth-rbac.ts`)
  - `EVENTS_LIST_QUERY_BOUNDS` and `EXPORT_TYPES` (`rate-limit.ts`)
  - `AttestationInput` (`attested18Plus: z.literal(true)`)
- Enforce `canViewEvent()`, `PUBLIC_EVENT_DIRECTORY_WHERE`, `resolveUserEventRoles()`, and `buildJudgeAssignmentWhere()` on every event read path (`events/page.tsx`, `events/[slug]/page.tsx`, `events/[slug]/manage/page.tsx`, `u/[handle]/page.tsx`, `/api/events`, `/api/events/[eventId]/export`).
- Enforce `findRoleConflict()`, `canSelfRegisterForEvent()`, `canManageRoleTarget()`, `canManageOrganization()`, `sanitizeNextUrl()`, `neutralizeCsvCell()`, and `TICKET_QR_MIN_ENTROPY_BYTES` (16 CSPRNG bytes) in server actions, `src/proxy.ts`, and API routes.
- Wrap `/api/*` routes and sensitive mutations with `RateLimiterBackendContract` and return `buildRateLimitHeaders()` + `buildRateLimitErrorBody()` on `429`.
- Note: Do NOT call `requireUser()` (which calls `redirect("/login")`) inside `/api/*` route handlers; use `getUser()` + `401` JSON `ApiErrorResponse`.

### Frontend (`apps/web/src/components/`, `apps/web/src/app/`)
- Type component props against sanitized DTOs (`TeamPublicDTO`, `LeaderboardEntryDTO`, `PublicProfileDTO`, `JudgeAssignmentDTO`) — never expect `email` on participant-facing team props or `raw`/`normalized` scores when `canViewRawScores` is false.
- Read and sanitize `?next=` on `/login` and `/signup` using `sanitizeNextUrl()` before passing `callbackURL` to `authClient.signIn.*`.
- Render the 18+ attestation checkbox in `SignupForm` / `RegisterButton` (`ATTESTATION_ERROR_MESSAGE`) and align `(info)/terms/page.tsx` to 18+.
- Surface honest error messages from `InvitePersistenceOutcome` (`USER_NOT_FOUND`, `ROLE_CONFLICT`) in `PeopleManager`.

### QE / QA (`apps/web/src/**/*.test.ts`, `apps/web/e2e/`)
- Import `contracts/` predicates directly in Vitest to verify both the contract behavior and that `apps/web/src/` implementations satisfy every edge case:
  - Visibility matrix: `canViewEvent()` across `public` / `invite_only` / `draft` / `deletedAt != null` for anon, unrelated, invited, accepted, rejected, owner, co-organizer, admin.
  - Multi-role resolution: `resolveUserEventRoles()` when a user holds multiple roles (e.g. rejected `participant` + accepted `judge`, or `organizer` + `judge`).
  - Bidirectional conflict matrix (`findRoleConflict()`), owner removal protection (`canManageRoleTarget()`), and `sanitizeNextUrl()` open-redirect corpus.
  - `neutralizeCsvCell()` formula injection corpus (`=`, `+`, `-`, `@`, `\t`, `\r`, leading whitespace).
  - `validateEventsListQuery()` and `buildRateLimitHeaders()` 429 contract tests.
