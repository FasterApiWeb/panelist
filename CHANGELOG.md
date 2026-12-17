# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- **Security Layer (`#6`, `#39`, `#40`, `#41`)**:
  - Central `canViewEvent()`, `resolveUserEventRoles()`, `buildJudgeAssignmentWhere()`, and DTO sanitization helpers (`apps/web/src/lib/visibility.ts`)
  - Shared sliding-window rate limiter (`apps/web/src/lib/rate-limit.ts`) with Upstash Redis REST backend and bounded in-memory fallback, emitting `X-RateLimit-*`, `Retry-After`, and `429` JSON error contracts across `/api/*` and sensitive actions
  - HTTP security headers (`HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`) in `apps/web/next.config.ts` and hashed `Content-Security-Policy` in `apps/web/src/proxy.ts`
  - `sanitizeNextUrl()` open-redirect protection on `/login` and `/signup` redirects, `safeHttpUrlSchema` URL protocol allowlisting, and `neutralizeCsvCell()` formula-injection protection (`CWE-1236`) on CSV exports
  - Explicit 18+ age attestation (`User.attested18PlusAt`) at signup and registration, and updated Terms of Service to 18+
  - `Organization.ownerId` ownership authorization and 128-bit cryptographic unique ticket QR tokens (`PNL-<32 hex>`)
- **UX, Accessibility & QR Check-In (`#1`, `#2`, `#3`, `#41`)**:
  - Loading skeleton boundaries (`loading.tsx`) for `(app)`, `/events`, and `/events/[slug]`, plus `error.tsx` and `not-found.tsx` boundaries
  - Mobile navigation `Sheet` drawer in `Header`, homepage `RoleProvider` showcase, and scrollable mobile tabs on `/events/[slug]/manage`
  - Descriptive `aria-label` attributes on icon-only buttons and controls across UI primitives and event components
  - Attendee ticket QR code display and `BarcodeDetector` camera QR scanner in `CheckinManager`
- **Developer Experience & CI (`#4`, `#5`, `#38`, `#43`)**:
  - Husky + `lint-staged` pre-commit hooks (`.husky/pre-commit`)
  - `docker-compose.yml` and `apps/web/Dockerfile` for local PostgreSQL 16 + Next.js development
  - Deterministic 10-persona / 5-event seed script (`packages/db/prisma/seed.ts`) and PostgreSQL + Playwright E2E CI job in `.github/workflows/ci.yml`
- **Sponsors & MELT Foundations (`#42`, `#25`–`#28`)**:
  - Canonical contracts in `contracts/sponsors.ts` and `contracts/melt.ts`
  - Prisma schema extensions for `sponsor_rep`, `OrganizationMember`, `Sponsor.status`/`confirmedAt`, `Event.seekingSponsors`, bidirectional `SponsorshipRequest`, and `AuditLog` MELT fields (`AuditCategory`, `requestId`, `metadata`)
  - Zero-dependency structured JSON logger with automatic secret/PII redaction (`packages/shared/src/logger.ts`)
  - Installed `@vercel/analytics`, `@vercel/speed-insights`, and `@vercel/otel`
- **Open Source & Documentation (`#38`, `#47`)**:
  - MIT License and open-source community files (`CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`)
  - Added [`docs/API_GUIDE.md`](docs/API_GUIDE.md) and [`docs/RUNBOOK.md`](docs/RUNBOOK.md)
  - Updated [`docs/architecture/data-model.md`](docs/architecture/data-model.md) to replace legacy `AuthIdentity` with Better Auth `Session`, `Account`, and `Verification`, plus sponsor and MELT schema documentation
  - E2E test suite with Playwright covering events, profiles, protected pages, info pages, event management, and API routes

### Changed
- **Dependencies (`#8`, `#9`, `#22`)**: Upgraded `vitest` to `^4.1.12` (resolving Dependabot alerts for `vitest` and `@vitest/mocker`)
- **Privacy, Registration & IDOR Fixes (`#39`, `#40`, `#41`)**:
  - Enforced `deletedAt: null` and `status !== "draft"` filters across `/events`, `/events/[slug]`, `/events/[slug]/manage`, `/api/events`, and `/u/[handle]`
  - Scoped judge assignments to the current event, stripped participant emails from team payloads, and enforced leaderboard/score visibility server-side
  - Enforced self-registration role allowlist, `invite_only` guard, bidirectional role-conflict matrix, event owner protection, and honest unknown-email invitation errors
  - Added cross-event IDOR checks across `createSubmission`, `updateSubmission`, `submitComparison`, `castVote`, `requestMentor`, and `issueCertificate`
  - Added Zod query validation returning `400` JSON on `/api/events` and `401`/`400`/`403`/`404` JSON responses on `/api/events/[eventId]/export`
- Moved the database from Supabase to Neon PostgreSQL and auth from Supabase Auth to self-hosted Better Auth; route protection moved to `apps/web/src/proxy.ts`

### Removed
- All remaining Supabase configuration, docs and agent rules; Neon is the only hosted database

## [0.1.0] - 2026-12-01

### Added
- Multi-auth (magic link, Google, GitHub OAuth)
- Event CRUD with full lifecycle state machine (draft → certificates)
- Role-based UI with admin toggle
- Track and rubric management with locking
- Participant registration with capacity and waitlist
- Team formation with captain management
- Submission system with draft/submit stages
- Judge assignment and rubric-based scoring
- Comparison (pairwise) judging
- Audience voting
- Results calculation with leaderboard
- Appeals system with configurable window
- Certificate generation by role kind
- Timer management with pause/resume/grace period
- Announcements, Q&A, and mentor request queue
- In-app notifications with preferences
- Conference CFP management (talk/workshop/panel)
- Organization and sponsorship management
- Ticket and QR check-in system
- Event series
- Public user profiles with privacy controls
- Moderation/report system
- Full audit trail with before/after snapshots
- Soft delete with admin restore
- Dark mode
- CI/CD with GitHub Actions and Vercel auto-deploy
- MkDocs documentation site
