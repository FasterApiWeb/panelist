# Panelist Threat Model (STRIDE & OWASP)

- **Document Owner**: Security Officer (`security`)
- **Last Updated**: 2026-12-17
- **Branch / Scope**: `staging` — Panelist monorepo (`apps/web`, `packages/db`, `packages/shared`)
- **Stack**: Next.js 16 (`cacheComponents: true` / PPR), React 19, Better Auth (`~1.7.16`), Prisma (`^6.19.3`) + Neon PostgreSQL (no RLS), Tailwind/shadcn (Base UI), Vercel hosting, Resend email, Google & GitHub OAuth.

---

## 1. System Overview & High-Value Assets

Panelist is a multi-tenant event platform supporting hackathons, conferences, and competitions. Because Neon PostgreSQL runs **without Row-Level Security (RLS)**, application-layer authorization in Next.js Server Components, Server Actions (`apps/web/src/lib/actions/*`), and Route Handlers (`apps/web/src/app/api/*`) is the **sole enforcement boundary** protecting tenant isolation and sensitive assets.

### Crown-Jewel Assets

| Asset ID | Asset | Confidentiality / Integrity Impact |
| --- | --- | --- |
| **A-01** | **Auth Sessions, Magic Links & OAuth Tokens** (`sessions`, `accounts`, `verifications`, `BETTER_AUTH_SECRET`) | Full account takeover, admin/organizer impersonation |
| **A-02** | **Hidden Events & Sensitive Event Metadata** (`draft`, `invite_only`, `deletedAt != null`, `zoomLink`, `parkingInfo`) | Unauthorized entry to private meetings, premature leak of unlaunched events |
| **A-03** | **Judging Integrity** (`assignments`, `scores`, `feedbacks.privateNote`, `comparisons`, `results`, `appeals`) | Score tampering, private judge note leaks, cross-event assignment leaks, rigged winners |
| **A-04** | **User PII & Contact Data** (`users.email`, `users.dob`, `users.phone`, `sponsorship_requests.contact`) | Mass email harvesting, minor/age compliance violations, spam/phishing |
| **A-05** | **Tickets & Certificates** (`tickets.qrCode`, `certificates`) | Ticket forgery/enumeration, gate crash check-in, credential falsification |
| **A-06** | **Organizations & Sponsorships** (`organizations`, `sponsors`, `sponsorship_requests`) | Impersonation/hijacking of verified sponsor orgs, spam flooding |
| **A-07** | **Audit Logs** (`audit_logs`) | Repudiation, forensic blind spots during incidents |

---

## 2. Trust Boundaries & Data Flow

```text
+-------------------------------------------------------------------------+
| TB-1: Untrusted Internet / Browser                                      |
|  - Unauthenticated visitors, attackers, bots                            |
|  - Client React state, localStorage ("theme"), UI cookie "panelist_role"|
+------------------------------------+------------------------------------+
                                     | HTTPS (TLS)
                                     v
+-------------------------------------------------------------------------+
| TB-2: Edge / Request Gate (apps/web/src/proxy.ts + next.config.ts)      |
|  - Optimistic session cookie check ONLY (getSessionCookie)              |
|  - Security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy)       |
|  - Rate limiting boundary (per-IP / per-session)                        |
+------------------------------------+------------------------------------+
                                     |
          +--------------------------+--------------------------+
          v                                                     v
+-----------------------------------+     +-------------------------------+
| TB-3A: Next.js App & Server       |     | TB-3B: Route Handlers         |
| Actions (RSC + "use server")      |     | (/api/events, /api/handle-    |
| - getUser() / requireUser()       |     |  check, /api/events/*/export, |
| - Zod validation + RBAC + IDOR    |     |  /api/auth/[...path])         |
| - Serialized RSC props (NO PII!)  |     |                               |
+-----------------+-----------------+     +---------------+---------------+
                  |                                       |
                  +-------------------+-------------------+
                                      |
                                      v
+-------------------------------------------------------------------------+
| TB-4: Better Auth + Prisma Data Layer                                   |
|  - apps/web/src/lib/better-auth/server.ts (OAuth, magic link, sessions) |
|  - packages/db/src/index.ts (Prisma Client over SSL to Neon pooler)     |
|  - NO PostgreSQL RLS: every query MUST enforce tenant & role filters    |
+------------------------------------+------------------------------------+
                                     |
          +--------------------------+--------------------------+
          v                          v                          v
+--------------------+    +--------------------+    +---------------------+
| Neon PostgreSQL    |    | Resend Email API   |    | Google / GitHub     |
| (DATABASE_URL)     |    | (RESEND_API_KEY)   |    | OAuth & GitHub API  |
+--------------------+    +--------------------+    +---------------------+
```

### Critical Trust Boundary Rules
1. **TB-1 -> TB-2**: `panelist_role` cookie (`src/components/layout/role-provider.tsx`) and `adminEnabled` client React state are **strictly UI presentation preferences** and MUST NEVER grant server-side permissions.
2. **TB-2 (`proxy.ts`)**: `getSessionCookie(request)` only verifies cookie presence, not cryptographic validity or DB expiration (`apps/web/src/proxy.ts:24-28`). Every protected Server Component, Server Action, and API Route MUST verify session state via `getUser()` / `requireUser()`.
3. **TB-3A (`"use server"` exports)**: Every exported function in a `"use server"` file is a **publicly reachable HTTP POST endpoint**. Helper functions (`logAudit`, `sendNotification`, `getComparisonPair`, `getUserCertificates`, `listOrganizations`) MUST NOT live in `"use server"` modules or MUST enforce full authentication and authorization.
4. **TB-3A (RSC Serialization)**: Props passed from Server Components (`events/[slug]/page.tsx`, `events/[slug]/manage/page.tsx`) to `"use client"` components are serialized in HTML/RSC flight payloads and readable in browser DevTools. Strip all unauthorized PII (`email`), `privateNote`, unpublished scores, and cross-event records on the server before passing props.
5. **TB-4 (Neon without RLS)**: Every Prisma query must explicitly bind `deletedAt: null`, `eventId`, visibility/status predicates, and ownership/role predicates.

---

## 3. Actor Personas & Privilege Model

| Actor | Authentication & Scope | Intended Capabilities | Prohibited Actions / Abuse Vectors |
| --- | --- | --- | --- |
| **1. Unauthenticated Visitor** | Anonymous (no session) | View public non-draft non-deleted events (`/events`, `/api/events`), public user profiles (`/u/[handle]` excluding private profiles & private events), info pages, auth flows. | View `draft`, `invite_only`, or `deletedAt != null` events; view `zoomLink`; enumerate handles/emails; spam sponsorship requests; call unauthenticated helper server actions. |
| **2. Participant** | Authenticated + accepted `participant` role on Event E | Join/leave/manage own team (if captain), submit/edit team project during `live`/`grace_time`, cast 1 audience vote, request mentor for own team, submit Q&A, file appeal on own team's result, view own ticket. | Self-register on `invite_only` events; inject `organizer`/`judge` roles; view other participants' emails; vote/submit/request mentor across events (IDOR); view unpublished scores or `privateNote`. |
| **3. Judge** | Authenticated + accepted `judge` role on Event E | View assigned submissions for Event E only, submit rubric scores and feedback during `judging`, submit pairwise comparisons for Event E tracks, view Event E results. | View judging assignments from Event F while viewing Event E; submit comparisons for Event F submissions; judge while also a `participant` in the same event; access organizer management controls. |
| **4. Mentor** | Authenticated + accepted `mentor` role on Event E | View mentor queue for Event E, claim and complete mentor requests for Event E, answer Q&A in Event E. | Register as `participant` in Event E (role conflict); access judge scores or organizer settings; claim requests from Event F. |
| **5. Speaker** | Authenticated + accepted `speaker` role on Event E | Submit/manage own talks for Event E (conferences), participate in Q&A. | Approve/reject own talks, schedule talks, or delete another speaker's talk; access judging/organizer controls. |
| **6. Sponsor Representative** | Authenticated (org owner/member + `Sponsor` link) | Manage owned `Organization` profile; submit/track sponsorship requests for public events; access opt-in winner contact only when explicit winner consent flag is active (Sprint 3 `#42`). | Edit/delete organizations owned by other users; harvest participant/winner emails without explicit revocable consent; spam sponsorship requests on draft/invite-only events. |
| **7. Co-Organizer** | Authenticated + accepted `co_organizer` role on Event E | Manage tracks, rubrics, people (except owner), announcements, timers, check-in, certificates, judging assignment/finalization, appeals, talks, sponsors on Event E. | Delete Event E (`ownerId` / admin only); demote, reject, or remove Event E's `ownerId` / primary `organizer`; manage Event F without a role on Event F. |
| **8. Organizer (Event Owner)** | Authenticated + `event.ownerId` / accepted `organizer` on Event E | Full lifecycle control of Event E (create, publish, transition status, duplicate, soft-delete in `draft`, manage all roles, export CSVs, manage series). | Access or mutate Event F; restore soft-deleted events (admin-only); bypass `VALID_STATUS_TRANSITIONS` or score bounds. |
| **9. Platform Admin** | Authenticated + `users.isAdmin === true` | View `/admin`, restore soft-deleted events (`restoreEvent`), resolve moderation `reports`, moderate platform-wide abuse. | Bypass audit logging; ship admin features gated only on client `adminEnabled` toggle rather than server `dbUser.isAdmin`. |

---

## 4. STRIDE Threat Matrix (Mapped to Panelist & OWASP Top 10)

| STRIDE | Threat Scenario | OWASP Category | Affected Component / Surface | Required Mitigation |
| --- | --- | --- | --- | --- |
| **S — Spoofing** | Attacker self-registers with `role: "organizer"` or `"co_organizer"` via direct Server Action POST, or joins `invite_only` event by UUID. | A01 Broken Access Control | `actions/registration.ts` (`registerForEvent`) | Strict Zod allowlist `["participant","judge","mentor","speaker"]`; reject self-registration on `invite_only`; enforce conflict matrix. |
| **S — Spoofing** | Attacker hijacks an existing account via OAuth email mismatch or open-redirect phishing (`?next=//evil.com`). | A07 Identification & Auth Failures | `better-auth/server.ts`, `proxy.ts`, `login-form.tsx` | Require verified email on OAuth account linking; allowlist internal relative paths in `sanitizeNextUrl`; configure `trustedOrigins` strictly. |
| **S — Spoofing** | Attacker brute-forces or guesses 32-bit ticket QR codes (`PNL-XXXXXXXX`) to check in or impersonate attendees. | A07 / A02 Cryptographic Failures | `actions/tickets.ts`, `schema.prisma` (`Ticket`) | Generate `>= 128-bit` CSPRNG tokens (`randomBytes(16)`); add `@unique` on `Ticket.qrCode`; rate-limit `checkIn`. |
| **T — Tampering** | Any signed-in user renames, alters domain of, or deletes another user's `Organization`. | A01 Broken Access Control | `actions/organizations.ts`, `schema.prisma` (`Organization`) | Add `ownerId` (and membership if needed) to `Organization`; require `ownerId === dbUser.id || dbUser.isAdmin` on update/delete. |
| **T — Tampering** | Judge or participant submits cross-event IDs (`winnerId`/`loserId` in `comparisons.ts`, `trackIds` in `submissions.ts`, `submissionId` in `audience-vote.ts`, `teamId` in `mentors.ts`). | A01 Broken Access Control (IDOR) | `comparisons.ts`, `submissions.ts`, `audience-vote.ts`, `mentors.ts` | Verify parent `eventId` (and `trackId` membership) in DB within transaction/query before every write. |
| **T — Tampering** | Attacker injects `javascript:alert(1)` in `profile.links`, `zoomLink`, or `submissions` (`updateSubmission` skips Zod) -> Stored XSS on `/u/[handle]`, `/events/[slug]`, or `ScoringPanel`. | A03 Injection (XSS) | `validation.ts`, `submissions.ts`, `u/[handle]/page.tsx`, `events/[slug]/page.tsx` | Enforce `http:`/`https:` protocol allowlist on all URL schemas & `href` renders; run Zod on `updateSubmission`. |
| **T — Tampering** | Malicious participant puts `=CMD(...)` or `@SUM(...)` in team name or display name -> executes formula when organizer opens exported CSV. | A03 Injection (CSV / CWE-1236) | `api/events/[eventId]/export/route.ts` | Prefix cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` with `'`, then apply RFC 4180 quoting. |
| **T — Tampering** | Participant registers as `judge` (or vice versa) in the same event to self-score, or `co_organizer` removes event owner. | A04 Insecure Design | `actions/registration.ts` | Enforce bidirectional role-conflict matrix across `registerForEvent`, `acceptInvitation`, and `inviteToEvent`; protect `event.ownerId`. |
| **R — Repudiation** | Sensitive mutations (`deleteAnnouncement`, `resolveReport`, `claimMentorRequest`, `updateOrganization`, `updateSubmission`) occur with no audit trail, or `inviteToEvent` logs an invite that was never sent. | A09 Security Logging & Monitoring Failures | Multiple `lib/actions/*.ts` | Call `logAudit` inside/alongside every state-changing mutation; only log `inviteToEvent` when invite record/email actually succeeds. |
| **I — Information Disclosure** | Unauthenticated visitor views `draft` / `invite_only` events, `zoomLink`, `parkingInfo`, announcements, or results via `/events`, `/events/[slug]`, `/api/events`, or `/u/[handle]`. | A01 Broken Access Control | `events/page.tsx`, `events/[slug]/page.tsx`, `api/events/route.ts`, `u/[handle]/page.tsx` | Enforce central `canViewEvent(event, viewer)` predicate and `deletedAt: null` + `status !== "draft"` filters across all pages, APIs, and profiles. |
| **I — Information Disclosure** | Multi-role user (`userRoles[0]`) or unaccepted `co_organizer` leaks/sees organizer UI, or judge on Event A receives Event B assignments & `privateNote` in RSC payload, or participants receive teammates'/competitors' emails. | A01 Broken Access Control | `events/[slug]/page.tsx`, `team-section.tsx` | Resolve all user `EventRole`s with `status === "accepted"`; scope `assignment.findMany` by `submission: { eventId }`; strip `email` & `privateNote` from non-authorized DTOs. |
| **I — Information Disclosure** | Unauthenticated client invokes exported helper functions in `"use server"` files (`getComparisonPair`, `getUserCertificates`, `listOrganizations`). | A01 Broken Access Control | `comparisons.ts`, `certificates.ts`, `organizations.ts` | Move internal helpers out of `"use server"` files or enforce `requireUser()` + object-level authz. |
| **D — Denial of Service** | Unauthenticated bots spam `submitSponsorshipRequest`, `/api/handle-check`, `/api/events`, magic-link auth, or pass `limit=-1` / invalid enums causing Prisma 500s. | A04 Insecure Design / A05 Misconfiguration | `sponsors.ts`, `api/events/route.ts`, `api/handle-check/route.ts`, `api/auth/[...path]` | Enforce per-IP/per-user rate limiting with `429 Retry-After`, Zod validation on all query params (`limit` 1..100, `offset` >= 0, enums), and `public` non-draft check on sponsorship requests. |
| **E — Elevation of Privilege** | Vulnerable `vitest` / `@vitest/mocker` (`3.2.7`) in lockfile (Dependabot `#8`, `#9`, `#22`) or missing CSP/security headers enables supply-chain/dev-tool RCE or clickjacking/XSS amplification. | A06 Vulnerable Components / A05 Security Misconfiguration | `package-lock.json`, `apps/web/package.json`, `next.config.ts` | Upgrade `vitest` >= `4.1.12`; configure strict CSP, `X-Frame-Options: DENY`, `HSTS`, `X-Content-Type-Options`, `Referrer-Policy`. |

---

## 5. Compliance & Age-Eligibility Risks

1. **Age Attestation Mismatch (`#39`)**: `apps/web/src/components/auth/signup-form.tsx:106` states `"You must be 18 or older"`, and `packages/db/prisma/schema.prisma:184` defines `Event.minAge @default(18)`, whereas `apps/web/src/app/(info)/terms/page.tsx:37-38` states `"at least 13 years old"` and `registerForEvent` never checks age or attestation. This creates COPPA/GDPR-K and Terms inconsistency risk; Sprint 1 must align Terms to 18+ and enforce `attested18Plus` server-side.
2. **Winner Contact Privacy (`#42`)**: When sponsor winner contact is implemented in Sprint 3, winner PII (`email`, `phone`) MUST default to hidden (`consentFlags` opt-in false by default, revocable) and never shared with sponsors without explicit team/member consent.

---

## 6. Mandatory Security Layer Architecture (Sprint 1 Mandate)

All Sprint 1 PRs MUST converge on the following centralized security primitives (detailed in [`security/SECURITY_CONTROLS.md`](SECURITY_CONTROLS.md)):
1. **Central Visibility & Role Helpers** (`canViewEvent`, `resolveEventRoles`, `requireOrganizerOrFail` / `assertOrganizer`).
2. **URL & Redirect Sanitization** (`sanitizeNextUrl`, `safeHttpUrlSchema`).
3. **Rate Limiter Utility** (`rateLimit` with `429` + `Retry-After` / `X-RateLimit-*` headers).
4. **CSV Neutralization Utility** (`csvEscape` with formula prefix escaping).
5. **Security Headers & CSP** in `apps/web/next.config.ts` and `apps/web/src/proxy.ts`.
6. **High-Entropy Token Generation** (`>= 128-bit` `crypto.randomBytes(16)` for tickets).
