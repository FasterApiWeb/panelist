# Panelist Security Controls Specification (Sprint 1)

- **Document Owner**: Security Officer (`security`)
- **Last Updated**: 2026-12-17
- **Target Branch**: `staging`
- **Governing Issues**: Track B Security, Issues `#6`, `#39`, `#40`, `#41`, Dependabot `#8`, `#9`, `#22`

This specification defines the mandatory technical controls that Backend, Frontend, DB, SRE, and DevOps PRs MUST implement in Sprint 1. Any deviation requires explicit sign-off from `security`.

---

## 1. HTTP Security Headers, CSP & CORS Policy

### 1.1 Baseline Security Headers (`apps/web/next.config.ts`)
Add an `async headers()` configuration in `apps/web/next.config.ts` applied to `source: "/(.*)"`:

| Header | Required Value | Purpose |
| --- | --- | --- |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` | Enforce HTTPS (production / Vercel TLS) |
| `X-Frame-Options` | `DENY` | Prevent clickjacking (paired with CSP `frame-ancestors 'none'`) |
| `X-Content-Type-Options` | `nosniff` | Prevent MIME-type sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Prevent leaking private event slugs / tokens in external `Referer` headers |
| `Permissions-Policy` | `camera=(self), microphone=(), geolocation=(), browsing-topics=()` | Restrict sensitive browser APIs (`camera=(self)` allows future QR scanner in `#41`; otherwise `()`) |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` | Isolate browsing context while allowing Google/GitHub OAuth popups/redirects |

### 1.2 Content Security Policy (CSP)
Apply CSP in `apps/web/src/proxy.ts` (per-request nonce) or `next.config.ts` (with hash for the theme script):

- **Theme Inline Script Remediation**: `apps/web/src/app/layout.tsx:33-37` currently uses an inline `<script dangerouslySetInnerHTML>` for dark mode (`try{if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch{}`).
  - **Preferred**: Generate a cryptographic per-request `nonce` (`crypto.randomUUID()` / `crypto.randomBytes(16).toString("base64")`) in `apps/web/src/proxy.ts`, pass it via `x-nonce` request header, read it in `RootLayout` (`nonce={nonce}`), and emit `script-src 'self' 'nonce-<nonce>' 'strict-dynamic'`.
  - **Acceptable Alternative** (if PPR static shell prevents per-request nonce in `RootLayout`): Compute the exact SHA-256 hash of the static theme snippet and use `'sha256-<hash>'` — **NEVER** use `'unsafe-inline'` in `script-src`.
- **Required Directives**:
  ```text
  default-src 'self';
  script-src 'self' 'nonce-<NONCE>' 'strict-dynamic';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob: https://avatars.githubusercontent.com https://lh3.googleusercontent.com;
  font-src 'self' data:;
  connect-src 'self' https://accounts.google.com https://github.com;
  frame-ancestors 'none';
  base-uri 'self';
  form-action 'self' https://accounts.google.com https://github.com;
  object-src 'none';
  upgrade-insecure-requests;
  ```
  - Note: In `development` (`NODE_ENV !== "production"`), `'unsafe-eval'` may be appended to `script-src` only for Next.js React Refresh / Turbopack dev tooling; NEVER in production/staging builds.

### 1.3 CORS & Origin Policy
- **Default**: Same-origin only (`Access-Control-Allow-Origin` MUST NOT be `*` on authenticated, export, or mutation routes).
- **Public Read API** (`GET /api/events`): May omit CORS headers (same-origin) or explicitly restrict if cross-origin consumption is required; never return `Access-Control-Allow-Credentials: true` with wildcard origins.
- **Better Auth `trustedOrigins`** (`apps/web/src/lib/better-auth/server.ts:18-23`): Keep restricted to `appUrl()` and verified Vercel deployment hosts (`VERCEL_BRANCH_URL`, `VERCEL_URL`). Reject arbitrary `Origin` / `Host` header reflection.

---

## 2. Rate Limiting Policy (`#6`, `SEC-05`)

Because Panelist deploys to serverless Vercel functions, an in-memory `Map` alone resets across cold starts and instances.
- **Required Architecture**: Implement a shared rate-limiter interface (`checkRateLimit(key, policy)`):
  - **Production / Staging**: Upstash Redis (`@upstash/ratelimit` + `@upstash/redis` via `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`) OR PostgreSQL sliding-window / token-bucket table fallback when Redis env vars are absent.
  - **Local / Unit Tests**: Deterministic in-memory sliding-window adapter implementing the identical interface.
- **IP Extraction**: Extract client IP from `x-forwarded-for` (first untrusted hop / `x-real-ip` on Vercel), hashed or prefixed by route bucket. Never trust spoofable client headers outside Vercel's edge proxy.

### 2.1 Mandatory Rate-Limit Tiers

| Endpoint / Action | Key Scope | Limit | Window | Response on Exceed |
| --- | --- | --- | --- | --- |
| `POST /api/auth/*` (magic link, sign-in) | `ip` + normalized `email` | 5 req | 15 min | HTTP `429` + `Retry-After` |
| `GET /api/handle-check` | `ip` | 30 req | 1 min | HTTP `429` + `Retry-After` |
| `GET /api/events` | `ip` | 60 req | 1 min | HTTP `429` + `Retry-After` |
| `GET /api/events/[eventId]/export` | `userId` + `eventId` | 10 req | 5 min | HTTP `429` + `Retry-After` |
| `submitSponsorshipRequest` | `ip` + `eventId` | 3 req | 1 hour | `{ error: "Too many requests. Try again later." }` |
| `checkIn` (Ticket QR verification) | `userId` + `eventId` | 60 req (burst 20/10s) | 1 min | `{ error: "Check-in rate limit exceeded" }` |
| `registerForEvent` / `castVote` / `upvoteQuestion` / `submitReport` | `userId` | 20 req | 1 min | `{ error: "Too many requests. Try again later." }` |

- All HTTP `429` responses from Route Handlers MUST include:
  - `Retry-After: <seconds>`
  - `X-RateLimit-Limit: <limit>`
  - `X-RateLimit-Remaining: 0`
  - `X-RateLimit-Reset: <unix-epoch-seconds>`

---

## 3. Safe Redirect & URL Validation Rules (`#41`, `SEC-05`)

### 3.1 Safe `next` Redirect Helper (`sanitizeNextUrl`)
All redirect targets (`proxy.ts` -> `/login?next=...`, `LoginForm` / `SignupForm` `callbackURL`, `requireUser()`) MUST pass through a shared pure helper `sanitizeNextUrl(raw: string | null | undefined, fallback = "/dashboard"): string`:

1. If `!raw` or `typeof raw !== "string"`, return `fallback`.
2. Trim whitespace; reject if length > `2048` or contains ASCII control characters (`[\x00-\x1f\x7f]`).
3. **Reject** any value containing backslashes (`\`), scheme prefixes (`:` before first `/`, e.g., `https:`, `javascript:`, `data:`, `vbscript:`), or protocol-relative prefixes (`//`, `/\`, `\/`).
4. **Decode loop guard**: Decode percent-encoding once (`decodeURIComponent` in `try/catch`); reject if decoded string starts with `//`, `/\`, or contains a scheme or newline/CRLF (`\r`, `\n`).
5. **Strict allowlist**: Accept ONLY paths starting with a single `/` followed by end-of-string or a non-`/` non-`\` character (`/^\/(?:$|[^/\\])/`), and validate `new URL(raw, "https://panelist.local").origin === "https://panelist.local"`.
6. **Prevent auth loops**: Do not redirect `next` back to `/login` or `/signup` (fallback to `"/dashboard"`).

### 3.2 External Link Validation (`safeHttpUrlSchema`)
Replace bare `z.string().url()` in `apps/web/src/lib/validation.ts` (`zoomLink`, `repoUrl`, `demoUrl`, `videoUrl`, `profile.links.*`) with a strict HTTP(S) schema:
- Parse with `new URL(val)` and require `url.protocol === "https:" || url.protocol === "http:"` (reject `javascript:`, `data:`, `vbscript:`, `file:`).
- At render time (`u/[handle]/page.tsx`, `events/[slug]/page.tsx`, `submission-form.tsx`, `scoring-panel.tsx`), pass stored URLs through `safeHref(url)` returning `null` if non-HTTP(S), and always keep `rel="noopener noreferrer"`.

---

## 4. RBAC, Visibility & Privacy Matrix (`#39`, `#40`, `#6`)

### 4.1 Event Visibility Predicate (`canViewEvent`)
Implement a single shared server predicate `canViewEvent(event, viewer)`:
- Inputs:
  - `event`: `{ id, ownerId, status, visibility, deletedAt }`
  - `viewer`: `{ id: string; isAdmin: boolean } | null` + viewer's `EventRole[]` for `event.id`
- Rules (evaluated in order):
  1. **Soft-deleted (`event.deletedAt !== null`)**: Return `false` for everyone except `viewer?.isAdmin === true` (and `/admin` restore flows only — NEVER visible on `/events`, `/events/[slug]`, `/events/[slug]/manage`, `/api/events`, or `/u/[handle]`).
  2. **Draft (`event.status === "draft"`)**: Return `true` ONLY if `viewer` is `event.ownerId`, holds an `accepted` `organizer` or `co_organizer` role on `event.id`, or `viewer.isAdmin === true`. Return `false` for all other users (including participants/judges/public).
  3. **Invite-only (`event.visibility === "invite_only"`)**: Return `true` ONLY if `viewer` is `event.ownerId`, `viewer.isAdmin === true`, OR holds an `EventRole` on `event.id` with `status` in `["accepted", "invited"]`. Return `false` for unauthenticated visitors, unrelated users, and `rejected` users.
  4. **Public non-draft (`event.visibility === "public" && event.status !== "draft"`)**: Return `true`.

- **Public List Queries** (`apps/web/src/app/(app)/events/page.tsx`, `apps/web/src/app/api/events/route.ts`, `apps/web/src/app/(app)/u/[handle]/page.tsx`):
  - MUST filter `{ deletedAt: null, visibility: "public", status: { not: "draft" } }` (and exclude `cancelled` if desired by product spec, never `draft`).

### 4.2 Multi-Role Resolution (`resolveEventRoles`)
Fix `userRoles[0]` flattening (`events/[slug]/page.tsx:63`):
- Fetch ALL `EventRole` rows for `(eventId, userId)`.
- Compute boolean flags over **the full array** with **mandatory `status === "accepted"`** checks:
  - `isOwner = event.ownerId === user.id`
  - `isOrganizer = isOwner || roles.some(r => (r.role === "organizer" || r.role === "co_organizer") && r.status === "accepted")`
  - `isJudge = roles.some(r => r.role === "judge" && r.status === "accepted")`
  - `isParticipant = roles.some(r => r.role === "participant" && r.status === "accepted")`
  - `isMentor = roles.some(r => r.role === "mentor" && r.status === "accepted")`
  - `isSpeaker = roles.some(r => r.role === "speaker" && r.status === "accepted")`
  - `pendingInvites = roles.filter(r => r.status === "invited")`

### 4.3 Full Role Permissions Matrix (Per Event)

| Capability | Unauth | Participant | Judge | Mentor | Speaker | Sponsor-Rep | Co-Organizer | Organizer / Owner | Admin |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| View public non-draft event | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| View `draft` event | No | No | No | No | No | No | Yes (acc.) | Yes | Yes |
| View `invite_only` event | No | Yes (inv/acc) | Yes (inv/acc) | Yes (inv/acc) | Yes (inv/acc) | No | Yes (acc.) | Yes | Yes |
| View `zoomLink` / `parkingInfo` | No | Yes (acc.) | Yes (acc.) | Yes (acc.) | Yes (acc.) | No | Yes (acc.) | Yes | Yes |
| Self-register (`registerForEvent`) | No | Public `open`/`live` only (`["participant","judge","mentor","speaker"]`) + 18+ | — | — | — | — | — | — | — |
| Manage teams / create submission | No | Own team only | No | No | No | No | View only | View only | — |
| Score / compare assigned submissions | No | No | Assigned in **same event** (`judging`) | No | No | No | No (view progress) | No (view progress) | — |
| View unpublished scores & `privateNote` | No | **No** | Own assignment only | **No** | **No** | **No** | Yes (acc.) | Yes | — |
| View participant emails | No | **No** (never!) | **No** | **No** | **No** | Consent-only winner (#42) | Event roles (manage) | Event roles / CSV export | Yes (`/admin`) |
| Manage event (`/manage`, tracks, judging, tickets, certs, CSV) | No | No | No | No | No | No | Yes (except owner demotion) | Yes | — |
| Soft-delete draft event (`deleteEvent`) | No | No | No | No | No | No | **No** | `ownerId` only | Yes |
| Restore deleted event / Resolve reports | No | No | No | No | No | No | No | No | `dbUser.isAdmin` only |

### 4.4 Registration Integrity & Conflict Matrix (`#39`)
1. **Strict Role Allowlist (Runtime Zod)**:
   - `registerForEvent` MUST validate `role` against `z.enum(["participant", "judge", "mentor", "speaker"])`. Reject `"organizer"`, `"co_organizer"`, `"volunteer"`, or any unknown string.
   - `inviteToEvent` MUST validate `role` against `z.enum(["judge", "mentor", "co_organizer", "speaker"])` and validate `email` with `z.string().email()`.
2. **Invite-Only Enforcement**:
   - `registerForEvent` MUST reject self-registration if `event.visibility === "invite_only"` (`403` / `{ error: "This event is invite-only" }`).
3. **18+ Attestation & Terms Alignment**:
   - Update `apps/web/src/app/(info)/terms/page.tsx:37-38` from `"at least 13 years old"` to `"at least 18 years old"` to match `signup-form.tsx:106` and `Event.minAge @default(18)`.
   - Require `attested18Plus: z.literal(true)` on registration (and `signup` / user `dob` or attestation field persisted) — reject missing or `false` values server-side.
4. **Bidirectional Role Conflict Matrix (Same Event)**:
   - Define incompatible role pairs for any role with `status` in `["accepted", "applied", "invited", "waitlisted"]`:
     - `participant` conflicts with: `organizer`, `co_organizer`, `judge`, `mentor` (**bidirectional**: cannot register as judge/mentor if already participant, AND cannot register as participant if already judge/mentor/organizer/co_organizer).
     - `organizer` / `co_organizer` conflicts with: `participant`, `judge` (organizers manage scoring and overrides; prevent self-judging unless explicitly permitted — default block `judge` + `organizer` conflict or document explicit exemption; MUST block `participant`).
   - Enforce the identical conflict matrix in **`registerForEvent`**, **`acceptInvitation`**, AND **`inviteToEvent`**.
5. **Owner Protection**:
   - `updateRoleStatus`: Reject modifying (`rejected`) the role of `event.ownerId` or modifying an `organizer` role by a `co_organizer`.
   - `withdrawRegistration`: Reject if `eventRole.userId === event.ownerId && eventRole.role === "organizer"`.
6. **Honest Invites (`registration.ts:285-299`)**:
   - If `targetUser` does not exist for `email`, `inviteToEvent` MUST NOT return `{ success: true }` silently without action. Either:
     - Return `{ error: "No Panelist account found for that email" }`, OR
     - Persist a pending `EventInvitation` token record and send an invite email via Resend.

### 4.5 Payload Stripping & Judge Scoping (`#40`)
- **Judge Assignment Scoping**: `events/[slug]/page.tsx:165` MUST include `submission: { eventId: event.id }` (and `track: { eventId: event.id }`) in `prisma.assignment.findMany`.
- **PII Stripping**:
  - Remove `email` from `teamsPromise` and `userTeamPromise` in `events/[slug]/page.tsx:92, 141` and `TeamSection` (`team-section.tsx:24, 91`). Display `name` / `displayName` / `@handle` only.
  - Only fetch `teamsPromise`, `questionsPromise`, `mentorRequests`, `votingSubmissions`, `eventResults` when `canViewEvent` and role gates pass.
  - Strip `raw`, `normalized`, `overrideReason` from `Leaderboard` and `voteCount` from `AudienceVoting` on the server before passing props when `!showScores` / `!showResults` (do not send hidden numbers to the client and merely hide them with CSS/JSX).

### 4.6 Organization Ownership (`#6`, `SEC-05`)
- Add `ownerId String @map("owner_id") @db.Uuid` (referencing `User`) to `Organization` in `packages/db/prisma/schema.prisma`.
- `createOrganization` sets `ownerId: dbUser.id`.
- `updateOrganization` and `deleteOrganization` MUST verify `org.ownerId === dbUser.id || dbUser.isAdmin`.
- `organizations/page.tsx` and `listOrganizations` MUST filter to organizations owned by `dbUser.id` (unless `isAdmin`) or return only public non-mutable org directory fields without edit/delete controls for non-owners.

---

## 5. Input Validation, Cross-Event IDOR & CSV Neutralization

### 5.1 Mandatory Server Action & API Input Validation
- **API Query Params (`GET /api/events`)**:
  ```ts
  const eventsQuerySchema = z.object({
    type: z.enum(["hackathon", "conference", "competition"]).optional(),
    status: z.enum(["open", "live", "grace_time", "submissions_closed", "judging", "results", "certificates", "paused", "cancelled"]).optional(), // excludes "draft"
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).max(10000).default(0),
  });
  ```
  Return HTTP `400` on validation failure (never pass raw strings or `NaN` to Prisma).
- **Server Action Hardening**:
  - `updateSubmission` (`submissions.ts:88`): Validate all fields with `submissionSchema` (partial or full with `safeHttpUrlSchema`), reject empty/invalid URLs.
  - Validate UUIDs (`z.string().uuid()`) on IDs accepted from clients (`submitReport`, `registerForEvent`, `submitComparison`, etc.).
  - Validate enum inputs at runtime (`updateTalkStatus`, `submitTalk`, `updateSponsorshipRequestStatus`, `issueCertificate`, `createTimer` `durationMinutes > 0`).
  - Move `getComparisonPair`, `getUserCertificates`, and `listOrganizations` out of `"use server"` modules (or enforce `requireUser()` + object-level authz if client-invoked).

### 5.2 Parent-Event ID Binding (Zero Cross-Event IDOR)
Every mutation accepting child entity IDs MUST verify parent `eventId` alignment in the DB:
1. `createSubmission` (`submissions.ts`): Verify `prisma.track.count({ where: { id: { in: trackIds }, eventId } }) === uniqueTrackIds.length`.
2. `submitComparison` (`comparisons.ts`): Verify BOTH `winnerId` and `loserId` exist in `Submission` with `eventId: track.eventId`, `stage: { in: ["submitted", "shortlisted", "finalist"] }`, and `submissionTracks: { some: { trackId: data.trackId } }`.
3. `castVote` (`audience-vote.ts`): Verify `event` has `deletedAt: null`, `submission` has `eventId` matching `eventId` and `stage: { in: ["submitted", "shortlisted", "finalist"] }`, and derive `revalidatePath` slug from DB `event.slug` (never caller-supplied `slug`).
4. `requestMentor` (`mentors.ts`): Verify `team.eventId === eventId`.
5. `issueCertificate` (`certificates.ts`): Verify `userId` holds an `EventRole` on `eventId`, and if `trackId` is supplied, `track.eventId === eventId`.

### 5.3 CSV Formula Injection Neutralization (`api/events/[eventId]/export/route.ts`)
Update `csvEscape(value: string)` to neutralize spreadsheet formula triggers (`CWE-1236`):
1. Normalize `String(value ?? "")`.
2. If the trimmed or raw string starts with `=`, `+`, `-`, `@`, `\t` (`0x09`), or `\r` (`0x0D`) — i.e., `/^[\t\r ]*[=+\-@]|^[\t\r]/` — prefix with a single quote `'`: `const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;` (or check after stripping leading spaces so `" =1+1"` is also neutralized: `/^\s*[=+\-@\t\r]/`).
3. Apply RFC 4180 quoting if `safe` contains `,`, `"`, `\n`, or `\r`: `"${safe.replace(/"/g, '""')}"`.
4. Also fix `export/route.ts`:
   - Return `NextResponse.json({ error: "Unauthorized" }, { status: 401 })` when `!getUser()` (instead of `requireUser()` redirect).
   - Authorize `organizer` OR `co_organizer` (`status: "accepted"`), `event.ownerId`, or `dbUser.isAdmin`.
   - Sanitize `filename` in `Content-Disposition` (`event.slug.replace(/[^a-z0-9-]/gi, "-")`).

---

## 6. Ticket & Certificate Token Security (`#41`, `SEC-05`)

1. **Token Entropy (`>= 128-bit`)**:
   - Replace `PNL-${randomUUID().slice(0, 8).toUpperCase()}` (`tickets.ts:31, 79`, 32 bits) with:
     ```ts
     import { randomBytes } from "crypto";
     const qrCode = `PNL-${randomBytes(16).toString("hex").toUpperCase()}`; // 128 bits entropy
     ```
2. **Database Uniqueness**:
   - Add `@unique` to `Ticket.qrCode` in `packages/db/prisma/schema.prisma:724`.
3. **Owner-Only Disclosure**:
   - Ticket `qrCode` MUST ONLY be returned/rendered to:
     - The ticket's owning user (`eventRole.userId === dbUser.id`), OR
     - An accepted `organizer` / `co_organizer` of that event in the check-in management view.
   - Never expose `qrCode` on public `/events/[slug]`, `/u/[handle]`, or in `/api/events/[eventId]/export`.
4. **Check-in Authorization & Throttling**:
   - Require `requireOrganizerOrFail(eventId, dbUser.id)` (plus `event.deletedAt === null`).
   - Enforce `ticket.eventRole.eventId === eventId`.
   - Apply rate limiting (`60 req / min`, burst `20 / 10s`) to prevent brute-force scanning.

---

## 7. Better Auth, Session, Cookie & Secret Hygiene

1. **Secret Strength & Fail-Closed Production Check**:
   - In `apps/web/src/lib/better-auth/server.ts`, when `process.env.NODE_ENV === "production"` and `process.env.VERCEL_ENV` is `"production"` or `"preview"` (at runtime, NOT during `next build` static analysis), assert `BETTER_AUTH_SECRET` is set and `>= 32` characters.
2. **Cookie & Session Attributes**:
   - Ensure Better Auth cookies use `HttpOnly`, `SameSite=Lax`, and `Secure` in HTTPS environments (Better Auth defaults `useSecureCookies` when `baseURL` is `https://...`; verify `BETTER_AUTH_URL` / `appUrl()` is `https://` in staging/prod).
   - `panelist_role` cookie (`role-provider.tsx:41`): Add `;secure` when `window.location.protocol === "https:"`, and keep strictly UI-only.
3. **OAuth Account Linking Safety**:
   - `better-auth/server.ts:48`: `accountLinking: { enabled: true, trustedProviders: ["google", "github"] }` relies on provider email verification. Ensure Google/GitHub providers only link when the provider asserts verified email (Better Auth verifies `emailVerified` by default for trustedProviders; verify in unit/integration test).
4. **Magic Link Logging**:
   - `better-auth/email.ts:8-11`: Restrict magic-link URL console logging strictly to `process.env.NODE_ENV === "development"` AND `!process.env.VERCEL`. Never log magic-link tokens in preview, staging, or production.
5. **Secrets & Environment Hygiene**:
   - Never commit `.env.local`, `packages/db/.env`, `Panelist_PRD.md`, or real credentials.
   - Never expose `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, or OAuth client secrets via `NEXT_PUBLIC_*`, error messages, or build logs.
   - CI builds (`ci.yml`) MUST use synthetic placeholder env vars only (never production/staging secrets).
