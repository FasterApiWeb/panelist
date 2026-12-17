# Panelist Architecture & Sprint 1 Design

> **Status:** Active baseline on branch `staging` (post-PR #49 & #53)
> **Scope:** Current architecture, strict repository directory ownership map (Sprints 1–4), Sprint 1 security/privacy design (`#40`, `#39`, `#41`, `#6`), and audit of `#47` / `#32` leftovers.
> **Contracts:** Canonical TypeScript contracts live in [`contracts/`](../contracts/README.md).

---

## 1. Current System Architecture (Post-PR #49 & #53)

Panelist is an npm-workspaces monorepo (`apps/web`, `packages/db`, `packages/shared`) built for hackathon, conference, and competition management with judging as the core wedge.

### 1.1 Tech Stack & Runtime Topology

| Layer | Technology | Location / Notes |
| --- | --- | --- |
| Web Framework | Next.js `^16.5.1` (App Router, `cacheComponents: true`) | [`apps/web/next.config.ts`](../apps/web/next.config.ts) |
| UI | React `19.3.1`, Tailwind CSS `4.3.5`, shadcn/ui v4 (`@base-ui/react`) | [`apps/web/src/components/ui/`](../apps/web/src/components/ui/) |
| Authentication | Self-hosted Better Auth (`~1.7.16`) + `prismaAdapter` + `magicLink` + Google/GitHub OAuth | [`apps/web/src/lib/better-auth/`](../apps/web/src/lib/better-auth/) |
| Email Delivery | Resend REST API (dev console fallback when `RESEND_API_KEY` is unset) | [`apps/web/src/lib/better-auth/email.ts`](../apps/web/src/lib/better-auth/email.ts) |
| Database & ORM | Neon PostgreSQL + Prisma `^6.19.3` / `^6.9.0` + `@prisma/adapter-pg` | [`packages/db/prisma/schema.prisma`](../packages/db/prisma/schema.prisma) |
| Validation | Zod `^4.6.7` | [`apps/web/src/lib/validation.ts`](../apps/web/src/lib/validation.ts) |
| Unit & E2E Tests | Vitest (currently `^3.2.7`, upgrading to `^4.1.12`) + Playwright `^1.66.0` | [`apps/web/vitest.config.mts`](../apps/web/vitest.config.mts), [`apps/web/e2e/`](../apps/web/e2e/) |
| Hosting & DB Branches | Vercel (`master` → prod, `staging` → staging, PR previews) + Neon branches | `main`, `preview/staging`, `preview/<branch>` |

```mermaid
flowchart LR
    Browser -->|HTTPS| Proxy["apps/web/src/proxy.ts (cookie check)"]
    Proxy --> Pages["RSC Pages & API Routes (App Router + PPR)"]
    Proxy --> AuthAPI["/api/auth/[...path] (Better Auth handler)"]
    Pages --> Actions["Server Actions (apps/web/src/lib/actions/*)"]
    Pages --> PrismaProxy["@panelist/db lazy Proxy (pg Pool + PrismaPg)"]
    AuthAPI --> PrismaProxy
    Actions --> PrismaProxy
    PrismaProxy -->|DATABASE_URL pooled| Neon["Neon PostgreSQL"]
    AuthAPI -->|Magic Link| Resend["Resend API"]
    AuthAPI -->|OAuth + GitHub link| OAuth["Google / GitHub"]
```

### 1.2 Authentication & Session Flow (Better Auth)

1. **Auth Handler (`apps/web/src/app/api/auth/[...path]/route.ts`):** Delegates `GET` and `POST` to lazy-initialized `getAuth().handler(request)` from `apps/web/src/lib/better-auth/server.ts`. Lazy initialization (`getAuth()`) avoids failing `next build` when auth environment variables are absent.
2. **Database Tables:** Better Auth writes directly to the app's `users` table (`user.fields.image = "avatarUrl"`) and uses `sessions`, `accounts`, and `verifications` (`packages/db/prisma/schema.prisma:55-105`), with UUID primary keys (`advanced.database.generateId: "uuid"`).
3. **OAuth & Linking:** Google and GitHub are enabled conditionally when their client credentials are set. `accountLinking` trusts `["google", "github"]` with `encryptOAuthTokens: true`. On `account.create`, `linkGithubProfile()` (`apps/web/src/lib/better-auth/github-profile.ts`) populates `Profile.links.github` from GitHub's public API.
4. **Optimistic Route Gate (`apps/web/src/proxy.ts`):** Next.js 16 replacement for `middleware.ts`. Uses `getSessionCookie(request)` from `better-auth/cookies` — checks cookie presence only (no DB or secret lookup). Every protected page and server action MUST still verify the session server-side via `getUser()` / `requireUser()` (`apps/web/src/lib/auth.ts`).
5. **Client Auth (`apps/web/src/lib/better-auth/client.ts`):** Exports `authClient` (`createAuthClient` + `magicLinkClient`) and `authErrorFrom()`.

### 1.3 Dual Role & Admin Model

- **UI Active Role (`panelist_role` cookie):** Controls navigation/UI affordances via `RoleProvider` (`components/layout/role-provider.tsx`), `RoleGate` (`components/layout/role-gate.tsx`), `getActiveRole()` (`lib/role-server.ts`), and `ROLES` (`lib/role.ts`). **Never** used as an authorization check on server actions or data queries.
- **Event Authorization (`EventRole` + `Event.ownerId`):** Stored in `event_roles` (`organizer`, `co_organizer`, `judge`, `mentor`, `participant`, `speaker`, `volunteer`) with status (`applied`, `invited`, `accepted`, `rejected`, `waitlisted`). One user may hold multiple `EventRole` rows per event (`@@unique([eventId, userId, role])`).
- **Platform Admin (`User.isAdmin`):** DB boolean; UI gates admin navigation behind `adminEnabled` client toggle (`isAdmin && adminEnabled`), while server-side admin actions (`/admin`, `restoreEvent`, `resolveReport`) verify `dbUser.isAdmin` directly from Neon.

### 1.4 Next.js 16 `cacheComponents: true` (PPR) Invariants

- **Forbidden:** `export const dynamic = ...` and `export const revalidate = ...` (incompatible with `cacheComponents: true` in `apps/web/next.config.ts`).
- **Required:**
  - Call `await connection()` from `next/server` before request-time logic (`headers()`, `cookies()`, `Date.now()`) in dynamic shells (e.g., `app/(app)/layout.tsx`, `app/(app)/events/page.tsx`).
  - Wrap any component accessing `cookies()`, `params`, `searchParams`, or Prisma inside `<Suspense>`.
  - Keep `role.ts` (client-safe) strictly separated from `role-server.ts` (`next/headers`).

### 1.5 Server Action & Database Conventions

- Server actions in `apps/web/src/lib/actions/` MUST follow: `authenticate (requireUser + ensureDbUser)` → `Zod validate` → `authorize` → `mutate` → `logAudit` → `revalidatePath` → return `ActionResult<T>`.
- `apps/web/src/lib/actions/shared.ts` and `apps/web/src/lib/notifications-internal.ts` deliberately omit `"use server"` so internal helpers (`requireOrganizer`, `assertOrganizer`, `logAudit`, notification creation) are never exposed as client-callable endpoints.
- Prisma client (`packages/db/src/index.ts`) uses a lazy `Proxy` over `pg.Pool` + `@prisma/adapter-pg` so module import during `next build` does not eagerly open DB connections.

---

## 2. Strict Directory Ownership Map (Sprints 1–4)

To prevent merge conflicts and parallel-edit collisions across the swarm, each role owns exclusive file/directory paths:

| Role | Exclusive Owned Paths | Explicit Boundaries (Do NOT Edit) |
| --- | --- | --- |
| **Chief of Staff** | `agile/` (`BACKLOG.md`, `SPRINT_BOARD.md`, `DECISIONS.md`, `CHANGELOG.md`) | Do not edit `apps/`, `packages/`, `contracts/`, `security/`, `docs/` |
| **Product & Systems Analyst** | `docs/SPEC.md`, `docs/USER_STORIES.md`, `docs/EDGE_CASES.md` | Do not edit `apps/`, `packages/`, `contracts/`, `security/`, `agile/` |
| **Principal Architect** | `docs/ARCHITECTURE.md`, `contracts/` (`visibility.ts`, `auth-rbac.ts`, `rate-limit.ts`, `README.md`) | Do not edit `apps/`, `packages/`, `security/`, `agile/`, `docs/SPEC.md` |
| **Security Officer** | `security/` (`THREAT_MODEL.md`, `SECURITY_CONTROLS.md`, `AUDIT_LOG.md`) | Do not edit `apps/`, `packages/`, `package.json`, `contracts/`, `agile/` |
| **DB Engineer** | `packages/db/prisma/schema.prisma`, `packages/db/prisma/migrations/`, `packages/db/src/index.ts` (`packages/db/prisma/seed.ts` shared schema fixes only, coordinated with QE) | Do not edit `apps/web/src/`, `contracts/`, `security/` |
| **Backend Engineer** | `apps/web/src/lib/**` (excluding `*.test.ts`, `__mocks__/`), `apps/web/src/app/api/**`, `apps/web/src/proxy.ts`, `packages/shared/src/**` | Do not edit `apps/web/src/components/**`, `apps/web/src/app/(app)/**/page.tsx` UI markup, `package.json`, `contracts/` |
| **Frontend Engineer** | `apps/web/src/app/(app)/**`, `apps/web/src/app/(auth)/**`, `apps/web/src/app/(info)/**`, `apps/web/src/app/page.tsx`, `apps/web/src/app/layout.tsx`, `apps/web/src/components/**` (non-`ui/` primitives) | Do not edit `apps/web/src/lib/actions/**`, `apps/web/src/app/api/**`, `apps/web/src/proxy.ts`, `packages/db/` |
| **UI/UX Engineer** | `apps/web/src/components/ui/**`, `apps/web/src/app/globals.css`, design-token/a11y/responsive specs | Coordinate with Frontend on `components/events/**` and `components/layout/**` via PR handoff |
| **SRE / Observability** | `apps/web/src/lib/rate-limit.ts` (or `lib/observability/**`, `instrumentation.ts` in Sprint 4), telemetry/analytics wiring | Coordinate with Backend on `/api/**` wrapper and DevOps on env vars |
| **DevOps & Platform** | `package.json`, `apps/web/package.json`, `packages/*/package.json`, `package-lock.json`, `.github/**`, `apps/web/.env.example`, `packages/db/.env.example`, `apps/web/next.config.ts` (headers/build config), `mkdocs.yml`, `Dockerfile*`, `docker-compose*` | Do not edit `apps/web/src/` (except coordinating `next.config.ts` headers with Security), `contracts/`, `security/`, `agile/` |
| **QE / QA Team** | `apps/web/src/**/*.test.ts`, `apps/web/src/lib/actions/__mocks__/`, `apps/web/e2e/**`, `apps/web/playwright.config.ts`, `apps/web/vitest.config.mts`, `tests/**` | Do not edit production source under `apps/web/src/lib/`, `apps/web/src/app/`, `apps/web/src/components/` |
| **Tech Writer** | `README.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, `SECURITY.md`, `docs/getting-started/**`, `docs/architecture/**`, `docs/guides/**`, `docs/contributing/**`, `docs/index.md`, `docs/missing-flows.md` | Do not edit `docs/ARCHITECTURE.md` (Architect), `docs/SPEC.md`/`USER_STORIES.md`/`EDGE_CASES.md` (Analyst), or `apps/` |

> **RSC Page Split Rule (`Backend` vs `Frontend`):** In `apps/web/src/app/(app)/events/[slug]/page.tsx`, `events/[slug]/manage/page.tsx`, `events/page.tsx`, and `u/[handle]/page.tsx`, data fetching + visibility/DTO sanitization helpers should live in `apps/web/src/lib/queries/` (owned by **Backend**), while page layout/JSX rendering lives in `page.tsx` (owned by **Frontend**). Until extracted, Backend and Frontend work sequentially on those `page.tsx` files (`Backend` lands Sprint 1 visibility/DTO gating first, then `Frontend` lands Sprint 2 UI/loading/error work).

---

## 3. Sprint 1 Architectural Design

### 3.1 Issue #40 — Privacy, Event/Judge Visibility & Payload Sanitization

**Current Defects Verified in Codebase:**
1. `apps/web/src/app/(app)/events/[slug]/page.tsx:39-53`: Queries `prisma.event.findFirst({ where: { slug, deletedAt: null } })` with **no visibility check** — unauthenticated users with a slug can read `draft` and `invite_only` events, tracks, and pinned announcements.
2. `apps/web/src/app/(app)/events/[slug]/page.tsx:63-65`: Uses `const userRole = userRoles[0] ?? null` (ignoring multi-role holders) and omits `status === "accepted"` on `isOrganizer`.
3. `apps/web/src/app/(app)/events/[slug]/page.tsx:165`: Queries `prisma.assignment.findMany({ where: { judgeId: user.id } })` **without `submission: { eventId: event.id }`**, leaking assignments, team names, repo/demo URLs, and scores from other events.
4. `apps/web/src/app/(app)/events/[slug]/page.tsx:87-100,132-146`: Selects `user.email` in participant-facing `teams` and `userTeam` queries and passes it to `<TeamSection>`.
5. `apps/web/src/app/(app)/events/[slug]/page.tsx:230-244,564-576`: Ignores `event.leaderboardVisibility` (`schema.prisma:190` defaults to `"hidden"`) and passes raw `raw`/`normalized`/`overrideReason` props into `<Leaderboard>` (client component), leaking scores in the RSC flight payload even when `showScores={false}`.
6. `apps/web/src/app/api/events/route.ts:11-15`: Filters `{ visibility: "public" }` only — **omits `deletedAt: null` and `status: { not: "draft" }`**, leaking draft and soft-deleted events via API.
7. `apps/web/src/app/(app)/events/page.tsx:150,158-170`: Public browse query omits `status: { not: "draft" }`; `myEvents` only matches `role: "organizer"` (missing `co_organizer`, `ownerId`, and invited/accepted non-organizer roles on `invite_only` events).
8. `apps/web/src/app/(app)/events/[slug]/manage/page.tsx:35-36,91-98`: Missing `deletedAt: null` filter on `prisma.event.findUnique({ where: { slug } })`.
9. `apps/web/src/app/(app)/u/[handle]/page.tsx:25-36`: Public profile exposes `eventRoles` and `certificates` from `draft`, `invite_only`, and soft-deleted events.

**Target Design (Contract: [`contracts/visibility.ts`](../contracts/visibility.ts)):**
- **Single Visibility Gate (`canViewEvent`):** Every single-event page/query computes `roles = await prisma.eventRole.findMany({ where: { eventId: event.id, userId } })` and gates with `canViewEvent(event, actor, roles)`. Returns `notFound()` (or `404` in API) when false so `draft`, `invite_only`, and deleted event existence cannot be enumerated.
- **Public Directory Filter (`PUBLIC_EVENT_DIRECTORY_WHERE`):** Both `GET /api/events` and `events/page.tsx` MUST filter `{ deletedAt: null, visibility: "public", status: { not: "draft" } }`. `myEvents` on `events/page.tsx` includes events where `deletedAt: null` and `(ownerId === dbUser.id || eventRoles.some({ userId: dbUser.id, status: { in: ["accepted", "invited"] } }))`.
- **Multi-Role Resolution (`resolveUserEventRoles`):** Replaces `userRoles[0]`. Resolves all accepted/invited/applied/waitlisted/rejected flags independently.
- **Judge Assignment Scoping (`buildJudgeAssignmentWhere`):** Always filter `Assignment` by `{ judgeId: user.id, submission: { eventId: event.id } }` and `Comparison` by `{ judgeId: user.id, trackId, track: { eventId: event.id } }`.
- **Server-Side DTO Sanitization:**
  - Strip `email` from `TeamPublicDTO` (`events/[slug]/page.tsx`).
  - Gate `zoomLink`, `parkingInfo`, and `hideAddress` via `canViewEventLogistics()`.
  - Gate leaderboard visibility via `getLeaderboardAccess()` and strip `raw`, `normalized`, and `overrideReason` on the server via `sanitizeLeaderboardEntry()` before passing props to `<Leaderboard>`.
  - Filter `u/[handle]/page.tsx` `eventRoles` and `certificates` with `event: { deletedAt: null, visibility: "public", status: { not: "draft" } }`.

---

### 3.2 Issue #39 — Registration Integrity, RBAC & 18+ Attestation

**Current Defects Verified in Codebase:**
1. `apps/web/src/lib/actions/registration.ts:11-14,72-76`: `registerForEvent(eventId, role)` has TypeScript typing only — no runtime Zod validation. A direct HTTP server-action invocation can pass `"organizer"` or `"co_organizer"`.
2. `apps/web/src/lib/actions/registration.ts:18-26`: Does not check `event.visibility === "invite_only"` — anyone with an `eventId` can self-register as an `accepted` participant on an `invite_only` event.
3. `apps/web/src/lib/actions/registration.ts:32-44`: Conflict check is one-directional (blocks `participant` if `organizer`/`co_organizer`/`judge`/`mentor`, but allows an `accepted` participant to apply as `judge` or `mentor`).
4. `apps/web/src/lib/actions/registration.ts:92-137`: `updateRoleStatus` has no Zod validation, does not check `deletedAt: null`, allows a `co_organizer` to modify an `organizer`/`owner` role, and does not block rejecting/removing `event.ownerId`.
5. `apps/web/src/lib/actions/registration.ts:256-312`: `inviteToEvent` lacks Zod validation (`role` could be injected as `"organizer"`), lacks `deletedAt: null`, and silently returns `{ success: true }` + logs `"invited"` when `!targetUser`.
6. **18+ Attestation & Terms mismatch:** `apps/web/src/app/(info)/terms/page.tsx:37` states "at least 13 years old", while `SignupForm` (`signup-form.tsx:106`) and `Event.minAge = 18` (`schema.prisma:184`) require 18+. Neither `User` nor `registerForEvent` persists or enforces 18+ attestation.

**Target Design (Contract: [`contracts/auth-rbac.ts`](../contracts/auth-rbac.ts)):**
- **Zod Allowlists:** `registerForEvent` validates `eventId` (UUID), `role` (`z.enum(SELF_REGISTRATION_ROLES)` = `["participant", "judge", "mentor", "speaker"]`), and `attested18Plus`. `inviteToEvent` validates `eventId` (UUID), `email` (`z.string().email()`), and `role` (`z.enum(INVITABLE_ROLES)`). `updateRoleStatus` validates `eventRoleId` (UUID) and `newStatus` (`z.enum(["accepted", "rejected"])`).
- **Invite-Only Guard:** `canSelfRegisterForEvent(event.visibility, event.status)` rejects self-registration when `visibility === "invite_only"`. Invited users join exclusively via `acceptInvitation(eventRoleId)`.
- **Bidirectional Conflict Matrix (`findRoleConflict`):** Enforced in `registerForEvent`, `inviteToEvent`, `updateRoleStatus` (on accept), and `acceptInvitation`. Prevents any active (`accepted`, `invited`, `applied`, `waitlisted`) overlap between `participant` and `organizer`/`co_organizer`/`judge`/`mentor`.
- **Owner Protection & Co-Organizer Boundaries (`canManageRoleTarget`):**
  - Event owner's `organizer` role cannot be rejected or deleted.
  - Only `event.ownerId`, accepted primary `organizer`, or platform `isAdmin` may invite/accept/reject `co_organizer` or `organizer` roles.
- **Honest Invitations (`InvitePersistenceOutcome`):** Until a future migration adds an email-token `EventInvitation` table, `inviteToEvent` returns `{ error: "No Panelist account found for that email. Ask them to sign up first, then invite again." }` when `targetUser` does not exist and does NOT write a misleading `"invited"` audit row.
- **18+ Attestation Schema & Enforcement:**
  - DB migration adds `User.attested18PlusAt DateTime? @map("attested_18_plus_at")`.
  - `SignupForm` adds a required 18+ checkbox before magic-link/OAuth submission; `registerForEvent` enforces `hasSatisfiedAgeAttestation()` (checks `dbUser.dob` against `Math.max(18, event.minAge)` and requires `dbUser.attested18PlusAt` or `attested18Plus: true`, persisting `attested18PlusAt` on `User`).
  - `apps/web/src/app/(info)/terms/page.tsx:37` updated from 13 to 18 years old.

---

### 3.3 Issues #41 & #6 — Security Layer Hardening

**Current Defects Verified in Codebase:**
1. **No Rate Limiting:** `GET /api/events`, `GET /api/handle-check`, `GET /api/events/[eventId]/export`, `/api/auth/sign-in/magic-link`, and mutation server actions have zero throttling.
2. **Dropped / Unvalidated Redirects:** `apps/web/src/proxy.ts:29` redirects to `/login` without preserving `?next=`, while `login-form.tsx:21,36` and `signup-form.tsx:22,37` hardcode `callbackURL: "/dashboard"`. Adding `?next=` without strict validation would create an open redirect.
3. **Missing Organization Ownership (`apps/web/src/lib/actions/organizations.ts:32-73` & `schema.prisma:125-135`):** `Organization` has no `ownerId`; any signed-in user can update or delete any organization.
4. **Cross-Event IDORs:**
   - `submissions.ts:45-70`: `createSubmission` does not verify `trackIds` belong to `eventId`; `updateSubmission` skips Zod validation and `deletedAt: null`.
   - `comparisons.ts:9-72`: `submitComparison` does not verify `winnerId` and `loserId` belong to `track.eventId` and are entered in `trackId`.
   - `audience-vote.ts:10-49`: `castVote` does not verify `submissionId` belongs to `eventId` or `event.deletedAt === null`.
   - `certificates.ts:12-30`: `issueCertificate` does not verify `data.userId` holds a role in `eventId`, `data.trackId` belongs to `eventId`, or `event.deletedAt === null`.
5. **Low-Entropy Tickets & Missing QR Boundary (`apps/web/src/lib/actions/tickets.ts:31,79` & `schema.prisma:721-730`):** `PNL-${randomUUID().slice(0, 8).toUpperCase()}` yields only 32 bits of entropy (collision risk via birthday bound around ~65k tickets and guessable codes), `Ticket.qrCode` lacks `@unique`, and `checkIn` lacks `deletedAt: null`.
6. **CSV Formula Injection & Auth Redirect in API (`apps/web/src/app/api/events/[eventId]/export/route.ts`):** `csvEscape()` (line 128) does not neutralize `=`, `+`, `-`, `@`, `\t`, `\r`; line 10 calls `requireUser()` (307 redirect to `/login`) instead of `401` JSON; `eventId` is not UUID-validated; `co_organizer` handling is inconsistent with `requireOrganizer()`.
7. **Unvalidated API Query Params (`apps/web/src/app/api/events/route.ts:8-9`):** `parseInt` produces `NaN` or negative numbers passed directly to Prisma `take`/`skip`, causing `500` errors on malformed `limit`, `offset`, `type`, or `status`.
8. **Missing Security Headers:** `apps/web/next.config.ts` and `apps/web/src/proxy.ts` do not emit CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, or `Permissions-Policy`.

**Target Design (Contracts: [`contracts/rate-limit.ts`](../contracts/rate-limit.ts), [`contracts/auth-rbac.ts`](../contracts/auth-rbac.ts)):**
- **Rate Limiter Boundary:** Implement `apps/web/src/lib/rate-limit.ts` adhering to `RateLimiterBackendContract` and `RATE_LIMIT_TIERS`. Uses Upstash Redis REST (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`) in deployed environments and a bounded in-memory sliding-window fallback locally/in CI. Returns `429` JSON (`buildRateLimitErrorBody`) + `buildRateLimitHeaders` on API routes, and `{ error }` on server actions.
- **Safe Redirects (`sanitizeNextUrl`):** `src/proxy.ts` appends `?next=<encodeURIComponent(pathname + search)>` on redirect to `/login`. `LoginForm` and `SignupForm` pass `sanitizeNextUrl(searchParams.get("next"))` into `authClient.signIn.*` `callbackURL`.
- **Org Ownership:** DB migration adds `Organization.ownerId String? @map("owner_id") @db.Uuid` (nullable for legacy backfill, non-null on `createOrganization`). `updateOrganization` and `deleteOrganization` enforce `canManageOrganization(org, dbUser)` and log audit events.
- **Cross-Event IDOR Guards:** Every action accepting child/related IDs (`trackIds`, `winnerId`/`loserId`, `submissionId`, `trackId`, `userId`) verifies parent `eventId` ownership and `event.deletedAt === null` inside the query/transaction before mutating.
- **Ticket Entropy & Authz:** Generate tokens with `PNL-${randomBytes(16).toString("hex").toUpperCase()}` (128-bit entropy), add `@unique` to `Ticket.qrCode`, enforce `canViewTicketQrCode()`, and scope `checkIn` to non-deleted events with Zod validation.
- **Export Route Hardening:** Replace `requireUser()` with `getUser()` returning `401` JSON; validate `eventId` as UUID; align organizer check (`requireOrganizer`, or explicit `organizer`/`co_organizer` policy); escape cells with `neutralizeCsvCell()`; sanitize `Content-Disposition` filename; fix `feedback` column selection (`feedback: { select: { teamVisibleText: true } }`) rather than hardcoding `""`.
- **Events API Validation:** Validate `GET /api/events` query params with Zod matching `validateEventsListQuery()`, returning `400` `ApiErrorResponse` on invalid inputs.
- **HTTP Security Headers:** Configured in `apps/web/next.config.ts` (`headers()`) per `security/SECURITY_CONTROLS.md` (allowing Better Auth / Google / GitHub / Vercel Analytics origins in CSP).

---

## 4. Audit of Issues #47 & #32 Leftovers

### 4.1 Issue #47 — Neon + Better Auth Migration (PR #49 & #53)

PR #49 (`7a67c34`) migrated database & auth to Neon + self-hosted Better Auth, and PR #53 (`afd1a2b`) removed remaining Supabase files/docs. The following **residual leftovers** still exist on `staging`:

| Finding | Location | Severity | Owner / Remediation |
| --- | --- | --- | --- |
| Legacy `AuthIdentity` still documented in ERD and table instead of Better Auth `Session`, `Account`, `Verification` | [`docs/architecture/data-model.md:11,53`](../docs/architecture/data-model.md) | Low (Docs) | **Tech Writer** — update ERD & Users/Auth table to match `schema.prisma:57-105` |
| `ConnectedAccounts` uses legacy `identities` / `providerUid` prop names and passes `identity.providerUid` (`accountId`) to `authClient.unlinkAccount({ accountId })` | [`apps/web/src/components/settings/connected-accounts.tsx:16-24,72,149`](../apps/web/src/components/settings/connected-accounts.tsx) | Low/Med | **Frontend** — align prop names with Better Auth `Account` (`providerId`, `accountId`) and verify `unlinkAccount` payload |
| `packages/db/prisma/seed.ts` uses stale pre-refactor unique keys (`eventId_name`, `trackId_criterion`, `userId_eventId`) that do not exist in `schema.prisma`, and omits `emailVerified: true` / Better Auth `sessions` | [`packages/db/prisma/seed.ts:119-245`](../packages/db/prisma/seed.ts) | High (DX/QA) | **DB + QE** — rewrite seed script to match `schema.prisma` (`Rubric` → `Criterion` → `Track`, `@@unique([eventId, userId, role])`) and seed Better Auth test sessions for #43 |
| Cloudflare `.wrangler/` ignore entry left over after Vercel migration | [`.gitignore:43-45`](../.gitignore) | Trivial | **DevOps** — remove obsolete `# cloudflare` / `.wrangler/` lines |
| `PUBLIC_ROUTES` includes `"/verify"` though no `/verify` page or route exists in `apps/web/src/app/` | [`apps/web/src/proxy.ts:10`](../apps/web/src/proxy.ts) | Low | **Backend / Architect** — keep only if certificate verification page (`/verify/[id]`) is planned, otherwise remove dead route |

**Closure Criteria for #47:** Update `docs/architecture/data-model.md`, fix `packages/db/prisma/seed.ts` to run cleanly against Neon (`npm run db:seed`), verify Better Auth `unlinkAccount` in `/settings`, and confirm CI passes end-to-end.

### 4.2 Issue #32 — Supabase Staging Auth & Pre-Migration Vulnerability Leftovers

Issue #32 tracked staging authentication under the prior Supabase setup (before Neon branch `preview/staging` + self-hosted Better Auth in PR #49/#53).

| Finding | Location | Status | Owner / Remediation |
| --- | --- | --- | --- |
| Staging auth provider & DB branch | `apps/web/src/lib/better-auth/server.ts:9-23`, `docs/guides/deployment.md:35` | **Superseded by PR #49 & #53** | Better Auth runs inside the app using `BETTER_AUTH_URL` / `VERCEL_BRANCH_URL` and Neon `preview/staging` branch |
| `proxy.ts` dropped `?next=` redirect preservation that old `supabase/middleware.ts` had | [`apps/web/src/proxy.ts:29`](../apps/web/src/proxy.ts) | **Open regression (#41)** | **Backend / Frontend** — restore `?next=` using `sanitizeNextUrl()` |
| Dependabot `vitest` major bump ignored while PR #33 overrides remain in `package.json` | [`.github/dependabot.yml:26-27`](../.github/dependabot.yml), [`package.json:36-40`](../package.json), [`apps/web/package.json:49`](../apps/web/package.json) | **Open (#8, #9, #22)** | **DevOps** — upgrade `vitest` to `^4.1.12`, remove stale overrides if resolved, verify Node >= 20.19 in CI |

**Closure Criteria for #32:** Confirm `#32` is formally closed as superseded by PR #49/#53 once staging Better Auth (`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, OAuth callbacks on `panelist-staging.vercel.app`) is verified in staging QA and `?next=` redirect restoration (#41) lands.

---

## 5. Sprint 3 Architectural Design (`#42` Sponsors & `#43` Seeded Auth E2E)

### 5.1 Issue #42 — Per-Event Sponsors, Discovery & Consent-Only Winner Contact

**Contract:** [`contracts/sponsors.ts`](../contracts/sponsors.ts)

**Non-Negotiable Product Guardrails:**
1. **No In-App Payments:** Zero monetary amounts, currency, invoices, Stripe IDs, or checkout flows (`FORBIDDEN_SPONSOR_FIELDS`). Sponsorship agreements and prize fulfillment payments stay completely outside Panelist.
2. **No Hiring Marketplace:** No job postings, salaries, resumes, or recruiting pipelines.
3. **Consent-Only Winner Contact:** Default-off (`sponsorContactConsent: false` in `Submission.consentFlags`), explicitly opt-in and revocable by the winning team/participant, and audit-logged on every view.

**Required Schema Extensions (`packages/db/prisma/schema.prisma` — owned by `db`):**
- `EventRoleType`: add `sponsor_rep`.
- `Organization`: add `publicSponsorProfileEnabled Boolean @default(false) @map("public_sponsor_profile_enabled")` and `sponsorSummary String? @map("sponsor_summary")`.
- `OrganizationMember` (new model): `id` (UUID), `organizationId` (`@map("organization_id")`), `userId` (`@map("user_id")`), `role` (`"owner" | "rep"`), `createdAt` (`@map("created_at")`), `@@unique([organizationId, userId])`. Enables claiming/delegating organization representation without overloading `EventRole`.
- `Event`: add `seekingSponsors Boolean @default(false) @map("seeking_sponsors")`.
- `Sponsor`: add `status String @default("confirmed")` (`"draft" | "confirmed"` — request-created sponsors start as `"draft"`), `confirmedAt DateTime? @map("confirmed_at")`, and `@@unique([eventId, organizationId])` (prevent duplicate sponsor links per event).
- `SponsorshipRequest`: add `direction String @default("sponsor_to_event")` (`"sponsor_to_event" | "organizer_to_sponsor"`), `organizationId String? @map("organization_id") @db.Uuid`, `initiatorUserId String? @map("initiator_user_id") @db.Uuid`, `createdAt DateTime @default(now()) @map("created_at")`, `updatedAt DateTime @updatedAt @map("updated_at")`.

**Core Flows & Authorization Boundaries:**
1. **Org Claim & Opt-In Discovery:**
   - Only `canManageOrgSponsorProfile()` (`Organization.ownerId`, `OrganizationMember.role === "owner"`, or `isAdmin`) may toggle `publicSponsorProfileEnabled` (default `false`) or add/remove `OrganizationMember` reps.
   - Public sponsor directory (`GET` / UI) lists ONLY `Organization` rows where `publicSponsorProfileEnabled === true`.
2. **Bidirectional Discovery & Request Flow:**
   - `sponsor_to_event`: Authenticated user representing an org (`canRepresentOrganization()`), subject to `mutation_action` rate limit and duplicate-pending guard, requests to sponsor an event where `deletedAt === null && visibility === "public" && ["open", "live"].includes(status) && seekingSponsors === true`.
   - `organizer_to_sponsor`: Event organizer (`requireOrganizer`) invites an opt-in discoverable organization (`publicSponsorProfileEnabled === true`) or named org.
   - Approving a `SponsorshipRequest` (`updateSponsorshipRequestStatus(..., "approved")`) runs inside `prisma.$transaction`: marks request `"approved"` AND upserts a `Sponsor` row in `status: "draft"` (`confirmedAt: null`). Only once the organizer clicks **Confirm Sponsor** (`status: "confirmed"`, `confirmedAt: new Date()`) does the sponsor appear on `/events/[slug]` (`isSponsorPubliclyVisible`).
3. **Sponsor-Track Judge Scoping (`Track.sponsorId`):**
   - If a user holds `sponsor_rep` on an event and is also assigned/permitted to judge, `canSponsorRepJudgeTrack()` restricts their scoring/assignments exclusively to tracks where `track.sponsorId` matches their confirmed `Sponsor` record(s) — never general tracks or competing sponsors' tracks.
4. **Consent-Only Winner Contact:**
   - Team members/captain toggle `Submission.consentFlags` (`sponsorContactConsent`, `preferredContactMethod`) via a dedicated server action (`updateWinnerContactConsent`) validated with Zod and audit-logged (`winner_consent_updated`).
   - Post-results (`status` in `["results", "certificates"]`), `canViewWinnerContact()` gates access to `WinnerContactDTO` (showing only consented method: `email` or `handle_profile`) and logs `winner_contact_viewed` to `audit_logs`.

---

### 5.2 Issue #43 — Seeded Authenticated Playwright E2E Strategy (Neon + Better Auth)

**Goal:** Replace unauthenticated `status < 500` Playwright checks with deterministic, role-authenticated E2E tests in CI against local PostgreSQL + self-hosted Better Auth (no external email/OAuth calls).

**Architecture:**
1. **Deterministic Seed Fixtures (`packages/db/prisma/seed.ts` + E2E fixtures):**
   - **Accounts** (all with `emailVerified: true`, `attested18PlusAt` set, plus one `unattested@panelist.dev` user with `attested18PlusAt: null` for `#39` E2E):
     - `admin@panelist.dev` (`isAdmin: true`)
     - `organizer@panelist.dev` (owner of public, `invite_only`, `draft`, and soft-deleted events)
     - `co-organizer@panelist.dev` (`co_organizer` accepted on `demo-hackathon-2026`)
     - `judge@panelist.dev` (`judge` accepted on **two** events: `demo-hackathon-2026` AND `second-hackathon-2026` to verify cross-event isolation `#40`)
     - `multi-role@panelist.dev` (holds BOTH `organizer` and `judge`, or `rejected` `participant` + `accepted` `judge`, on the same event to verify multi-role resolution `#40`)
     - `participant@panelist.dev` (`participant` accepted + team + ticket)
     - `mentor@panelist.dev`, `speaker@panelist.dev`, `sponsor-rep@panelist.dev`
   - **Events:**
     - `demo-hackathon-2026` (`public`, `open` / test event for registration, teams, QR tickets)
     - `judging-hackathon-2026` (`public`, `judging`, submissions + assignments for judge scoping)
     - `invite-only-summit-2026` (`invite_only`, `open`, only invited users may view/accept)
     - `draft-event-2026` (`public`, `draft`, owner/admin only)
     - `deleted-event-2026` (`public`, `open`, `deletedAt != null`, admin `/admin` restore only)
2. **Version-Safe Better Auth `storageState` Generation (`apps/web/e2e/global-setup.ts`):**
   - Do **not** hand-roll Better Auth's HMAC cookie signature format (which is internal to `better-auth`).
   - Instead, `global-setup.ts` seeds a short-lived `Verification` token per test persona directly in Postgres (or calls Better Auth's `getAuth().api` / `magicLink` verify path on the running local Next.js server with `E2E` / local Postgres), then hits `GET /api/auth/magic-link/verify?token=...` using Playwright's `request.newContext()` so **Better Auth itself** creates the `sessions` row and emits the exact signed `Set-Cookie` header, saving `playwright/.auth/<role>.json` `storageState` files.
   - Alternative zero-HTTP helper: invoke Better Auth's `signInMagicLink` or `internalAdapter.createSession` + `better-auth/cookies` signing inside a Node script sharing `BETTER_AUTH_SECRET` from `.env.test` / CI env. Either way, Better Auth owns the signature!
3. **CI Integration (`.github/workflows/ci.yml`):**
   - Add an `e2e` job (or PostgreSQL `postgres:16` service container) running `npx prisma db push`, `npm run db:seed`, `npx next build` (or `next start`), and `npx playwright test` with `workers: 1` or isolated test mutations per spec.
   - Enforce zero `console.error` / `pageerror` / CSP violations on every route (verifying `#28`/`#33` hydration compatibility under `Content-Security-Policy`).

---

## 6. Sprint 4 Architectural Design (`#25`–`#28` MELT Observability)

**Contract:** [`contracts/melt.ts`](../contracts/melt.ts)

| Pillar | Issue | Implementation Target | Key Architectural Boundaries |
| --- | --- | --- | --- |
| **Logs** | `#25` | `packages/shared/src/logger.ts` | Zero-dependency single-line JSON logger (`StructuredLogEntry`) shared by server actions & API routes; runs `redactTelemetryObject()` on every metadata payload so `email`, `token`, `secret`, `qrCode`, `dob`, and `DATABASE_URL` are always `[REDACTED]`. |
| **Metrics** | `#26` | `apps/web/src/app/layout.tsx` + `apps/web/src/proxy.ts` | Mount `@vercel/analytics/next` (`<Analytics />`) and `@vercel/speed-insights/next` (`<SpeedInsights />`) in `RootLayout`. **CSP Requirement:** Update `buildCspHeader()` in `apps/web/src/proxy.ts` to include `https://va.vercel-scripts.com` in `script-src` and `https://vitals.vercel-insights.com` in `connect-src` (`VERCEL_TELEMETRY_CSP`). |
| **Traces** | `#27` | `apps/web/src/instrumentation.ts` | Export `register()` using `@vercel/otel` (`registerOTel({ serviceName: "panelist-web" })`), guarded by `process.env.NEXT_RUNTIME === "nodejs"` and `process.env.OTEL_SDK_DISABLED !== "true"` so Edge/Vitest/offline builds remain unaffected. |
| **Events** | `#28` | `packages/db/prisma/schema.prisma` (`AuditLog`) + `apps/web/src/lib/actions/shared.ts` | Extend `AuditLog` with `category AuditCategory @default(domain)`, `requestId String? @map("request_id")`, `metadata Json?`, and indexes `@@index([eventId, at])` + `@@index([category, at])`. Centralize `logAudit()` using `AUDIT_EVENT_TAXONOMY` and `redactTelemetryObject()` on `before`/`after`/`metadata`. |
