# Panelist — State Transitions, Role Conflicts, Visibility & Edge-Case Matrices

> **Status**: Track A / Step 1 Baseline  
> **Reconciled Against**: `packages/db/prisma/schema.prisma`, `apps/web/src/lib/validation.ts`, `packages/shared/src/constants.ts`, and Sprint 1–3 contracts (`#40`, `#39`, `#41`, `#6`, `#42`).

---

## 1. Event Lifecycle State Transitions & Guards

### 1.1 Valid State Transitions (`VALID_STATUS_TRANSITIONS`)

| From | Allowed To | Trigger / Actor | Preconditions & Guards | Side Effects / Notes |
| --- | --- | --- | --- | --- |
| `draft` | `open` | Organizer / Co-organizer | `deletedAt === null`; `name` non-empty; `startsAt` set; `tracks.length >= 1` | Event becomes visible if `visibility === "public"`; notify organizer. |
| `draft` | `cancelled` | Organizer / Co-organizer | `deletedAt === null` | Terminal state (`cancelled`). |
| `open` | `live` | Organizer / Co-organizer | `deletedAt === null` (recommended: `>= 1` participant or registration started) | Locks teams if `team_lock` configured; starts main timer; notifies accepted roles. |
| `open` | `cancelled` | Organizer / Co-organizer | `deletedAt === null` | Terminal state (`cancelled`). |
| `live` | `paused` | Organizer / Co-organizer | `deletedAt === null` | Freezes active timer & blocks new submissions until resumed. |
| `live` | `grace_time` | Organizer / Timer | `deletedAt === null`; grace minutes configured (`1..15`) | Submissions still accepted, marked `isLate = true`. |
| `live` | `submissions_closed` | Organizer / Timer | `deletedAt === null` | Closes submissions (`lateSubmissionsOk` still honored if enabled). |
| `paused` | `live` | Organizer / Co-organizer | `deletedAt === null` | Resumes active event operations. |
| `grace_time` | `submissions_closed` | Organizer / Timer | `deletedAt === null` | Closes grace window. |
| `submissions_closed` | `judging` | Organizer / Co-organizer | `deletedAt === null`; `>= 1` rubric with criteria exists; rubrics locked (`lockedAt` set) | Enables judge scoring & comparison judging. |
| `judging` | `results` | Organizer / Co-organizer | `deletedAt === null`; scores finalized / `Result` rows computed | Publishes leaderboard per `leaderboardVisibility`; opens appeals if `appealsEnabled`. |
| `results` | `certificates` | Organizer / Co-organizer | `deletedAt === null`; results finalized; appeals resolved/window elapsed | Enables certificate generation & download. |

### 1.2 Lifecycle Edge Cases

| Case | Expected Behavior |
| --- | --- |
| **Soft-deleted event (`deletedAt !== null`)** | No status transition, registration, submission, or public view allowed (`404` / `"Event not found"`). Only `restoreEvent` by `isAdmin` recovers it. |
| **Deleting non-draft event** | Blocked (`deleteEvent` allows `status === "draft"` only by `Event.ownerId` or `isAdmin`). |
| **Late submissions (`submissions_closed`)** | Permitted **only** if `Event.lateSubmissionsOk === true` and `Submission.isLate` is recorded as `true`. |
| **Team mutations after `live`** | Creating/joining teams is restricted to `["open", "live"]`; locked teams block `joinTeam`; teams with submissions cannot be deleted. |
| **Invalid transition jump** | e.g. `draft -> judging`, `cancelled -> open`, `certificates -> draft`: rejected by `isValidTransition` (`400` / `{ error }`). |

---

## 2. Role-Conflict Matrix (Same Event vs. Cross-Event)

### 2.1 Same-Event Role Compatibility Matrix

Roles in `EventRoleType`: `organizer` (owner), `co_organizer`, `judge`, `mentor`, `participant`, `speaker`, `volunteer`, plus Sprint 3 `sponsor_rep`.

| Existing Accepted/Pending Role \ Target Role | `organizer` (owner) | `co_organizer` | `participant` | `judge` | `mentor` | `speaker` | `volunteer` | `sponsor_rep` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`organizer` (owner)** | N/A (1 owner) | Redundant | **CONFLICT** | **CONFLICT*** | Allowed | Allowed | Allowed | **CONFLICT*** |
| **`co_organizer`** | Blocked | N/A | **CONFLICT** | **CONFLICT*** | Allowed | Allowed | Allowed | **CONFLICT*** |
| **`participant`** | Blocked | **CONFLICT** | Duplicate | **CONFLICT** | **CONFLICT** | Allowed** | Allowed** | **CONFLICT** |
| **`judge`** | Blocked | **CONFLICT*** | **CONFLICT** | Duplicate | Conditional*** | Allowed | Allowed | **CONFLICT** |
| **`mentor`** | Blocked | Allowed | **CONFLICT** | Conditional*** | Duplicate | Allowed | Allowed | Allowed |
| **`speaker`** | Blocked | Allowed | Allowed** | Allowed** | Allowed | Duplicate | Allowed | Allowed |
| **`volunteer`** | Blocked | Allowed | Allowed** | Allowed** | Allowed | Allowed | Duplicate | Allowed |
| **`sponsor_rep`** | Blocked | **CONFLICT*** | **CONFLICT** | **CONFLICT** | Allowed | Allowed | Allowed | Duplicate |

**Matrix Rules & Notes**:
- **Self-Registration Allowlist (`registerForEvent`)**: Only `participant`, `judge`, `mentor`, `speaker`, `volunteer` may be requested via self-registration (`Zod` enum enforced). `organizer`, `co_organizer`, and `sponsor_rep` require explicit assignment/invitation or owner creation.
- **`CONFLICT` (Bidirectional Hard Block)**: Enforced symmetrically in `registerForEvent`, `inviteToEvent`, `acceptInvitation`, and `updateRoleStatus` regardless of which role was acquired first.
- **`*` Organizer / Judge / Sponsor Independence**: Organizers and co-organizers must not self-score submissions as `judge` unless explicitly permitted by small-event override; `sponsor_rep` must never judge or compete as `participant` to preserve scoring neutrality.
- **`**` Participant + Speaker/Volunteer**: Allowed on conferences/hackathons provided the user is not judging; if a speaker submits a competitive project as `participant`, they remain subject to conflict rules.
- **`***` Judge + Mentor**: Allowed only if any team mentored by that user is automatically flagged as a `Conflict` (`ConflictSource.detected`) so the judge cannot be assigned to score that team.
- **Cross-Event Independence**: Roles in Event A **never** conflict with roles in Event B (e.g., a `participant` in Event A can be `organizer` or `judge` in Event B).

### 2.2 Role Authority & Owner Protection

| Action | Allowed Actors | Forbidden / Guard |
| --- | --- | --- |
| Delete `draft` event | `Event.ownerId`, `isAdmin` | `co_organizer` cannot delete the event. |
| Accept/Reject `participant`, `judge`, `mentor`, `speaker`, `volunteer` | `Event.ownerId`, accepted `organizer`, accepted `co_organizer` | Non-organizers (`403` / `"Not authorized"`). |
| Invite `co_organizer` / modify `co_organizer` | `Event.ownerId`, accepted `organizer` | `co_organizer` cannot remove/reject `Event.ownerId` or primary `organizer`. |
| Withdraw own registration | Role owner (`eventRole.userId === dbUser.id`) | `Event.ownerId` cannot orphan event by withdrawing primary `organizer` role; `rejected` roles cannot be withdrawn to reset rejection state. |

---

## 3. Event & Sub-Resource Visibility Matrix (`canViewEvent`)

### 3.1 `canViewEvent(event, viewer)` Truth Table

| Event State (`deletedAt`, `status`, `visibility`) | Anonymous | Signed-in Unrelated | `rejected` EventRole | `invited` / `applied` / `waitlisted` EventRole | `accepted` EventRole | `Event.ownerId` | `User.isAdmin` (Admin Page/Mode) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Soft-deleted (`deletedAt != null`)** | DENY (`404`) | DENY (`404`) | DENY (`404`) | DENY (`404`) | DENY (`404`) | DENY (`404` on public/manage; Admin restore only) | ALLOW (`/admin` restore view) |
| **`draft` + `public`** | DENY (`404`) | DENY (`404`) | DENY (`404`) | ALLOW (`invited` only) / DENY (`rejected`) | ALLOW | ALLOW | ALLOW (when admin mode on) |
| **`draft` + `invite_only`** | DENY (`404`) | DENY (`404`) | DENY (`404`) | ALLOW (`invited` only) | ALLOW | ALLOW | ALLOW (when admin mode on) |
| **Published (`open`..`certificates`, `paused`, `cancelled`) + `invite_only`** | DENY (`404`) | DENY (`404`) | DENY (`404`) | ALLOW (`invited` / `applied` / `waitlisted`) | ALLOW | ALLOW | ALLOW (when admin mode on) |
| **Published (`open`..`certificates`, `paused`, `cancelled`) + `public`** | ALLOW | ALLOW | ALLOW (read-only public view) | ALLOW | ALLOW | ALLOW | ALLOW |

**Enforcement Surfaces**:
- `/events` listing (`Your Events` + `Browse Events`)
- `/events/[slug]` detail page
- `/events/[slug]/manage` management console (additionally requires `organizer` / `co_organizer` accepted or `ownerId`)
- `GET /api/events` public JSON endpoint (returns **only** `deletedAt: null`, `visibility: "public"`, `status NOT IN ["draft"]`)
- `/u/[handle]` public user profile (displays **only** `accepted` roles on `deletedAt: null`, `visibility: "public"`, `status != "draft"` events)

### 3.2 Sub-Resource & Sensitive Field Visibility Matrix

| Resource / Field | Anonymous | Unrelated User | Accepted `participant` | Accepted `judge` | Accepted `organizer` / `co_organizer` |
| --- | --- | --- | --- | --- | --- |
| **Participant / Team Member `email`** | NEVER | NEVER | NEVER (use `name` / `handle`) | NEVER | YES (Event Manage / CSV Export) |
| **Judge `Assignment` list** | NEVER | NEVER | NEVER | Own assignments **scoped to current `eventId`** | All assignments for `eventId` |
| **`Feedback.privateNote`** | NEVER | NEVER | NEVER | Own feedback only | YES (Event Manage) |
| **`Feedback.teamVisibleText`** | NEVER | NEVER | Own team only (after results) | Own feedback | YES |
| **`Result.raw` / `Result.normalized` scores** | Only if `leaderboardVisibility === "public"` & status in `["results","certificates"]` | Same as Anonymous | Only if `leaderboardVisibility` allows public scores | YES (`showScores`) | YES (`showScores`) |
| **`Ticket.qrCode`** | NEVER | NEVER | **Own ticket only** (`eventRole.userId === dbUser.id`) | **Own ticket only** | All event tickets (Check-in tab) |
| **`Submission` (draft vs submitted)** | NEVER | Submitted only (when public voting/results active) | Own team draft + submitted | Assigned submissions during judging | All event submissions |
| **`SponsorshipRequest.contact`** | NEVER | NEVER | NEVER | NEVER | YES (Manage -> Sponsors) |
| **Winner Contact Info (`#42`)** | NEVER | NEVER | Own team | NEVER | YES; Sponsor rep **only when `consentFlags.sponsorContactConsent === true`** |

---

## 4. Edge-Case Matrix Across Subsystems

### 4.1 Authentication, Redirects & Session Security
| ID | Edge Case | Expected System Handling |
| --- | --- | --- |
| **EC-AUTH-01** | `?next=//evil.com`, `?next=https://evil.com`, `?next=/\evil.com`, `?next=javascript:alert(1)`, `?next=/%2f/evil.com` | `sanitizeNextUrl()` decodes/normalizes and rejects any non-single-slash relative path, returning `/dashboard`. |
| **EC-AUTH-02** | Deep-link to `/events/my-event/manage?tab=judging` while unauthenticated | `src/proxy.ts` and `requireUser()` redirect to `/login?next=%2Fevents%2Fmy-event%2Fmanage%3Ftab%3Djudging`; login/signup preserves `next` across magic link and OAuth `callbackURL`. |
| **EC-AUTH-03** | OAuth provider returns `?error=access_denied` or expired magic link redirects to `/login?error=auth` | `LoginForm` / `SignupForm` reads `?error` and renders accessible inline error message instead of failing silently. |
| **EC-AUTH-04** | Signed-in user visits `/` and uses `RoleToggle` in `Header` | `HomeHeader` wraps `<Header>` in `<RoleProvider>` so switching roles persists `panelist_role` cookie instead of calling a no-op context default. |
| **EC-AUTH-05** | Session expires while user is on a form and submits a Server Action | Server action calls `requireUser()` -> redirects to `/login?next=...` (or returns explicit auth error cleanly without crashing). |

### 4.2 Registration, Invites, Capacity & 18+ Compliance
| ID | Edge Case | Expected System Handling |
| --- | --- | --- |
| **EC-REG-01** | Client POSTs `registerForEvent(id, "organizer")` or `"co_organizer"` | Zod schema rejects role not in self-registrable allowlist (`participant`, `judge`, `mentor`, `speaker`, `volunteer`). |
| **EC-REG-02** | Two users race for the last `capacity` spot simultaneously | Wrap capacity check + `EventRole` insert inside a Serializable/locked Prisma transaction (or post-count recheck) so `accepted` participants never exceed `capacity`; overflow goes to `waitlisted`. |
| **EC-REG-03** | Accepted participant withdraws (`withdrawRegistration`) or is rejected (`updateRoleStatus`) when waitlist exists | `promoteFromWaitlist` promotes earliest `appliedAt` waitlisted participant to `accepted` and logs `AuditLog`. |
| **EC-REG-04** | User with `User.dob` under 18 (or missing `attested18Plus: true`) tries to register | Rejected by server-side validation; `/terms` unambiguously states **18+** (removing legacy `13+` copy). |
| **EC-REG-05** | Organizer invites an email that has no `users` row | `inviteToEvent` returns explicit error (or creates pending invitation token)—never fakes `{ success: true }` with no persisted invite. |
| **EC-REG-06** | `co_organizer` tries to reject or remove `Event.ownerId` | Blocked with `{ error: "Cannot modify the event owner's role" }`. |
| **EC-REG-07** | User has a `rejected` `EventRole` on an `invite_only` event | `canViewEvent` denies access (`404`); `registerForEvent` denies re-application unless re-invited by organizer. |

### 4.3 Teams, Submissions & Cross-Event IDORs
| ID | Edge Case | Expected System Handling |
| --- | --- | --- |
| **EC-IDOR-01** | `createSubmission` passes `trackIds` belonging to another event | Server verifies `prisma.track.count({ where: { id: { in: trackIds }, eventId } }) === trackIds.length`; rejects mismatch. |
| **EC-IDOR-02** | `submitComparison` passes `winnerId` or `loserId` from a different event or track | Server verifies both submissions belong to `track.eventId` and `submissionTracks` includes `data.trackId`. |
| **EC-IDOR-03** | `castVote` passes `submissionId` from Event B while `eventId` is Event A | Server verifies `submission.eventId === eventId` and `stage` is eligible. |
| **EC-IDOR-04** | `requestMentor` passes `teamId` from Event B while `eventId` is Event A | Server verifies `team.eventId === eventId`. |
| **EC-IDOR-05** | `issueCertificate` passes `trackId` from another event or `userId` with no role on `eventId` | Server verifies `track.eventId === eventId` and user participation on `eventId`. |

### 4.4 Tickets, QR Check-In, Organizations & Sponsors
| ID | Edge Case | Expected System Handling |
| --- | --- | --- |
| **EC-TKT-01** | Brute-force guessing of 32-bit `PNL-XXXXXXXX` ticket codes | QR tokens use >= 128-bit cryptographic randomness; `checkIn` is rate-limited per actor/IP; `Ticket` is visible only to owner & event organizers. |
| **EC-TKT-02** | Organizer scans a valid ticket from Event B into Event A's check-in | `ticket.eventRole.eventId !== eventId` returns `{ error: "Ticket not for this event" }` without marking checked-in. |
| **EC-TKT-03** | Re-scanning an already checked-in ticket | Returns `{ error: "Already checked in" }`, preserving original `checkedInAt`. |
| **EC-ORG-01** | Random signed-in user calls `updateOrganization` or `deleteOrganization` | Rejected unless user is organization owner/creator (or `isAdmin`). |
| **EC-ORG-02** | Deleting organization referenced by `Sponsor` rows | Blocked with `"Remove all sponsorships before deleting this organization"`. |
| **EC-SPN-01** | Sponsor attempts to view winner contact details without consent | Blocked unless `Submission.consentFlags.sponsorContactConsent === true` AND sponsor is linked to that event/track. |

### 4.5 API Validation, CSV Export & Rate Limiting
| ID | Edge Case | Expected System Handling |
| --- | --- | --- |
| **EC-API-01** | `GET /api/events?limit=abc&offset=-1&type=bogus&status=bad` | Zod query schema returns HTTP `400` with structured error JSON (never Prisma `NaN` / enum `500`). |
| **EC-API-02** | Participant name or team name starts with `=`, `+`, `-`, `@`, `\t`, or `\r` in CSV export | `csvEscape` prefixes dangerous leading characters with `'` before CSV quoting to prevent Excel/Sheets formula execution. |
| **EC-API-03** | `co_organizer` calls `GET /api/events/[eventId]/export` | Allowed (consistent with `requireOrganizer` which permits both `organizer` and `co_organizer`). |
| **EC-API-04** | Client exceeds API rate limit on `/api/*` | Returns HTTP `429` with `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`. |
