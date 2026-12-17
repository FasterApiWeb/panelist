# Panelist AppSec Baseline Audit Log & PR Security Gate

- **Audit Timestamp**: `2026-12-17T15:15:00Z`
- **Auditor**: Security Officer (`security` — AppSec & Compliance, Veto Authority)
- **Branch Audited**: `staging` (worktree `swarm-security-ba4187e9`)
- **Audit Scope**: Full static code audit of `apps/web/src/`, `apps/web/next.config.ts`, `packages/db/prisma/schema.prisma`, `packages/db/src/index.ts`, `.github/workflows/`, `apps/web/package.json`, `package.json`, `package-lock.json`.
- **Overall Baseline Verdict**: **FAIL (Do Not Ship Production Judging Events Until P0 Remediations Merge)** — `6 CRITICAL`, `10 HIGH`, `7 MEDIUM`, `2 LOW` findings, plus `3 OPEN` Dependabot alerts (`#8`, `#9`, `#22`).

---

## 1. Dependabot Vulnerability Baseline (`SEC-01`)

| Alert | Package | Current Locked Version | Minimum Patched Version | Target Spec | Manifest / Lockfile Evidence | Remediation Owner |
| --- | --- | --- | --- | --- | --- | --- |
| **Dependabot #22** | `@vitest/mocker` | `3.2.7` | `4.1.12` | `vitest@^4.1.12` | `package-lock.json:13001-13011` (`node_modules/vitest/node_modules/@vitest/mocker`) | `devops` |
| **Dependabot #9** | `vitest` | `3.2.7` | `4.1.11` | `vitest@^4.1.12` | `apps/web/package.json:49`, `package-lock.json:54, 12486-12555` | `devops` |
| **Dependabot #8** | `@vitest/mocker` | `3.2.7` | `4.1.11` | `vitest@^4.1.12` | `package-lock.json:13001-13011` | `devops` |

### Verification Criteria for `devops` Upgrade (`SEC-01` Gate)
1. `apps/web/package.json` specifies `"vitest": "^4.1.12"` (or higher `4.1.x` / `4.x` >= `4.1.12`).
2. `npm ls vitest @vitest/mocker` resolves **zero** instances of `vitest < 4.1.12` and **zero** instances of `@vitest/mocker < 4.1.12` across all workspaces and nested `node_modules`.
3. `npm audit` (or lockfile check) reports zero high/critical advisories for `vitest` and `@vitest/mocker`.
4. `apps/web/vitest.config.mts` retains `.mts` extension (per `AGENTS.md`) and `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build` all exit `0`.

---

## 2. Baseline Codebase Audit Findings

### 2.1 CRITICAL Findings (Merge-Blocking)

| ID | Finding & Attack Vector | File Path & Line(s) | Issue / Track | Owner | Verification Criteria |
| --- | --- | --- | --- | --- | --- |
| **SEC-F01** | **Missing `canViewEvent` Access Control**: Any unauthenticated visitor who knows/guesses an event `slug` can read `draft` and `invite_only` events—including `zoomLink`, `parkingInfo`, pinned `announcements`, `votingSubmissions`, and `eventResults`. | `apps/web/src/app/(app)/events/[slug]/page.tsx:39-53, 102-107, 200-244, 379-392` | `#40` (`SEC-03`) | `backend` / `frontend` | Implement `canViewEvent(event, viewer)`; return `notFound()` when false; unit tests cover anon/unrelated/rejected/invited/accepted/owner/admin across `draft`/`invite_only`/`deletedAt`. |
| **SEC-F02** | **Multi-Role Flattening & Unaccepted Organizer Bypass**: `userRoles[0]` drops additional roles on the same event; `isOrganizer` omits `status === "accepted"`, granting Manage CTA and `showResults=true` to `invited`/`applied`/`rejected` co-organizers. | `apps/web/src/app/(app)/events/[slug]/page.tsx:57-71, 311, 575, 613` | `#40` (`SEC-03`) | `backend` / `frontend` | Resolve full `userRoles[]` with `status === "accepted"`; unit tests verify multi-role user (`judge` + `organizer`) and reject `invited`/`rejected` `co_organizer`. |
| **SEC-F03** | **Cross-Event Judge Assignment Leak**: `assignment.findMany({ where: { judgeId: user.id } })` is not filtered by `event.id`, serializing all judging assignments, URLs, scores, and `privateNote` from Event B into Event A's RSC payload. | `apps/web/src/app/(app)/events/[slug]/page.tsx:164-181` | `#40` (`SEC-03`) | `backend` | Scope query to `submission: { eventId: event.id }` (and `track: { eventId: event.id }`); test judge assigned to 2 events sees only current event's assignments. |
| **SEC-F04** | **Unauthenticated Client-Callable Helper Server Actions**: Functions exported from `"use server"` modules without auth/authz allow any caller to invoke them directly over HTTP POST and leak private/invite-only submissions, certificates, or org lists. | `apps/web/src/lib/actions/comparisons.ts:74-108` (`getComparisonPair`), `apps/web/src/lib/actions/certificates.ts:147-155` (`getUserCertificates`), `apps/web/src/lib/actions/organizations.ts:75-84` (`listOrganizations`) | `#40`, Track B | `backend` | Move internal helpers out of `"use server"` files into server-only helper modules (like `shared.ts` / `notifications-internal.ts`) or enforce `requireUser()` + object-level authz. |
| **SEC-F05** | **Registration Role Injection, Invite-Only Bypass, Missing 18+ & Asymmetric Conflict Matrix**: `registerForEvent` lacks runtime Zod allowlist (client can send `role: "organizer"`/`"co_organizer"`), ignores `visibility === "invite_only"`, lacks 18+ attestation, and allows `participant` -> `judge` conflicts (`acceptInvitation` checks no conflicts). | `apps/web/src/lib/actions/registration.ts:11-90, 171-201`; `apps/web/src/app/(info)/terms/page.tsx:37-38` | `#39` (`SEC-04`) | `backend` / `frontend` | Zod enum `["participant","judge","mentor","speaker"]`; reject `invite_only` self-reg; enforce `attested18Plus: true`; align Terms to 18+; enforce bidirectional conflict matrix across `registerForEvent`, `acceptInvitation`, `inviteToEvent`. |
| **SEC-F06** | **Broken Organization Ownership Authorization**: `Organization` has no `ownerId` and `updateOrganization`/`deleteOrganization` only call `requireUser()`. Any signed-in user can rename, hijack domain, or delete any organization. | `apps/web/src/lib/actions/organizations.ts:32-73`; `packages/db/prisma/schema.prisma:125-135` | `#6` (`SEC-05`) | `db` / `backend` | Add `ownerId` to `Organization`; check `org.ownerId === dbUser.id || dbUser.isAdmin` on update/delete; scope `/organizations` UI to owned orgs; negative tests pass. |

### 2.2 HIGH Findings

| ID | Finding & Attack Vector | File Path & Line(s) | Issue / Track | Owner | Verification Criteria |
| --- | --- | --- | --- | --- | --- |
| **SEC-F07** | **Cross-Event IDOR Across Mutations**: Child IDs are not verified to belong to the target `eventId`: `submitComparison` (`winnerId`/`loserId`), `createSubmission` (`trackIds`), `castVote` (`submissionId` + caller-supplied `slug` + missing `deletedAt: null`), `requestMentor` (`teamId`). | `apps/web/src/lib/actions/comparisons.ts:9-72`; `submissions.ts:56-72`; `audience-vote.ts:10-49`; `mentors.ts:9-40` | `#6` (`SEC-05`) | `backend` | Verify parent `eventId` (and `trackId` / non-draft stage) in DB for every child ID; derive `slug` from DB; add cross-event IDOR unit tests. |
| **SEC-F08** | **Stored XSS via `javascript:`/`data:` URLs & Unvalidated `updateSubmission`**: `z.string().url()` accepts `javascript:`/`data:` URIs, `updateSubmission` skips Zod entirely, and URLs are rendered directly in `<a href={...}>`. | `apps/web/src/lib/validation.ts:12, 44-46, 78-84`; `actions/submissions.ts:88-123`; `u/[handle]/page.tsx:104`; `events/[slug]/page.tsx:382`; `submission-form.tsx:82,87,92`; `scoring-panel.tsx:141,146` | OWASP A03 | `backend` / `frontend` | Replace `z.string().url()` with `safeHttpUrlSchema` (`http:`/`https:` only); apply Zod in `updateSubmission`; guard `<a href>` with `safeHref()`. |
| **SEC-F09** | **Draft & Soft-Deleted Events Leaked in Public Listings**: `/events` page leaks `status: "draft"` public events; `GET /api/events` leaks BOTH `status: "draft"` AND `deletedAt != null` public events. | `apps/web/src/app/(app)/events/page.tsx:158-170`; `apps/web/src/app/api/events/route.ts:11-16` | `#40` (`SEC-03`) | `backend` / `frontend` | Filter `{ deletedAt: null, visibility: "public", status: { not: "draft" } }` on both `/events` and `/api/events`. |
| **SEC-F10** | **Public Profile `/u/[handle]` Leaks Private/Draft/Deleted Events**: User profile queries `certificates` and `eventRoles` without filtering out `invite_only`, `draft`, or `deletedAt != null` events. | `apps/web/src/app/(app)/u/[handle]/page.tsx:25-36` | `#40` (`SEC-03`) | `backend` / `frontend` | Add `event: { visibility: "public", deletedAt: null, status: { not: "draft" } }` to both queries. |
| **SEC-F11** | **Team Member Email PII & Score Payload Exposure**: `teamsPromise` fetches `user.email` for all teams and passes it to client `TeamSection` for any participant; unpublished score/vote counts need server-side stripping when `!showScores`/`!showResults`. | `apps/web/src/app/(app)/events/[slug]/page.tsx:87-100, 132-146, 474-485, 565-614`; `components/events/team-section.tsx:24, 91` | `#40` (`SEC-03`) | `backend` / `frontend` | Remove `email` from `teamsPromise`/`userTeamPromise` & `TeamSection`; strip `raw`/`normalized`/`overrideReason`/`voteCount` on server when unauthorized. |
| **SEC-F12** | **Weak 32-bit Ticket QR Entropy, Missing `@unique`, Unthrottled Check-In**: `PNL-${randomUUID().slice(0, 8)}` has only 32 bits of entropy, `Ticket.qrCode` lacks `@unique`, and `checkIn` has no rate limit. | `apps/web/src/lib/actions/tickets.ts:31, 79, 96-136`; `packages/db/prisma/schema.prisma:721-730` | `#41` (`SEC-05`) | `db` / `backend` | Use `randomBytes(16)` (128-bit hex); add `@unique` on `Ticket.qrCode`; enforce owner-only QR disclosure and rate limit `checkIn`. |
| **SEC-F13** | **CSV Formula Injection (`CWE-1236`), Redirect in API Route & Co-Organizer Mismatch**: `csvEscape` omits `=`, `+`, `-`, `@`, `\t`, `\r` prefix neutralization; `GET /api/events/[eventId]/export` calls `requireUser()` (redirect instead of `401`) and omits `co_organizer`. | `apps/web/src/app/api/events/[eventId]/export/route.ts:10-33, 128-142` | `SEC-05` | `backend` | Neutralize formula prefixes (`'` + RFC 4180 quoting); return `401` JSON when unauthenticated; check `requireOrganizer`; sanitize `Content-Disposition` filename. |
| **SEC-F14** | **Missing Security Headers & CSP**: No `CSP`, `HSTS`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, or `Permissions-Policy` configured; `app/layout.tsx` uses inline `<script dangerouslySetInnerHTML>`. | `apps/web/next.config.ts:1-15`; `apps/web/src/proxy.ts`; `apps/web/src/app/layout.tsx:33-37` | Track B (`SEC-02`) | `sre` / `frontend` | Add `headers()` in `next.config.ts` and nonced/hashed CSP in `proxy.ts` + `layout.tsx` (no `'unsafe-inline'` in `script-src`). |
| **SEC-F15** | **Missing Rate Limiting & Unauthenticated Sponsorship Spam**: `submitSponsorshipRequest` is unauthenticated, unthrottled, lacks Zod/length validation, and accepts requests on `draft`/`invite_only`/deleted events; `/api/auth/*`, `/api/handle-check`, `/api/events` lack rate limits. | `apps/web/src/lib/actions/sponsors.ts:10-35`; `api/handle-check/route.ts:5-25`; `api/events/route.ts`; `api/auth/[...path]/route.ts` | `#6` (`SEC-05`) | `sre` / `backend` | Implement shared rate-limiter utility; require `public` + non-draft + `deletedAt: null` + duplicate guard + Zod on `submitSponsorshipRequest`; rate-limit API routes. |
| **SEC-F16** | **Dependabot Alerts #8, #9, #22 (`vitest` / `@vitest/mocker` 3.2.7)**: Vulnerable dev dependency chain in lockfile. | `apps/web/package.json:49`; `package-lock.json:12486-12555, 13001-13025` | `SEC-01` | `devops` | Upgrade `vitest` to `^4.1.12`; verify via `npm ls` and full CI pass. |

### 2.3 MEDIUM Findings

| ID | Finding | File Path & Line(s) | Issue / Track | Owner | Verification Criteria |
| --- | --- | --- | --- | --- | --- |
| **SEC-F17** | **Owner Protection & Dishonest Invites**: `co_organizer` can reject owner/organizer in `updateRoleStatus`; owner can withdraw own organizer role; `inviteToEvent` returns `{ success: true }` when `targetUser` does not exist and skips conflict/Zod checks. | `apps/web/src/lib/actions/registration.ts:92-169, 256-312` | `#39` (`SEC-04`) | `backend` | Protect `event.ownerId` & `organizer` from demotion/withdrawal; return error or send real pending invite for unknown email; validate `email`/`role` & conflicts. |
| **SEC-F18** | **Soft-Deleted Event Manageable & Missing `deletedAt: null` Checks**: `/events/[slug]/manage` loads deleted events; `audience-vote.ts`, `talks.ts`, `series.ts`, `tickets.ts`, `certificates.ts`, `announcements.ts` omit `deletedAt: null`. | `apps/web/src/app/(app)/events/[slug]/manage/page.tsx:35-36`; `actions/audience-vote.ts:19`; `talks.ts:20`; `series.ts:88,111`; `tickets.ts:53,100`; `certificates.ts:52`; `announcements.ts:22` | `#40` | `backend` / `frontend` | Add `deletedAt: null` to all non-admin event queries. |
| **SEC-F19** | **Unvalidated API & Page Filter Query Params**: `/api/events` `limit`/`offset` `parseInt` allows `NaN`/negatives (Prisma 500s) and unvalidated `type`/`status` enums; `/events` page casts `type`/`status` unsafely. | `apps/web/src/app/api/events/route.ts:5-16`; `apps/web/src/app/(app)/events/page.tsx:137-140` | `SEC-05` | `backend` | Validate with Zod (`z.coerce.number().int()`, enum allowlists, exclude `draft` on public route); return `400` on invalid API params. |
| **SEC-F20** | **Open Redirect Defense for `next` Parameter**: `proxy.ts` / `login-form.tsx` / `signup-form.tsx` currently hardcode `/login` and `/dashboard`; implementing `#41` `next` deep-linking without strict internal-path validation introduces Open Redirect (`//evil.com`, `/\evil`, `javascript:`). | `apps/web/src/proxy.ts:29`; `lib/auth.ts:30`; `login-form.tsx:21,36`; `signup-form.tsx:22,37` | `#41` (`SEC-05`) | `backend` / `frontend` | Introduce `sanitizeNextUrl()` and use it in `proxy.ts`, `LoginPage`, `LoginForm`, `SignupForm`; cover bypass vectors in Vitest. |
| **SEC-F21** | **Unlimited Question Upvoting & Missing Event Check**: `upvoteQuestion` allows infinite upvotes per user and does not verify event visibility or membership. | `apps/web/src/lib/actions/qa.ts:64-81` | OWASP A04 | `db` / `backend` | Verify event `deletedAt: null` + membership/visibility; enforce 1-upvote-per-user constraint (join table or rate limit + deduplication). |
| **SEC-F22** | **Better Auth & Cookie Hardening Gaps**: `BETTER_AUTH_SECRET` length/presence not asserted in prod runtime; `sendMagicLinkEmail` logs token URL outside `NODE_ENV === "production"` (unsafe if non-prod env ships logs); `panelist_role` client cookie lacks `Secure` flag on HTTPS. | `apps/web/src/lib/better-auth/server.ts:37-70`; `better-auth/email.ts:7-13`; `components/layout/role-provider.tsx:41` | Track B | `backend` / `frontend` | Assert `BETTER_AUTH_SECRET.length >= 32` in prod runtime; restrict magic link console log to local dev (`!process.env.VERCEL`); add `secure` flag on HTTPS for `panelist_role`. |
| **SEC-F23** | **Unvalidated Enums/UUIDs & Audit Trail Gaps**: `reports.ts` (`targetId` not UUID-checked, no target existence check), `talks.ts`/`sponsors.ts`/`certificates.ts` (unvalidated string-to-enum casts), `judging.ts` (`Number.isInteger` missing), and missing `logAudit` in several mutations. | `actions/reports.ts:10-48`; `talks.ts:36,76`; `sponsors.ts:55`; `certificates.ts:26`; `judging.ts:127`; `announcements.ts:66,86`; `mentors.ts` | Track B / A09 | `backend` | Add Zod schemas for all action inputs and `logAudit` on all state-changing mutations. |

### 2.4 LOW / Informational Findings

| ID | Finding | File Path & Line(s) | Owner | Recommendation |
| --- | --- | --- | --- | --- |
| **SEC-F24** | **Polymorphic `Report.targetId` Foreign Key Conflict**: `Report.event` binds `targetId` as an FK to `events(id)`, breaking reports on `"submission"`, `"user"`, or `"team"` targets at DB level. | `packages/db/prisma/schema.prisma:827-841` | `db` / `architect` | Remove hard FK on polymorphic `targetId` or use nullable typed FK columns (`eventId`, `submissionId`, etc.). |
| **SEC-F25** | **`proxy.ts` Optimistic Cookie Check Posture**: `getSessionCookie` only checks presence, not DB validity. Verified `(app)` pages enforce `requireUser()`/`getUser()`, except `events/[slug]/page.tsx` (`SEC-F01`). | `apps/web/src/proxy.ts:24-30` | `security` | Keep `proxy.ts` documented as optimistic gate only; enforce `requireUser()` + `canViewEvent` on all server entry points. |

---

## 3. Security Gate Checklist (`PASS / FAIL` for Upcoming PRs)

Every Sprint 1+ PR touching `apps/`, `packages/`, `.github/`, or dependencies MUST pass all applicable checks below before merge. A single `FAIL` on a P0 item triggers **Security Veto (`DO NOT MERGE`)**.

### A. Backend & API PRs (`apps/web/src/lib/actions/`, `apps/web/src/app/api/`, `apps/web/src/lib/better-auth/`)
- [ ] **AuthN**: Every mutation & private read calls `getUser()` / `requireUser()` (API routes return `401`, never `307` redirect).
- [ ] **No Unprotected `"use server"` Helpers**: Zero unauthenticated helper exports in `"use server"` files (`getComparisonPair`, `getUserCertificates`, `listOrganizations` moved or gated).
- [ ] **Zod Validation**: Every server action & API query param validated with Zod (`safeHttpUrlSchema` for URLs, strict role allowlists, enum checks, integer bounds).
- [ ] **Discarded Authz Check = Automatic FAIL**: Every `requireOrganizer` / `requireOrganizerOrFail` / `assertOrganizer` result is checked or throwing.
- [ ] **Event Visibility (`canViewEvent`) & Multi-Role**: `draft`, `invite_only`, and `deletedAt != null` blocked from unauthorized viewers; all `EventRole` rows resolved with `status === "accepted"`.
- [ ] **Parent-Event ID Binding (No IDOR)**: All child IDs (`trackIds`, `winnerId`/`loserId`, `submissionId`, `teamId`, `qrCode`) verified to belong to target `eventId`.
- [ ] **Registration Rules (`#39`)**: Role allowlist enforced, `invite_only` self-reg blocked, `attested18Plus` enforced, bidirectional conflict matrix enforced across `registerForEvent` + `acceptInvitation` + `inviteToEvent`, `ownerId` protected, honest invites.
- [ ] **Org Ownership (`#6`)**: `updateOrganization`/`deleteOrganization` verify `ownerId === dbUser.id || dbUser.isAdmin`.
- [ ] **Rate Limiting & CSV Escaping**: Rate limiter applied per `SECURITY_CONTROLS.md` §2; CSV export neutralizes `=`, `+`, `-`, `@`, `\t`, `\r` (`CWE-1236`).
- [ ] **Ticket Entropy**: `>= 128-bit` CSPRNG (`randomBytes(16)`), `@unique` in DB, owner-only disclosure, throttled check-in.
- [ ] **Audit Logging**: `logAudit` called on all state mutations; zero secrets/tokens logged.
- [ ] **Negative Unit Tests**: Vitest tests prove non-organizer, wrong-event judge, signed-out user, invite-only outsider, and role-injection payloads are rejected.

### B. Frontend & Page PRs (`apps/web/src/app/`, `apps/web/src/components/`)
- [ ] **PII & Score Payload Stripping**: Zero `email`, `privateNote`, unpublished `scores`, or cross-event judge assignments serialized in Server Component props for unauthorized users.
- [ ] **Safe `next` Redirects**: `LoginForm`, `SignupForm`, `LoginPage`, and `proxy.ts` use `sanitizeNextUrl()` (rejecting `//`, `/\`, `https:`, `javascript:`).
- [ ] **Safe `href` Rendering**: All user-supplied links (`zoomLink`, `repoUrl`, `demoUrl`, `videoUrl`, `profile.links`) pass `safeHref()` (`http:`/`https:` only) with `rel="noopener noreferrer"`.
- [ ] **Terms Alignment (`#39`)**: `apps/web/src/app/(info)/terms/page.tsx` states 18+ consistently with `signup-form.tsx` and registration UI.
- [ ] **CSP & Security Headers**: `next.config.ts` and `proxy.ts` enforce headers in `SECURITY_CONTROLS.md` §1; theme inline script uses nonce or SHA-256 hash (no `'unsafe-inline'`).

### C. Database PRs (`packages/db/`)
- [ ] **Schema Integrity**: `Organization.ownerId` added; `Ticket.qrCode` has `@unique`; new fields use `@map("snake_case")` and `gen_random_uuid()`.
- [ ] **Soft Delete Hygiene**: `deletedAt: null` enforced across all user-facing queries; seed/test accounts never carry production credentials.

### D. DevOps & SRE PRs (`.github/workflows/`, `package*.json`, `.env.example`)
- [ ] **Dependabot #8, #9, #22 Cleared**: `vitest >= 4.1.12` and `@vitest/mocker >= 4.1.12` verified via `npm ls` with zero `< 4.1.12` duplicates.
- [ ] **Secret Hygiene**: CI uses placeholder env vars only; `.env.example` contains placeholders only; zero real secrets or `Panelist_PRD.md` committed; `DATABASE_URL` never logged.
- [ ] **Green CI**: `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build` all pass with exit code `0`.

---

## 4. Audit History Log

| Timestamp (UTC) | Event | Outcome | Details |
| --- | --- | --- | --- |
| `2026-12-17T15:15:00Z` | Baseline AppSec Audit (`staging`) | **FAIL (6 Critical, 10 High, 7 Medium, 2 Low, 3 Dependabot)** | Audited `apps/web/src/`, `next.config.ts`, `packages/db/prisma/schema.prisma`, `package-lock.json`, `.github/workflows/`. Published `THREAT_MODEL.md`, `SECURITY_CONTROLS.md`, `AUDIT_LOG.md`. |
| `2026-12-17T15:45:00Z` | Sprint 1 PR Security Gate (`staging` @ `b261a77`) | **CONDITIONAL FAIL (2 Gate Blockers)** | Audited `1d67d2d`, `68ca3fa`, `504ae66`, `9527257`, `0ff121d`, `b261a77`. All `SEC-F01`..`SEC-F13`, `SEC-F15`..`SEC-F23` code fixes verified PASS, except 2 merge blockers: (1) `proxy.ts:28` `'strict-dynamic'` breaks PPR hydration without script nonces; (2) `npm run typecheck` / `npm run test` red until `@qe` (`#26`) lands test updates. |
| `2026-12-17T15:50:00Z` | Sprint 1 PR Security Gate Re-Audit (`staging` @ `15b223b`) | **PASS (Merge Approved upon `@qa` green CI check)** | Verified `1516b42` cleared BLOCKER-1 (`proxy.ts:29`, `tracks.ts`, `registration.ts` `acceptInvitation` 18+) and `15b223b` cleared BLOCKER-2 (12 test files, 230/230 Vitest passing). Track CSP `self.__next_f` runtime hydration check in Sprint 3 E2E (`#43`). |
| `2026-12-17T16:00:00Z` | Sprint 2 PR Security Gate (`staging` @ `e900fed`) | **PASS** | Audited `6af9106` (UI/UX skeletons, error/not-found, UI a11y) and `e900fed` (`/tickets`, `MyTicketsList`, `CheckinManager`, `QrCodeSvg`, `HomeRoleShowcase`, `RegistrationStatus`, mobile nav/tabs). Zero security findings. |
| `2026-12-17T16:20:00Z` | Sprint 3–4 Backend/DB/CI Audit (`staging` @ `4da1194`) | **MERGE AFTER 1 FIX (`SEC-F26`)** | Found directional authz flaw (`SEC-F26`) in `actions/sponsors.ts:415-425` allowing organizers to self-approve outbound `organizer_to_sponsor` requests without org consent. |
| `2026-12-17T16:25:00Z` | Sprint 3–4 Backend/DB/CI Re-Audit (`staging` @ `b13de65`) | **PASS** | Verified `b13de65` fixed `SEC-F26` (`canRepresentOrganization` enforced for `organizer_to_sponsor`). All `#42`, `#43`, `#25`–`#28` backend/DB/CI controls verified PASS. |
| `2026-12-17T17:25:00Z` | Final Release Gate Audit (`staging` @ `134a77c`) | **PASS (Release Approved)** | Audited `210e0e4` (`#42` sponsor UI + `#26` Analytics/SpeedInsights), `9308d26` (`/sponsors` public route + `consentFlags`), and `134a77c` (`#43` seeded Better Auth E2E + `#42`/`#28` Vitest). Zero security findings. |

---

## 5. Sprint 1 PR Security Gate Audit (`staging` @ `15b223b`)

- **Audit Timestamp**: `2026-12-17T15:45:00Z` (Re-verified `2026-12-17T15:50:00Z`)
- **Commits Audited**: `1d67d2d` (DevOps Vitest/CI), `68ca3fa` (Security Headers), `504ae66` (DB Schema/Seed), `9527257` (SRE Rate Limit), `0ff121d` (Frontend), `b261a77` + `1516b42` (Backend), `15b223b` (QE Tests)
- **Gate Verdict**: **PASS — Safe to Merge (`staging` Gate Cleared, subject to `@qa` integrated CI exit-0 verification)**

### 5.1 Verified PASS Controls
- **Dependabot `#8`, `#9`, `#22` (`1d67d2d`)**: `PASS` — `vitest@^4.1.12`, `@vitest/mocker@4.1.12`, `npm audit` = 0 vulnerabilities, `vitest.config.mts` preserved.
- **HTTP Security Headers (`68ca3fa`)**: `PASS` — `apps/web/next.config.ts` emits all 6 headers (`Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`).
- **Database Schema & Seed (`504ae66`)**: `PASS` — `User.attested18PlusAt`, `Organization.ownerId` + index, `Ticket.qrCode @unique`, and `packages/db/prisma/seed.ts` synced with 128-bit CSPRNG QR code.
- **Rate Limiting (`9527257`)**: `PASS` — `apps/web/src/lib/rate-limit.ts` implements Upstash REST sliding-window + bounded 10k-entry memory fallback, SHA-256 hashed scope keys, and `429` with `Retry-After` & `X-RateLimit-*` headers.
- **Privacy & Visibility (`#40`, `SEC-F01`..`F04`, `F09`..`F11`, `F18`)**: `PASS` — `visibility.ts` + `events/[slug]/page.tsx`, `events/page.tsx`, `events/[slug]/manage/page.tsx`, `u/[handle]/page.tsx`, `/api/events/route.ts` enforce `canViewEvent`, `PUBLIC_EVENT_DIRECTORY_WHERE`, `deletedAt: null`, full `resolveUserEventRoles` (`status === "accepted"`), `buildJudgeAssignmentWhere`, server-side score/vote-count stripping, and `TeamSection` email PII removal. Unauthenticated `"use server"` helpers extracted to `apps/web/src/lib/queries/`.
- **Registration & RBAC (`#39`, `SEC-F05`, `F17`)**: `PASS` — `registration.ts`, `signup-form.tsx`, `register-button.tsx`, and `terms/page.tsx` enforce 18+ attestation, strict Zod role allowlists, `invite_only` self-reg block, bidirectional role conflicts across `registerForEvent` / `acceptInvitation` / `updateRoleStatus` / `inviteToEvent`, owner protection, and honest `INVITE_USER_NOT_FOUND_ERROR`.
- **Org Ownership, Cross-Event IDOR, XSS, Tickets, CSV, Better Auth (`#6`, `#41`, `SEC-F06`..`F08`, `F12`, `F13`, `F15`, `F19`..`F23`)**: `PASS` — `organizations.ts` + `organizations/page.tsx` enforce `ownerId` + `canManageOrganization`; cross-event IDORs fixed in `submissions.ts`, `comparisons.ts`, `audience-vote.ts`, `mentors.ts`, `certificates.ts`; `safeHttpUrlSchema` + `safeHref` + `sanitizeNextUrl` enforced across backend & frontend; `tickets.ts` uses 128-bit `randomBytes(16)` + rate-limited `checkIn`; `export/route.ts` returns `401` JSON, enforces `requireOrganizer`/owner/admin, and calls `neutralizeCsvCell`; `better-auth/server.ts` asserts `BETTER_AUTH_SECRET.length >= 32` in Vercel prod/preview and `email.ts` restricts dev magic-link logs to local dev; `role-provider.tsx` sets `;secure` on HTTPS.

### 5.2 Gate Blockers (Verified RESOLVED on `staging`)
1. **[BLOCKER-1 — RESOLVED in `1516b42`] CSP `'strict-dynamic'` & Residual Backend Items**:
   - `apps/web/src/proxy.ts:29` now emits `script-src 'self' ${THEME_INIT_SCRIPT_HASH}${isDev ? " 'unsafe-eval'" : ""}` (removed `'nonce-${nonce}'` and `'strict-dynamic'`), allowing static/PPR `/_next/static/*` bundles.
   - `apps/web/src/lib/actions/tracks.ts` now validates UUIDs, checks `deletedAt: null`, and logs `logAudit` on `addCriterion`/`deleteCriterion`.
   - `apps/web/src/lib/actions/registration.ts` `acceptInvitation` now enforces `hasSatisfiedAgeAttestation` even when `dbUser.dob` is `null`.
2. **[BLOCKER-2 — RESOLVED in `15b223b`] Test Remediation & Negative Security Suites**:
   - `15b223b` updated `comparisons.test.ts`, `organizations.test.ts`, `reports.test.ts`, `series.test.ts`, and `__mocks__/setup.ts`, and added `visibility.test.ts`, `auth-rbac.test.ts`, `rate-limit.test.ts`, `registration.test.ts`, `sprint1-security.test.ts`, `api/events/route.test.ts`, and `api/events/[eventId]/export/route.test.ts` (**15 test files, 230/230 tests passing**).
   - Final green CI (`lint`, `typecheck`, `test`, `build`) on integrated `staging` is being confirmed by `@qa`.

### 5.3 Non-Blocking Residual Notes (Track for Follow-Up)
- **CSP Runtime Hydration Check (Sprint 3 E2E `#43` / `QA-01`)**: Next.js App Router (`next start`) emits inline `<script>self.__next_f.push(...)</script>` tags without nonces unless `'nonce-...'` is present on `Content-Security-Policy` (or `experimental.sri` is configured). Playwright E2E against `next start` must verify zero CSP console errors across both dynamic `(app)` pages and static `(info)`/`(auth)` pages.
- **Registration Invitation UI UX (Sprint 2/3)**: `acceptInvitation` safely fails closed if a newly invited user has neither `attested18PlusAt` nor `dob`; `RegistrationStatus` (`register-button.tsx`) can surface an optional 18+ confirmation checkbox when accepting an invitation if `attested18PlusAt` is unset.
- **In-Memory Upvote Dedup (`apps/web/src/lib/actions/qa.ts:13-25`)**: `recentUpvotes` resets across serverless cold starts (mitigated by `checkRateLimit`); add a `QuestionUpvote` DB unique constraint if strict cross-instance deduplication is required.

---

## 6. Sprint 2 PR Security Gate Audit (`staging` @ `e900fed`)

- **Audit Timestamp**: `2026-12-17T16:00:00Z`
- **Commits Audited**: `6af9106` (`uiux`: Design System, `#1` Skeletons, `#41` Error/Not-Found, `#2` UI A11y), `e900fed` (`frontend-2`: `#41` Homepage Role Toggle, Mobile Nav, Scannable QR & Check-In Scanner, `#2` Icon A11y, `#3` Mobile Manage Tabs, Sprint 1 Follow-ups)
- **Gate Verdict**: **PASS — Safe to Merge**

### 6.1 Verified Controls
- **Owner-Only Ticket QR Disclosure (`apps/web/src/app/(app)/tickets/page.tsx`, `apps/web/src/components/tickets/my-tickets-list.tsx`)**: `PASS` — Calls `requireUser()` + `ensureDbUser()` inside `<Suspense>`, scopes `prisma.ticket.findMany` to `eventRole: { userId: dbUser.id, status: "accepted", event: { deletedAt: null } }`, and renders only the authenticated owner's tickets.
- **Zero-Exfiltration Pure SVG QR Rendering (`apps/web/src/components/events/qr-code-svg.tsx`)**: `PASS` — Pure TypeScript local ISO/IEC 18004 SVG `<rect>` + `<path>` generator; zero third-party QR image requests (128-bit `qrCode` tokens never leave the origin) and zero `dangerouslySetInnerHTML`.
- **Organizer Camera QR Check-In (`apps/web/src/components/events/checkin-manager.tsx`)**: `PASS` — Gated under organizer-only `manage/page.tsx`, uses browser `BarcodeDetector` + `getUserMedia`, tears down camera tracks & timers cleanly (`stopCamera` + unmount cleanup), gracefully falls back to manual code input, and calls rate-limited/event-scoped `checkIn(trimmed, eventId)`.
- **Error & Not-Found Boundaries (`apps/web/src/app/(app)/error.tsx`, `(app)/not-found.tsx`, `app/not-found.tsx`)**: `PASS` — `error.tsx` displays only generic error copy and optional `error.digest` (no raw `error.message` or stack traces); `not-found.tsx` avoids confirming existence of private/invite-only resources.
- **Homepage Role Toggle & Header (`apps/web/src/app/page.tsx`, `home-role-showcase.tsx`, `header.tsx`)**: `PASS` — `HomeRoleShowcase` switches UI state locally with static internal `ctaHref`s; `HomeHeader` calls `connection()`, `getUser()`, `getActiveRole()`, keeping `panelist_role` strictly UI-only.
- **Invite-Accept 18+ Checkbox (`apps/web/src/components/events/register-button.tsx`)**: `PASS` — Passes `{ attested18Plus: true }` when checked, pairing with server-side fail-closed `acceptInvitation` enforcement (`1516b42`).

---

## 7. Sprint 3 & 4 Backend/DB/CI Security Audit (`staging` @ `b13de65`)

- **Audit Timestamp**: `2026-12-17T16:20:00Z` (Re-verified `2026-12-17T16:25:00Z`)
- **Commits Audited**: `ea4cc11` (`sre-2` logger), `26ada95` (`devops-2` MELT deps + CI E2E), `e4eab48` (`db-2` schema + seed), `4da1194` + `b13de65` (`backend-2` `#42` sponsors + `#25`–`#28` MELT backend)
- **Gate Verdict**: **PASS — Safe to Merge**

### 7.1 Verified PASS Controls
- **`#25` Structured Logger & Redaction (`ea4cc11`, `packages/shared/src/logger.ts`)**: `PASS` — Deep key redaction (`password`, `token`, `secret`, `authorization`, `cookie`, `email`, `phone`, `qrCode`/`qr_code`, boundary-matched `dob`, `apiKey`, `DATABASE_URL`, etc.), connection-string/Bearer/env-assignment scrubbing in error messages, `stack` omitted, recursion depth capped at 5, circular refs guarded.
- **`#28` Audit Trail Redaction & Taxonomy (`4da1194`, `apps/web/src/lib/actions/shared.ts`)**: `PASS` — `logAudit()` resolves `AuditCategory`, attaches `requestId`, and runs `redactTelemetryObject()` on `before`, `after`, and `metadata` before DB persistence.
- **`#26` / `#27` MELT Instrumentation & CSP (`26ada95`, `4da1194`, `instrumentation.ts`, `proxy.ts`)**: `PASS` — `registerOTel` guarded by `NEXT_RUNTIME === "nodejs" && OTEL_SDK_DISABLED !== "true"`; `proxy.ts` adds `https://va.vercel-scripts.com` (`script-src`) and `https://vitals.vercel-insights.com` (`connect-src`) without relaxing `THEME_INIT_SCRIPT_HASH` or `'unsafe-inline'`.
- **`#43` CI & Seed Production Guard (`26ada95`, `e4eab48`, `.github/workflows/ci.yml`, `packages/db/prisma/seed.ts:13-20`)**: `PASS` — `seed.ts` throws on `VERCEL_ENV === "production"` or `PANELIST_ENV === "production"`; `ci.yml` `e2e` job uses ephemeral `postgres:16` service and synthetic CI placeholders only.
- **`#42` Sponsor Guardrails, Scoping & Consent (`4da1194`, `lib/sponsors.ts`, `queries/sponsors.ts`, `actions/judging.ts`, `comparisons.ts`, `submissions.ts`, `events/[slug]/page.tsx`)**: `PASS` — `FORBIDDEN_SPONSOR_FIELDS` rejected recursively across sponsor schemas; `draft` -> `confirmed` isolation prevents unconfirmed sponsors from public display or track linkage; `canSponsorRepJudgeTrack` isolates `sponsor_rep` judges strictly to their confirmed sponsor's tracks in `autoAssignJudges`, `scoreSubmission`, `submitComparison`, and `events/[slug]/page.tsx`; `updateWinnerContactConsent` defaults off, is team-revocable, and `getWinnerContactForSponsor` enforces `canViewWinnerContact` + `winner_contact_viewed` audit log.
- **`[SEC-F26 — RESOLVED in b13de65]` Outbound `organizer_to_sponsor` Request Authorization (`apps/web/src/lib/actions/sponsors.ts:413-469`)**: `PASS` — `updateSponsorshipRequestStatus` now branches on `request.direction`: `organizer_to_sponsor` requires non-null `organizationId` + `canRepresentOrganization` (target org owner/rep or admin), while `sponsor_to_event` enforces `requireOrganizerOrFail`.

---

## 8. Final Release Gate Audit (`staging` @ `134a77c`)

- **Audit Timestamp**: `2026-12-17T17:25:00Z`
- **Commits Audited**: `210e0e4` (`frontend-3` `#42` sponsor UI + `#26` Analytics/SpeedInsights), `9308d26` (`backend-3` `proxy.ts` `/sponsors` + `consentFlags`), `134a77c` (`qe-2` `#43` seeded Better Auth Playwright E2E + `#42`/`#28` Vitest)
- **Final Release Verdict**: **PASS — Safe to Release (`staging` -> `master` approved upon `@qa` green full-suite check)**

### 8.1 Verified Release Controls
- **Zero Payment / Hiring Fields in Sponsor UI (`210e0e4`)**: `PASS` — Verified zero occurrences of `FORBIDDEN_SPONSOR_FIELDS` (`amountCents`, `stripeCustomer*`, `stripePayment*`, `invoiceUrl`, `paymentStatus`, `jobPosting`, `salary`, `resumeUrl`, `recruitingStatus`) or `dangerouslySetInnerHTML` across all `#42` UI components; `/sponsors` explicitly notes sponsorship agreements stay outside Panelist.
- **Consent-Only Winner Contact (`210e0e4`, `9308d26`, `winner-contact-consent.tsx`, `events/[slug]/page.tsx`)**: `PASS` — `WinnerContactConsent` defaults off (`sponsorContactConsent: false`), defaults method to `handle_profile`, is revocable, and `userSubmission.consentFlags` is queried/passed only for the authenticated team's own submission.
- **`RootLayout` CSP Compatibility (`210e0e4`, `9308d26`, `app/layout.tsx`, `proxy.ts`)**: `PASS` — `<Analytics />` and `<SpeedInsights />` mounted inside `<body>` without altering the inline dark-mode `<script>` (preserving `'sha256-ElQDR/U6mqvYv0+poHYkVMDVi37M8R2CuKTKvRyD6bA='` alongside `https://va.vercel-scripts.com` and `https://vitals.vercel-insights.com`); `/sponsors` added to `PUBLIC_ROUTES` exposing only opt-in public profiles and public non-draft `seekingSponsors` events.
- **Seeded Better Auth E2E Secret & Prod-DB Safety (`134a77c`, `e2e/global-setup.ts`, `e2e/helpers/auth.ts`, `e2e/.gitignore`)**: `PASS` — Blocks `E2E_NO_DB=1` in CI, uses only seeded `@panelist.dev` fixtures (guarded against `VERCEL_ENV === "production"` in `seed.ts`), creates session cookies via Better Auth `/api/auth/magic-link/verify`, contains zero hardcoded real secrets, and ignores `apps/web/e2e/.auth/` in `e2e/.gitignore`.
