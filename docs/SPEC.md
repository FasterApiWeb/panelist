# Panelist — Consolidated Product & Engineering Specification

> **Status**: Track A / Step 1 Baseline  
> **Branch**: `staging` (post-PR #49 Neon + Better Auth migration and PR #53 Supabase removal)  
> **Scope**: Reconciles all 18 open GitHub issues (`#1`–`#6`, `#25`–`#28`, `#32`, `#38`–`#43`, `#47`) and 3 open Dependabot alerts (`#8`, `#9`, `#22`) into Sprints 1–4.

---

## 1. Product Identity & Non-Negotiable Constraints

Panelist is a **hobby, open-source** event and judging platform (`FasterApiWeb/panelist`) for hackathons, conferences, and competitions.

1. **Free & Open-Source**: Free for initial users; no subscription paywalls or commercial operator fees.
2. **18+ Only**: Users must be at least **18 years old** to register an account or participate in events (`Event.minAge` defaults to `18` in `packages/db/prisma/schema.prisma`).
3. **No In-App Payments**: Panelist does **not** process payments, collect ticket revenue, or act as a financial intermediary for sponsorships. All monetary sponsorship arrangements happen off-platform.
4. **No Hiring Marketplace**: Sponsor interactions are limited to event-scoped listing, sponsorship discovery/requests, and **consent-only** contact with event winners.
5. **Single Account, Multi-Role**: One user account can hold multiple roles across different events—and multiple non-conflicting roles within the same event (`organizer`, `co_organizer`, `judge`, `mentor`, `participant`, `speaker`, `volunteer`, and Sprint 3 `sponsor_rep`).

---

## 2. Current Platform Architecture (Post-PR #49 & PR #53)

| Layer | Technology | Current Repo Reality |
| --- | --- | --- |
| **Framework** | Next.js 16 (App Router, `cacheComponents: true` / PPR) | `connection()` for dynamic boundaries, `<Suspense>` around `cookies()` / `params` / Prisma; no `export const dynamic` or `revalidate`. |
| **UI** | shadcn/ui v4 (Base UI) + Tailwind CSS v4 | `nativeButton` for native `<button>`, `label` prop on `SelectItem`. |
| **Auth** | Self-hosted Better Auth (`apps/web/src/lib/better-auth/`) | Magic link (Resend; server-log fallback locally) + Google & GitHub OAuth; backed by `users`, `sessions`, `accounts`, `verifications`. Route gate in `apps/web/src/proxy.ts` + server session checks in `apps/web/src/lib/auth.ts` (`getUser`, `requireUser`, `ensureDbUser`). |
| **Database** | Neon PostgreSQL + Prisma (`packages/db/prisma/schema.prisma`) | App uses pooled `DATABASE_URL`; Prisma CLI uses direct `DATABASE_URL_UNPOOLED`. |
| **Hosting & CI** | Vercel + GitHub Actions | `staging` and PR previews use the Neon `staging` branch; `master` is production. CI runs lint, typecheck, Vitest unit tests, and Next.js build. |

---

## 3. Epic & Feature Specifications

### Epic A — Authentication, Session Security, 18+ Compliance & Safe Routing (`#39`, `#41`)
- **Deep-Link Preservation**: Unauthenticated requests intercepted by `apps/web/src/proxy.ts` or `requireUser()` in `apps/web/src/lib/auth.ts` must preserve the requested path + query in `?next=...` and pass it through login/signup (`LoginForm`, `SignupForm`) and Better Auth `callbackURL`.
- **Open-Redirect Protection**: A shared `sanitizeNextUrl()` helper must validate every `next` / `callbackURL` server- and client-side, permitting only relative same-origin paths starting with `/` (rejecting `//`, `http(s)://`, `javascript:`, `data:`, backslashes `/\`, and encoded traversal/protocol bypasses), defaulting to `/dashboard`.
- **Auth Error Surfacing**: `LoginForm` and `SignupForm` must read `?error=...` query parameters (e.g., `?error=auth`, OAuth failure, expired magic link) and render accessible inline error alerts.
- **18+ Age Attestation & Terms Alignment**:
  - `apps/web/src/app/(info)/terms/page.tsx` currently states *"You must be at least 13 years old to use Panelist"*—this must be updated to **18 years old** to match `SignupForm`, `Event.minAge` (`18`), and `.agents/skills/README.md`.
  - Account signup and event registration must require explicit `attested18Plus: true` validation (Zod-enforced server-side) and enforce `Event.minAge` when `User.dob` is present.

### Epic B — Event Privacy, Visibility & Multi-Role Authorization (`#40`)
- **Central `canViewEvent(event, viewer)` Predicate**:
  - `deletedAt !== null`: hidden from all non-admins; visible only on `/admin` to `isAdmin` users.
  - `status === "draft"` or `visibility === "invite_only"`: visible **only** to `Event.ownerId`, users with an `EventRole` on that event (`invited` or `accepted`—not `rejected`), or platform `isAdmin` with admin mode enabled.
  - Must be enforced uniformly across `/events`, `/events/[slug]`, `/events/[slug]/manage`, `/api/events`, and `/u/[handle]` (public profile event history must exclude `draft`, `invite_only`, and soft-deleted events).
- **Multi-Role Resolution**:
  - Replace `const userRole = userRoles[0] ?? null` in `apps/web/src/app/(app)/events/[slug]/page.tsx` with role-set helpers (`hasRole`, `isOrganizer`, `isJudge`, `isParticipant`, `isMentor`, `isSpeaker`) filtering for `status === "accepted"` (and separately tracking `invited` / `applied` / `waitlisted` states).
- **Judge Assignment Event Scoping**:
  - Scope judge assignment queries in `events/[slug]/page.tsx` to `{ judgeId: user.id, submission: { eventId: event.id } }` so assignments from other events never leak.
- **PII & Score DTO Stripping**:
  - Strip `user.email` from public/participant team payloads (`TeamSection` on `events/[slug]/page.tsx` must not receive teammate emails unless viewer is an accepted organizer/co-organizer or explicit consent applies).
  - Never expose `Feedback.privateNote` to participants or the public.
  - Respect `Event.leaderboardVisibility` (`hidden`, `after_judging`, `public`) and `showScores` so raw/normalized scores are hidden from non-organizers/non-judges when configured.

### Epic C — Registration, Invitations & Role-Conflict Enforcement (`#39`)
- **Role Allowlist**: `registerForEvent` (`apps/web/src/lib/actions/registration.ts`) must validate `role` via Zod against self-registrable roles only (`participant`, `judge`, `mentor`, `speaker`, `volunteer`)—never `organizer` or `co_organizer`.
- **Invite-Only Enforcement**: Self-registration on `visibility === "invite_only"` events must be rejected unless the user already holds an `invited` `EventRole` (which must go through `acceptInvitation`).
- **Bidirectional Conflict Matrix**: Enforce role conflicts across **both** `registerForEvent`, `inviteToEvent`, and `acceptInvitation`/`updateRoleStatus` (see `docs/EDGE_CASES.md` §2).
- **Owner Protection**: `updateRoleStatus` and role-removal actions must forbid a `co_organizer` (or anyone else) from rejecting, demoting, or removing `Event.ownerId` or primary `organizer` roles.
- **Honest Invitation Handling**: `inviteToEvent` must not silently return `{ success: true }` when `targetUser` does not exist. Either return a clear validation error (`"No Panelist account found for that email"`) or persist a pending `EventInvitation` record with token + expiry (MVP Sprint 1: return an explicit non-silent error or persist `PendingInvite` per Architect contract; never fake success).

### Epic D — Cross-Event Integrity, Organizations, Tickets & API Hardening (`#41` Security, `#6`)
- **Organization Ownership (`apps/web/src/lib/actions/organizations.ts`)**:
  - Add `ownerId` / membership authorization (via `Organization.ownerId` or `OrganizationMember` + `isAdmin` override) so arbitrary signed-in users cannot rename (`updateOrganization`) or delete (`deleteOrganization`) organizations they do not own.
- **Cross-Event IDOR Guards**:
  - `createSubmission` (`submissions.ts`): verify every `trackId` belongs to `eventId`.
  - `submitComparison` (`comparisons.ts`): verify `winnerId` and `loserId` belong to `track.eventId` and are enrolled in `data.trackId`.
  - `castVote` (`audience-vote.ts`): verify `submissionId` belongs to `eventId` and has an eligible stage.
  - `requestMentor` (`mentors.ts`): verify `team.eventId === eventId`.
  - `issueCertificate` (`certificates.ts`): verify optional `trackId` belongs to `eventId` and `userId` holds a valid role in `eventId`.
- **Ticket QR Security (`tickets.ts`)**:
  - Upgrade QR tokens from 32-bit `randomUUID().slice(0, 8)` to **>= 128 bits of cryptographic entropy** (e.g., `PNL-${randomBytes(16).toString("hex")}` or full signed/UUIDv4 token).
  - Restrict ticket QR viewing exclusively to the ticket's owning user (`eventRole.userId === dbUser.id`) and authorized organizers/co-organizers of that event.
  - Apply rate limiting to `checkIn` to prevent brute-force scanning.
- **API Input Validation & CSV Formula Neutralization**:
  - Validate query params (`type`, `status`, `limit`, `offset`, `handle`) with Zod in `apps/web/src/app/api/events/route.ts` and `handle-check/route.ts`, returning HTTP `400` on invalid input instead of Prisma `NaN`/enum `500` errors.
  - Neutralize spreadsheet formula triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) in `csvEscape` (`apps/web/src/app/api/events/[eventId]/export/route.ts`) and align authorization with `requireOrganizer` (allowing `co_organizer` as well as `organizer`/`owner`/`isAdmin`).
- **API Rate Limiting (`#6`)**:
  - Protect `/api/*` routes (`events`, `handle-check`, `events/[eventId]/export`, `auth/*` secondary limits) and sensitive actions (`checkIn`, `submitSponsorshipRequest`) with a sliding-window rate limiter returning `429 Too Many Requests`, `Retry-After`, and `X-RateLimit-*` headers.

### Epic E — Auth UX, Frontend Polish & Accessibility (`#41` UX, `#1`, `#2`, `#3`)
- **Login/Signup UX (`#41`)**: Surface `?error=auth` errors, preserve `?next` across OAuth/magic-link flows, add mobile navigation drawer/menu in `Header` (`apps/web/src/components/layout/header.tsx`), wrap homepage `HomeHeader` in `<RoleProvider>` (or remove dead toggle when unprovided) so `RoleToggle` is never a no-op on `/`, and add `loading.tsx`, `error.tsx`, and `not-found.tsx` App Router boundaries.
- **Ticket QR Display & Scanner (`#41`)**: Render scannable QR codes on the attendee's event view and support camera/QR scanning in `CheckinManager`.
- **Loading Skeletons (`#1`)**: Add skeleton cards/layouts on `/events` and `/events/[slug]`.
- **Accessibility (`#2`)**: Add descriptive `aria-label` attributes to every icon-only button across `Header`, `EventCard`, `CheckinManager`, `TimerManager`, `PeopleManager`, etc.
- **Mobile Event Manage Tabs (`#3`)**: Make `<TabsList>` on `/events/[slug]/manage` horizontally scrollable or responsive so all 11–12 tabs remain usable on 375px viewports.

### Epic F — Seeded E2E & Per-Event Sponsor Flow (`#43`, `#42`)
- **Seeded Authenticated Playwright in CI (`#43`)**:
  - Extend `packages/db/prisma/seed.ts` (and/or dedicated test seed) with deterministic users for every role (`admin`, `organizer`, `co_organizer`, `judge` assigned across 2 events, `multi_role`, `participant`, `mentor`, `speaker`, `sponsor_rep`) and events in `public`, `invite_only`, `draft`, and soft-deleted states.
  - Generate Better Auth `sessions` and Playwright `storageState` in `global-setup.ts`, replacing tautological `status < 500` assertions with real security, privacy, lifecycle, and UI checks in CI.
- **Sponsors & Consent-Only Winner Contact (`#42`)**:
  - Organizers can attach/list `Sponsor` organizations on an event (with tier and optional track association) and review `SponsorshipRequest` submissions.
  - Event/org discovery allows prospective sponsors (`sponsor_rep` / organizations) to discover events seeking sponsors and submit requests (`submitSponsorshipRequest` requiring authenticated user + rate limit).
  - **Consent-Only Winner Contact**: Winning teams/participants explicitly opt in via `Submission.consentFlags` (e.g., `sponsorContactConsent: boolean`) before a verified event sponsor can view their chosen contact channel. **Zero in-app payments or hiring marketplace features.**

### Epic G — CI/CD, Observability (MELT) & Developer Experience (`#38`, `#25`–`#28`, `#4`, `#5`, `#47`, `#32`)
- **CI & Docs Hygiene (`#38`)**: Verify green `lint`, `typecheck`, `test`, and `build` (with safe dummy env vars in `.github/workflows/ci.yml`), resolve CodeQL issues, verify `apps/web/.env.example` (already present) and `packages/db/.env.example`, and fix any broken `mkdocs.yml` / `README.md` links.
- **MELT Observability (`#25`–`#28`)**:
  - `#25` (**Logs**): Structured JSON logger (`requestId`, `actorId`, `eventId`, `action`, `durationMs`, redacted PII) across server actions and API routes.
  - `#26` (**Metrics**): `@vercel/analytics` and `@vercel/speed-insights` integrated in `apps/web/src/app/layout.tsx`.
  - `#27` (**Traces**): OpenTelemetry instrumentation via `@vercel/otel` in `apps/web/src/instrumentation.ts`.
  - `#28` (**Events**): Standardize `AuditLog` (`audit_logs`) event taxonomy, `entity`, `action`, correlation IDs, and sanitized `before`/`after` payloads (no secrets/PII leakage).
- **DX (`#4`, `#5`)**: Husky + `lint-staged` pre-commit hooks (`#4`) and `docker-compose.yml` for local PostgreSQL + Next.js dev (`#5`).

---

## 4. Issue Disposition Table (All 18 Open Issues + Dependabot)

| Issue | Title / Scope | Sprint | Priority | Disposition | Verified Codebase Reality & Closure Criteria |
| --- | --- | --- | --- | --- | --- |
| **Dependabot #8, #9, #22** | Upgrade `vitest` / `@vitest/mocker` to `>=4.1.12` | Sprint 1 / Track B | P0 | **Active** | `apps/web/package.json` uses `"vitest": "^3.2.7"`. Upgrade to `^4.1.12`, keep `vitest.config.mts`, verify all 136+ tests pass. |
| **#40** | Privacy & visibility leaks (draft/invite-only, judge cross-event, multi-role, email/score leaks) | Sprint 1 / Track B | P0 | **Active** | Confirmed in `events/[slug]/page.tsx` (no visibility/draft check, `userRoles[0]` bug, unscoped `assignment.findMany`, `email` passed to `TeamSection`), `events/page.tsx`, `api/events/route.ts` (exposes drafts), `u/[handle]/page.tsx`. |
| **#39** | Registration & RBAC integrity (role allowlist, invite-only, 18+ & Terms, conflicts, owner protection, honest invites) | Sprint 1 / Track B | P0 | **Active** | Confirmed in `registration.ts` (unvalidated role param, no `invite_only` check, no 18+ check, partial conflict check, `co_organizer` can modify owner, silent no-op on unknown email) and `terms/page.tsx` (line 37 says `13` instead of `18`). |
| **#41 (Security)** | Open redirect, org ownership, cross-event IDOR, QR 32-bit/authz, API param 500s, CSV escaping | Sprint 1 / Track B | P0 | **Active** | Confirmed in `organizations.ts` (no ownership check), `tickets.ts` (`randomUUID().slice(0,8)`), `api/events/route.ts` (`parseInt` `NaN`/unvalidated enums), `export/route.ts` (no formula neutralization), `submissions.ts`/`comparisons.ts`/`audience-vote.ts`/`mentors.ts` (missing `eventId` cross-checks). |
| **#6** | API rate limiting | Sprint 1 / Track B | P0 | **Active** | Zero rate limiting exists in `apps/web/src/app/api/*` or `proxy.ts`. Implement rate limiter + `429`/`Retry-After`/`X-RateLimit-*`. |
| **#38** | CI red / lint / typecheck / dummy-env / `.env.example` / mkdocs / README links | Sprint 1 | P0 | **Active (Partial)** | `apps/web/.env.example` and `packages/db/.env.example` now exist. CI workflow (`ci.yml`) still lacks dummy env vars for build and must be verified green across `lint`, `typecheck`, `test`, `build`, `mkdocs`, and README links. |
| **#47** | Supabase -> Neon + Better Auth migration | Sprint 1 | P1 | **Superseded — Close** | **Completed by PR #49** (`7a67c34`) and **PR #53** (`afd1a2b`). Prisma uses Neon (`DATABASE_URL`/`DATABASE_URL_UNPOOLED`), auth uses Better Auth (`apps/web/src/lib/better-auth/`), and repo grep confirms zero active Supabase code/deps. |
| **#32** | Supabase staging auth configuration | Sprint 1 | P1 | **Superseded — Close** | **Obsoleted by PR #49 & PR #53**. Supabase Auth is completely removed (`chore: remove remaining Supabase references`). Better Auth staging URLs resolve dynamically via `VERCEL_BRANCH_URL` in `better-auth/server.ts`. |
| **#41 (UX)** | Auth error surfacing, `next` deep-link, QR scanner/display, mobile nav, homepage toggle, loading/error/not-found | Sprint 2 | P1 | **Active** | Confirmed in `proxy.ts` (drops `next`), `login-form.tsx`/`signup-form.tsx`, `header.tsx` (nav hidden below `md` with no mobile menu), `app/page.tsx` (missing `RoleProvider`), zero `loading.tsx`/`error.tsx`/`not-found.tsx`. |
| **#1** | Loading skeletons for event list and event detail pages | Sprint 2 | P2 | **Active** | `events/page.tsx` and `events/[slug]/page.tsx` use plain text `"Loading..."` `<Suspense>` fallbacks. |
| **#2** | `aria-label` attributes on icon-only buttons | Sprint 2 | P2 | **Active** | Confirmed in `header.tsx` (avatar trigger, notifications link uses `title` without `aria-label`, etc.) and event components. |
| **#3** | Mobile responsiveness on event manage tabs | Sprint 2 | P2 | **Active** | `events/[slug]/manage/page.tsx` renders 11–12 `<TabsTrigger>` items inside `<TabsList>` without horizontal scroll/wrapping. |
| **#43** | Seeded authenticated Playwright E2E in CI (Neon / Better Auth) | Sprint 3 | P1 | **Active** | 9 existing specs in `apps/web/e2e/` are unauthenticated with `< 500` checks and are not run in `.github/workflows/ci.yml`. |
| **#42** | Per-event sponsor listing, discovery/request flow & consent-only winner contact | Sprint 3 | P1 | **Active** | `sponsors.ts` only has `SponsorshipRequest` CRUD; no action to manage `Sponsor` records, no discovery/request authz, no consent-only winner contact flow. |
| **#25** | Structured logging (`MELT — Logs`) | Sprint 4 | P2 | **Active** | No structured logger exists; actions/routes have no uniform JSON logging. |
| **#26** | Vercel Analytics & Speed Insights (`MELT — Metrics`) | Sprint 4 | P2 | **Active** | Neither package is installed in `apps/web/package.json` or mounted in `layout.tsx`. |
| **#27** | OpenTelemetry tracing with `@vercel/otel` (`MELT — Traces`) | Sprint 4 | P2 | **Active** | No `instrumentation.ts` or `@vercel/otel` exists. |
| **#28** | Enhance `audit_logs` as structured business events (`MELT — Events`) | Sprint 4 | P2 | **Active** | `logAudit` in `shared.ts` writes minimal rows without correlation IDs, standardized event taxonomy, or PII-redacted diffs. |
| **#4** | Husky + lint-staged pre-commit hooks | Sprint 4 | P3 | **Active** | No `.husky/` or `lint-staged` config in root `package.json`. |
| **#5** | Docker Compose for local Postgres + web dev | Sprint 4 | P3 | **Active** | No `docker-compose.yml` or `Dockerfile` in repository root. |
