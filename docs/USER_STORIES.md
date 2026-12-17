# Panelist — Prioritized User Stories & Acceptance Criteria

> **Status**: Track A / Step 1 Baseline  
> **Format**: Vertical slices organized by Sprint 1–4 with Gherkin (`Given / When / Then`) acceptance criteria for every active GitHub issue.

---

## Sprint 1 — Security Layer, Privacy, Registration Integrity & CI Baseline

### Issue #40 — Event Privacy, Multi-Role Resolution & Data Minimization

#### US-S1-01: Draft and Invite-Only Event Visibility Enforcement
**As** an event organizer,  
**I want** draft and invite-only events to be invisible to unauthorized visitors across all pages and APIs,  
**So that** unreleased or private events never leak before launch or outside invited participants.

```gherkin
Feature: Event visibility enforcement (canViewEvent)

  Scenario: Unauthenticated or unrelated user visits a draft event
    Given an event with slug "secret-hack" has status "draft" and visibility "public"
    And a visitor is unauthenticated or signed in without an EventRole or ownerId on "secret-hack"
    When the visitor navigates to "/events/secret-hack" or queries "GET /api/events"
    Then "/events/secret-hack" renders the not-found page with noindex (streamed notFound, see architecture overview)
    And "GET /api/events" omits "secret-hack" from the returned array and total count

  Scenario: Unrelated user visits an invite-only event
    Given an event with slug "vip-conf" has status "open" and visibility "invite_only"
    And a signed-in user has no EventRole (or has status "rejected") on "vip-conf"
    When the user requests "/events/vip-conf" or "/events" or "/u/<member-handle>"
    Then "/events/vip-conf" responds with HTTP 404
    And "vip-conf" does not appear on "/events", "GET /api/events", or any public profile "/u/<handle>"

  Scenario: Invited user or owner views an invite-only or draft event
    Given an event with slug "vip-conf" has visibility "invite_only"
    And user A is the event owner, and user B has an EventRole with status "invited" or "accepted"
    When user A or user B navigates to "/events/vip-conf"
    Then the page renders HTTP 200 with event details appropriate to their role

  Scenario: Soft-deleted event is hidden outside admin restore
    Given an event has deletedAt set to a non-null timestamp
    When an organizer or participant navigates to "/events/<slug>" or "/events/<slug>/manage"
    Then both routes respond with HTTP 404
```

#### US-S1-02: Judge Assignment Scoping to Current Event
**As** a judge participating in multiple events,  
**I want** my judging panel on an event page to show only assignments belonging to that event,  
**So that** submissions and rubrics from one event never leak into another event.

```gherkin
Feature: Judge assignment event scoping

  Scenario: Multi-event judge views Event A during judging
    Given Judge J has accepted judge roles on Event A and Event B (both in "judging" status)
    And Judge J has pending assignments on Event A and Event B
    When Judge J navigates to "/events/<event-a-slug>"
    Then only assignments whose submission.eventId equals Event A's id are queried and rendered
    And zero submissions, teams, or rubrics from Event B appear
```

#### US-S1-03: Multi-Role Resolution Without Role Loss
**As** a user holding multiple roles in the same event (e.g., `organizer` + `judge`, or a `rejected` role alongside an `accepted` role),  
**I want** the event page to evaluate my full set of active roles,  
**So that** my capabilities are not silently dropped by inspecting only `userRoles[0]`.

```gherkin
Feature: Multi-role resolution on event views

  Scenario: User holds both co_organizer and judge roles on the same event
    Given User U has accepted EventRoles for "co_organizer" and "judge" on Event E
    When User U visits "/events/<e-slug>" while Event E is in "judging" status
    Then User U sees both the "Manage" organizer controls and the judge "Your Assignments" scoring panel
    And a rejected EventRole row in position 0 does not mask an accepted EventRole row
```

#### US-S1-04: Email, Score & Private Feedback Stripping
**As** a participant or judge,  
**I want** teammate emails, private judge notes, and restricted scores stripped from server payloads unless explicitly authorized,  
**So that** personal contact info and confidential judging data cannot be scraped from RSC payloads or UI props.

```gherkin
Feature: Payload DTO sanitization

  Scenario: Participant views teams on an event page
    Given Event E has accepted teams with members whose emails exist in the users table
    When an accepted participant (non-organizer) views "/events/<e-slug>"
    Then TeamSection receives member display names/handles without email addresses

  Scenario: Non-judge/non-organizer views results or feedback
    Given Event E has status "results" and leaderboardVisibility is "hidden" or "after_judging"
    And Feedback rows contain both teamVisibleText and privateNote
    When a participant or anonymous visitor views "/events/<e-slug>"
    Then Feedback.privateNote is never included in serialized props
    And raw/normalized scores are omitted when showScores is false or leaderboardVisibility is "hidden"
```

---

### Issue #39 — Registration Integrity, 18+ Compliance & RBAC Hardening

#### US-S1-05: Role Allowlist & Invite-Only Enforcement in Registration
**As** an event organizer,  
**I want** self-registration to reject privileged roles and invite-only self-joins,  
**So that** attackers cannot inject themselves as organizers or bypass invite-only gates.

```gherkin
Feature: Registration role allowlist and invite-only gate

  Scenario: Attacker invokes registerForEvent with privileged or invalid role
    Given an authenticated user calls registerForEvent(eventId, "organizer" as any) or "co_organizer"
    When the server action validates inputs with Zod
    Then it returns { error: ... } without creating an EventRole record

  Scenario: Uninvited user attempts to self-register for an invite-only event
    Given Event E has status "open" and visibility "invite_only"
    And User U has no existing "invited" EventRole for Event E
    When User U calls registerForEvent(eventId, "participant")
    Then the action returns { error: "This event is invite-only" }
    And no EventRole is created
```

#### US-S1-06: 18+ Age Attestation & Terms of Service Alignment
**As** the platform maintainer,  
**I want** Terms of Service and registration/signup flows to consistently enforce the 18+ minimum age requirement,  
**So that** legal terms and runtime validation match product policy.

```gherkin
Feature: 18+ age enforcement and Terms alignment

  Scenario: Terms of Service reflects 18+ requirement
    When a visitor navigates to "/terms"
    Then Section 1 ("Accounts") states users must be at least 18 years old (not 13)

  Scenario: Signup or event registration without 18+ attestation is rejected
    Given a user submits registration or signup without attested18Plus=true
    When the server validates the payload
    Then the request is rejected with a validation error requiring 18+ confirmation

  Scenario: User with date of birth under 18 attempts event registration
    Given User U has User.dob indicating age under Event.minAge (18)
    When User U calls registerForEvent(eventId, "participant", { attested18Plus: true })
    Then the action returns { error: "You must be at least 18 years old to register" }
```

#### US-S1-07: Bidirectional Role-Conflict Matrix
**As** an event organizer,  
**I want** conflicting roles within the same event to be blocked regardless of the order in which roles are added,  
**So that** a participant cannot later apply or accept an invite as a judge, mentor, or organizer on the same event.

```gherkin
Feature: Bidirectional role conflict enforcement

  Scenario: Accepted participant applies or accepts invite as judge on same event
    Given User U has an accepted "participant" EventRole on Event E
    When User U calls registerForEvent(eventId, "judge") or accepts a "judge" invitation
    Then the action returns an error explaining the role conflict with "participant"
    And no "judge" EventRole is created or accepted

  Scenario: Accepted judge or organizer applies as participant on same event
    Given User U has an accepted "judge", "mentor", "organizer", or "co_organizer" EventRole on Event E
    When User U calls registerForEvent(eventId, "participant")
    Then the action returns an error blocking participant registration
```

#### US-S1-08: Event Owner Protection & Honest Invitations
**As** an event owner,  
**I want** co-organizers prevented from removing/rejecting me and invitations to unregistered emails handled honestly,  
**So that** I cannot be locked out of my own event and organizers aren't misled by silent no-op invites.

```gherkin
Feature: Owner protection and honest non-user invitations

  Scenario: Co-organizer attempts to reject or demote event owner
    Given User O is Event.ownerId with an "organizer" EventRole on Event E
    And User C is an accepted "co_organizer" on Event E
    When User C calls updateRoleStatus(ownerEventRoleId, "rejected")
    Then the action returns { error: "Cannot modify the event owner's role" }
    And User O's EventRole remains "accepted"

  Scenario: Organizer invites an email address without a Panelist account
    Given no row in users matches "unregistered@example.com"
    When an organizer calls inviteToEvent(eventId, "unregistered@example.com", "judge")
    Then the action does NOT return { success: true } as a silent no-op
    And it returns an explicit error ("No Panelist user found with that email") or creates a tracked pending invite record per contract
```

---

### Issue #41 (Security) & Issue #6 — Security Layer, Authz, IDOR, Rate Limiting & Exports

#### US-S1-09: Safe Redirect Validation (`sanitizeNextUrl`)
**As** a user signing in via deep link,  
**I want** post-login redirects restricted strictly to safe same-origin relative paths,  
**So that** attackers cannot craft phishing redirects via `?next=//evil.com` or `?next=https://evil.com`.

```gherkin
Feature: Open-redirect prevention

  Scenario Outline: Malicious next URLs are rejected
    Given a user visits "/login?next=<malicious>"
    When sanitizeNextUrl runs on the parameter
    Then it resolves to "/dashboard" and never redirects off-origin

    Examples:
      | malicious                     |
      | //evil.com                    |
      | https://evil.com/phish        |
      | javascript:alert(1)           |
      | /\evil.com                    |
      | /%2f/evil.com                 |

  Scenario: Valid relative path with query string is preserved
    Given a user visits "/login?next=%2Fevents%2Fdemo-hack%3Ftab%3Dteams"
    When sanitizeNextUrl runs on the parameter
    Then it preserves "/events/demo-hack?tab=teams" as the callbackURL
```

#### US-S1-10: Organization Ownership Authorization
**As** an organization creator,  
**I want** only organization owners (or platform admins) permitted to edit or delete my organization,  
**So that** random authenticated users cannot vandalize or delete other organizations.

```gherkin
Feature: Organization ownership authorization

  Scenario: Non-owner attempts to update or delete an organization
    Given Organization O was created by User A
    And User B is signed in (non-admin)
    When User B calls updateOrganization(O.id, ...) or deleteOrganization(O.id)
    Then the action returns { error: "Not authorized" }
    And Organization O remains unchanged in the database
```

#### US-S1-11: Cross-Event IDOR Guards
**As** an event organizer,  
**I want** every entity reference (`trackId`, `submissionId`, `teamId`, `winnerId`, `loserId`) verified to belong to the target `eventId`,  
**So that** users cannot link or mutate records across unrelated events.

```gherkin
Feature: Cross-event IDOR protection

  Scenario: Team attempts to submit to a track from another event
    Given Team T belongs to Event A and Track X belongs to Event B
    When a member of Team T calls createSubmission(EventA.id, { trackIds: [TrackX.id], ... })
    Then the action returns { error: "One or more tracks do not belong to this event" }

  Scenario: Judge submits comparison using submissions from another event
    Given Track A belongs to Event A and Submission S belongs to Event B
    When Judge J calls submitComparison({ trackId: TrackA.id, winnerId: S.id, loserId: ... })
    Then the action returns { error: "Submissions must belong to this event and track" }

  Scenario: Participant casts audience vote for a submission from another event
    Given User U is accepted on Event A and Submission S belongs to Event B
    When User U calls castVote(EventA.id, S.id, EventA.slug)
    Then the action returns { error: "Submission does not belong to this event" }

  Scenario: Participant requests mentor for a team in another event
    Given Team T belongs to Event B
    When a member calls requestMentor(EventA.id, T.id, "Help")
    Then the action returns { error: "Team does not belong to this event" }
```

#### US-S1-12: Ticket Token Entropy, Owner-Only Visibility & Check-In Rate Limiting
**As** an attendee and event organizer,  
**I want** ticket QR codes to have >=128 bits of entropy, be visible only to the ticket owner and event organizers, and be protected against brute-force scanning,  
**So that** attendees cannot guess or hijack someone else's check-in pass.

```gherkin
Feature: Ticket QR security

  Scenario: Newly issued ticket uses >=128-bit cryptographic token
    When an organizer runs issueTicket or bulkIssueTickets
    Then the generated Ticket.qrCode contains at least 128 bits of CSPRNG entropy (e.g., 32+ hex chars)

  Scenario: Non-owner cannot read another user's ticket QR code
    Given Ticket T belongs to User A's EventRole on Event E
    When User B (a participant on Event E, non-organizer) views Event E
    Then User B cannot access Ticket T's qrCode
```

#### US-S1-13: API Query Validation, CSV Formula Neutralization & Rate Limiting (`#6`, `#41`)
**As** an API consumer and organizer exporting event CSVs,  
**I want** invalid API query parameters rejected cleanly, CSV exports neutralized against formula injection, and API endpoints rate-limited,  
**So that** malformed requests do not crash routes with 500s, exported sheets cannot execute formulas, and abusive traffic is throttled.

```gherkin
Feature: API hardening and rate limiting

  Scenario: Invalid pagination or enum on GET /api/events returns 400
    When a client requests "GET /api/events?limit=abc&offset=-5" or "?type=invalid"
    Then the API responds with HTTP 400 and a JSON validation error (never HTTP 500)

  Scenario: CSV export neutralizes formula injection prefixes
    Given a participant name is "=CMD('calc')" or "+1+1" or "@SUM(A1)"
    When an organizer or co-organizer downloads "GET /api/events/<eventId>/export?type=participants"
    Then the dangerous cell value is prefixed (e.g. "'=CMD...") and properly CSV-quoted
    And co-organizers (not only primary organizers) are permitted to export

  Scenario: API route enforces rate limits (#6)
    Given a client exceeds the configured request threshold for "/api/events" or "/api/handle-check"
    When the next request arrives within the window
    Then the API returns HTTP 429 with "Retry-After" and "X-RateLimit-*" headers
```

### Issue #38 & Dependabot (#8, #9, #22) — CI Green & Dependency Security

#### US-S1-14: Green CI Pipeline & Vitest >=4.1.12 Upgrade
**As** a maintainer,  
**I want** `vitest` upgraded to `>=4.1.12` and CI (`lint`, `typecheck`, `test`, `build`, docs links) passing with safe dummy env vars,  
**So that** known CVEs in `@vitest/mocker` / `vitest` are remediated and every PR has a reliable green gate.

```gherkin
Feature: CI baseline and Dependabot remediation

  Scenario: Dependabot alerts #8, #9, #22 are resolved
    Given apps/web/package.json specifies vitest >=4.1.12
    When "npm ls vitest @vitest/mocker" and "npm run test" execute
    Then no vulnerable vitest/@vitest/mocker (<4.1.12) versions remain in package-lock.json
    And all Vitest unit tests pass with exit code 0

  Scenario: CI build succeeds without production secrets
    Given .github/workflows/ci.yml sets safe placeholder BETTER_AUTH_SECRET, BETTER_AUTH_URL, and DATABASE_URL for build
    And apps/web/.env.example documents all Better Auth + Neon + Resend/OAuth variables
    When CI runs lint, typecheck, test, and build on a pull request
    Then all four checks exit 0 and mkdocs/README links resolve without broken targets
```

---

## Sprint 2 — Auth UX, Frontend Polish & Accessibility

### Issue #41 (UX) — Auth Deep-Link, Error Surfacing, Navigation & Error Boundaries

#### US-S2-01: Auth Error Surfacing & Post-Login Deep-Link UX
```gherkin
Feature: Seamless auth deep-linking and error reporting

  Scenario: Unauthenticated user visits a protected URL and signs in
    Given an unauthenticated user navigates to "/events/new" or "/settings"
    When src/proxy.ts or requireUser() redirects to "/login"
    Then the URL includes "?next=%2Fevents%2Fnew" (or "%2Fsettings")
    And upon completing magic-link or OAuth login, the user is redirected back to that destination

  Scenario: Auth callback redirects back with error query
    Given a user lands on "/login?error=auth" or "/login?error=access_denied"
    When LoginForm renders
    Then an accessible alert banner displays a clear, non-technical sign-in error message
```

#### US-S2-02: Responsive Mobile Nav, Homepage Role Toggle & App Error Boundaries
```gherkin
Feature: Navigation parity and resilient App Router boundaries

  Scenario: Mobile user opens navigation menu
    Given the viewport width is 375px and the user is signed in
    When the user taps the mobile menu trigger in Header
    Then links to Dashboard, Events, Create Event (if organizer/admin), Series, and Settings are accessible

  Scenario: Signed-in user switches active role on the homepage "/"
    Given a signed-in user is on "/"
    When the user changes the role dropdown in Header
    Then RoleProvider updates the "panelist_role" cookie and UI state immediately

  Scenario: Unexpected error or missing route renders boundary UI
    Given a route throws an unhandled error or calls notFound()
    When Next.js renders the segment
    Then user-friendly error.tsx / not-found.tsx views appear with recovery links
```

### Issue #1 — Loading Skeletons

#### US-S2-03: Event List & Event Detail Loading Skeletons
```gherkin
Feature: Loading skeletons for events pages

  Scenario: Suspense fallback renders structured skeletons
    Given "/events" or "/events/<slug>" is streaming async server data
    When the Suspense fallback renders
    Then card/detail skeleton placeholders matching the page layout render instead of plain text
```

### Issue #2 — Icon-Only Button Accessibility

#### US-S2-04: Accessible Labels on Icon-Only Controls
```gherkin
Feature: Icon-only button accessibility

  Scenario: Screen reader inspects icon-only controls across Header and event UI
    Given any button or link renders only an icon or avatar without visible text
    When inspected in the accessibility tree
    Then it exposes a descriptive "aria-label" (e.g. "Notifications", "Account menu", "Delete draft")
```

### Issue #3 — Mobile Event Manage Tabs

#### US-S2-05: Scrollable/Responsive Tabs on Event Manage Page
```gherkin
Feature: Mobile-friendly event management tabs

  Scenario: Organizer opens /events/<slug>/manage at 375px viewport width
    Given the event manage page renders 11-12 TabsTrigger items
    When viewed on a 375px mobile screen
    Then the TabsList scrolls horizontally or wraps cleanly without clipping controls or causing page-wide horizontal overflow
```

---

## Sprint 3 — Seeded E2E Coverage & Per-Event Sponsor Flow

### Issue #43 — Seeded Authenticated Playwright E2E in CI

#### US-S3-01: Multi-Role Better Auth Playwright Suite in CI
```gherkin
Feature: Authenticated Playwright E2E pipeline

  Scenario: CI seeds Postgres and executes role-authenticated Playwright specs
    Given packages/db/prisma/seed.ts populates deterministic test accounts (admin, organizer, co_organizer, judge, participant, mentor, speaker, sponsor_rep) and Better Auth sessions
    When Playwright runs in CI against the local Postgres + Next.js server
    Then specs authenticate via generated storageState files without external email/OAuth
    And tests assert real behavioral outcomes (visibility isolation, RBAC denials, registration conflicts, judging, mobile viewport, zero console errors) rather than "status < 500"
```

### Issue #42 — Per-Event Sponsor Listing, Discovery & Consent-Only Winner Contact

#### US-S3-02: Per-Event Sponsor Listing & Discovery/Request Flow
```gherkin
Feature: Event sponsors and discovery without in-app payments

  Scenario: Organizer lists and manages event sponsors
    Given User O is an accepted organizer on Event E and Organization Org exists
    When User O attaches Org as a Sponsor with tier "Gold" (and optional track association)
    Then Org appears in the public Sponsors section on "/events/<e-slug>"
    And no payment fields, checkout flows, or monetary transactions exist in Panelist

  Scenario: Sponsor representative discovers open events and submits sponsorship request
    Given User S is signed in as an organization/sponsor representative
    When User S browses events accepting sponsors and submits a SponsorshipRequest
    Then the request is persisted as "pending" and visible to Event E's organizers under Manage -> Sponsors
```

#### US-S3-03: Consent-Only Winner Contact
```gherkin
Feature: Consent-only winner contact by sponsors

  Scenario: Winning team opts into sponsor contact
    Given Team T won a prize on a track sponsored by Org
    And Team T's submission has consentFlags.sponsorContactConsent = true
    When an authorized representative of Org views post-results winner contact details for that track
    Then the consented contact info is visible and the access is logged in audit_logs

  Scenario: Winning team has NOT opted into sponsor contact
    Given Team T has consentFlags.sponsorContactConsent = false or unset
    When an authorized sponsor representative views Event E results
    Then Team T's personal contact info (email/phone) remains hidden
```

---

## Sprint 4 — MELT Observability & Developer Experience

### Issues #25, #26, #27, #28 — MELT Observability Stack

#### US-S4-01: Structured Action Logging (#25)
```gherkin
Feature: MELT Logs — Structured logging
  Scenario: Server action or API handler completes or fails
    When an authenticated action or API handler runs
    Then it emits a single-line JSON log containing timestamp, level, requestId, action, actorId, eventId (if any), outcome, and durationMs
    And secrets, tokens, passwords, and raw emails are never logged
```

#### US-S4-02: Vercel Analytics & Speed Insights (#26)
```gherkin
Feature: MELT Metrics — Web Vitals and traffic
  Scenario: Root layout renders analytics components
    When a user loads any page in production/preview
    Then Vercel Analytics and Speed Insights components are mounted without blocking hydration or violating CSP
```

#### US-S4-03: OpenTelemetry Tracing (#27)
```gherkin
Feature: MELT Traces — @vercel/otel instrumentation
  Scenario: Next.js server initializes OpenTelemetry
    When apps/web boots via src/instrumentation.ts
    Then registerOTel({ serviceName: "panelist-web" }) initializes cleanly in Node runtime without breaking Edge/test environments
```

#### US-S4-04: Structured Business Audit Events (#28)
```gherkin
Feature: MELT Events — Standardized audit_logs
  Scenario: Critical domain mutation logs a structured business event
    When a mutation occurs (registration, role change, score finalization, ticket check-in, sponsor consent)
    Then AuditLog persists standardized entity, action, actorId, eventId, correlation metadata, and PII-redacted before/after JSON
```

### Issues #4 & #5 — Developer Experience

#### US-S4-05: Husky + lint-staged Pre-Commit Hooks (#4)
```gherkin
Feature: Pre-commit code quality hooks
  Scenario: Contributor commits staged TypeScript files
    When "git commit" runs locally
    Then Husky triggers lint-staged to run ESLint on staged JS/TS files before commit completion
```

#### US-S4-06: Docker Compose Local Dev Environment (#5)
```gherkin
Feature: Containerized local Postgres and web development
  Scenario: Contributor starts local stack with Docker Compose
    Given docker-compose.yml defines a PostgreSQL service and web service using placeholder/local env vars
    When the contributor runs "docker compose up"
    Then PostgreSQL starts healthy on port 5432 and apps/web connects cleanly after prisma db push
```
