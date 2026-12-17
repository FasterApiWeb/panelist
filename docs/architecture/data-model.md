# Data Model

The complete schema lives in `packages/db/prisma/schema.prisma`. This page documents the entity relationships and design decisions.

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Session : "has"
    User ||--o{ Account : "links"
    User ||--o| Profile : "has"
    User ||--o{ EventRole : "has roles in"
    User ||--o{ Organization : "owns"
    User ||--o{ OrganizationMember : "belongs to"
    User ||--o{ Team : "captains"
    User ||--o{ TeamMember : "belongs to"
    User ||--o{ AuditLog : "performs"

    Event ||--o{ EventRole : "has"
    Event ||--o{ Track : "has"
    Event ||--o{ Rubric : "has"
    Event ||--o{ Team : "has"
    Event ||--o{ Submission : "has"
    Event ||--o{ Deadline : "has"
    Event ||--o{ Timer : "has"
    Event ||--o{ Talk : "has"
    Event ||--o{ Sponsor : "has"
    Event ||--o{ SponsorshipRequest : "receives"
    Event ||--o{ Result : "has"
    Event ||--o{ AuditLog : "records"
    Event }o--o| EventSeries : "part of"

    EventRole ||--o{ Ticket : "issues"

    Team ||--o{ TeamMember : "has"
    Team ||--o{ Submission : "submits"

    Submission ||--o{ SubmissionTrack : "entered in"
    Submission ||--o{ Assignment : "assigned to"
    Track ||--o{ SubmissionTrack : "contains"

    Assignment ||--o{ Score : "scored with"
    Assignment ||--o| Feedback : "has"
    Rubric ||--o{ Criterion : "defines"
    Criterion ||--o{ Score : "scored by"

    Result }o--|| Track : "in"
    Result }o--|| Submission : "for"
    Result ||--o{ Appeal : "appealed via"

    Organization ||--o{ OrganizationMember : "has"
    Organization ||--o{ Sponsor : "sponsors"
    Organization ||--o{ SponsorshipRequest : "requests"
```

## Domain Groups

### Users & Auth (Better Auth)

| Model | Purpose |
|-------|---------|
| `User` | Core identity — email, `emailVerified`, handle, `avatarUrl`, `dob`, `attested18PlusAt`, `isAdmin` |
| `Session` | Active Better Auth session (`token @unique`, `expiresAt`, `ipAddress`, `userAgent`) |
| `Account` | Linked Better Auth provider account (`providerId`, `accountId`, encrypted OAuth tokens) |
| `Verification` | Short-lived Better Auth verification tokens (`identifier`, `value`, `expiresAt`) for magic links |
| `Profile` | Public profile — headline, bio, skills, links, visibility |

Better Auth writes directly to `users`, `sessions`, `accounts`, and `verifications` using UUID primary keys. A single `User` can authenticate via magic link, Google, or GitHub under one account.

- **18+ Compliance (`User.attested18PlusAt`)**: Records the timestamp when a user explicitly confirms they are at least 18 years old during signup or event registration (enforced alongside `Event.minAge`, which defaults to `18`).
- **Public Profiles (`Profile`)**: 1:1 with `User`; controls `visibility` and public links (`website`, `linkedin`, `github`, `twitter`, `orcid`).

### Events & Roles

| Model | Purpose |
|-------|---------|
| `Event` | The main entity — hackathon, conference, or competition (`minAge`, `seekingSponsors`, `visibility`, `deletedAt`) |
| `EventSeries` | Groups recurring events (e.g., "HackMIT 2024", "HackMIT 2025") |
| `EventRole` | Junction table: who has what role (`EventRoleType`) and status (`EventRoleStatus`) in which event |
| `Ticket` | Event check-in pass linked to an `EventRole` with a unique 128-bit `qrCode` (`@unique`) |
| `Deadline` | Named deadlines (`registration`, `team_lock`, `submission`, `judging`) |
| `Timer` | Countdown timers with pause/resume support |
| `TimerLog` | Audit trail for timer actions |

- **Event Roles (`EventRoleType`)**: `organizer`, `co_organizer`, `judge`, `mentor`, `participant`, `speaker`, `volunteer`, and `sponsor_rep`. A user can hold multiple non-conflicting `EventRole` rows in the same event (`@@unique([eventId, userId, role])`).
- **Event Status**: Follows a state machine: `draft → open → live → grace_time → submissions_closed → judging → results → certificates` (plus `paused` and `cancelled`). See [Event Lifecycle](event-lifecycle.md).
- **Sponsor Discovery (`Event.seekingSponsors`)**: Opt-in boolean (default `false`) indicating whether a public `open`/`live` event accepts inbound `sponsor_to_event` sponsorship inquiries.
- **Soft Delete**: `Event` uses a `deletedAt` timestamp. All user-facing queries must filter with `deletedAt: null`.
- **Ticket QR Codes (`Ticket.qrCode`)**: Stored with `@unique` (`qr_code`) using 128-bit cryptographic tokens (`PNL-<32 hex chars>`).

### Teams & Submissions

| Model | Purpose |
|-------|---------|
| `Team` | A group of participants, led by a captain |
| `TeamMember` | Junction: user ↔ team |
| `Submission` | A team's project entry (`customAnswers`, `consentFlags`) |
| `SubmissionTrack` | Junction: which tracks a submission is entered in |

Submissions go through stages: `draft → submitted → shortlisted → finalist`. `Submission.consentFlags` stores explicit, default-off, revocable team consent for post-results winner contact (`sponsorContactConsent`, `preferredContactMethod`).

### Judging

| Model | Purpose |
|-------|---------|
| `Track` | A category or prize track (optionally linked to a `Rubric` and `Sponsor` via `sponsorId`) |
| `Rubric` | A scoring rubric, lockable after judging starts |
| `Criterion` | A single scoring dimension within a rubric |
| `Assignment` | Links a judge to a submission in a specific track |
| `Score` | One judge's score for one criterion on one assignment |
| `Feedback` | Written feedback from judge to team (`teamVisibleText` and organizer/judge-only `privateNote`) |
| `Conflict` | Declared or detected conflicts of interest |
| `Comparison` | Pairwise comparison (alternative to rubric scoring) |

### Results & Awards

| Model | Purpose |
|-------|---------|
| `Result` | Computed ranking: raw score, normalized score, rank |
| `Prize` | Prize definitions per track with fulfilment tracking |
| `Appeal` | Team appeals against results |
| `AudienceVote` | One vote per user per event (people's choice) |
| `Certificate` | Issued per user per event per role kind |

### Conference

| Model | Purpose |
|-------|---------|
| `Talk` | A conference talk/workshop/panel submission |
| `TalkSpeaker` | Junction: talk ↔ speaker(s) |

Talks have a CFP-style status: `submitted → accepted/rejected/waitlisted → confirmed`.

### Sponsors & Organizations

| Model | Purpose |
|-------|---------|
| `Organization` | A company/group that can sponsor events (`ownerId`, `publicSponsorProfileEnabled`, `sponsorSummary`) |
| `OrganizationMember` | Membership link between a `User` and an `Organization` (`role`: `"owner"` or `"rep"`) |
| `Sponsor` | Links an organization to an event at a tier (`status`: `"draft"` or `"confirmed"`, `confirmedAt`) |
| `SponsorshipRequest` | Bidirectional sponsorship inquiries (`direction`: `"sponsor_to_event"` or `"organizer_to_sponsor"`) |

Panelist has **no in-app payments** and **no hiring marketplace**: sponsor models store no monetary amounts, invoices, Stripe IDs, or recruiting fields.

- **Organization Ownership & Delegation**: `Organization.ownerId` tracks the owning `User` (`@map("owner_id")`), while `OrganizationMember` (`@@unique([organizationId, userId])`) delegates representation (`"owner"` or `"rep"`).
- **Opt-In Directory**: `Organization.publicSponsorProfileEnabled` defaults to `false`; only organizations that opt in appear in public sponsor discovery.
- **Draft-to-Confirmed Sponsor Flow**: Approving a `SponsorshipRequest` creates or updates a `Sponsor` record in `"draft"` status (`confirmedAt: null`). Only `"confirmed"` sponsors appear publicly on event pages.
- **Bidirectional Requests**: `SponsorshipRequest.direction` distinguishes inbound `"sponsor_to_event"` inquiries from outbound `"organizer_to_sponsor"` invitations, with optional `organizationId` and `initiatorUserId` links.

### Communications

| Model | Purpose |
|-------|---------|
| `Announcement` | Broadcast messages (optionally targeted by role, urgent/pinned) |
| `Question` | Q&A questions with upvotes |
| `Answer` | Answers to questions |
| `MentorRequest` | Help requests from teams to mentors |
| `Notification` | In-app notifications |
| `NotificationPref` | Per-user mute settings per notification type/channel |

### Moderation & Audit (MELT Events)

| Model | Purpose |
|-------|---------|
| `Report` | Content/behavior reports |
| `AuditLog` | Structured business & security audit trail (`audit_logs`) |

`AuditLog` supports MELT event observability with:
- `category` (`AuditCategory` enum, default `domain`): `auth`, `rbac`, `event`, `registration`, `judging`, `ticket`, `sponsor`, `moderation`, `admin`, `domain`
- `requestId` (`request_id`): optional correlation ID linking logs, traces, and audit events
- `before`, `after`, and `metadata` JSON columns: redacted before persistence so secrets and sensitive PII are never written to audit snapshots
- Indexes on `(eventId, at)` and `(category, at)` for fast event and security triage

## Design Decisions

### UUIDs Everywhere

All IDs use `gen_random_uuid()` generated at the database level (`@default(dbgenerated("gen_random_uuid()"))`). This avoids ID collisions in distributed systems and makes IDs non-guessable.

### snake_case Columns

Prisma fields are camelCase in TypeScript, but every multi-word field maps to snake_case in PostgreSQL via `@map()` and tables map via `@@map()`. This follows PostgreSQL conventions while keeping TypeScript idiomatic.

### Soft Delete

Only `Event` uses soft delete (`deletedAt` timestamp). Other models use cascade delete or explicit cleanup via foreign keys. The `/admin` page shows soft-deleted events for platform admins to restore.

### JSON Fields

`Submission.customAnswers`, `Submission.consentFlags`, `Profile.links`, and `AuditLog.before`/`after`/`metadata` use JSON columns for flexible structured data.

### Unique Constraints

Key uniqueness constraints prevent duplicate records and race-condition corruption:

- `User.email` and `User.handle`: globally unique identity and profile handle
- `Session.token`: unique Better Auth session token
- `Account`: unique `(providerId, accountId)` pair
- `OrganizationMember`: one membership per user per organization (`[organizationId, userId]`)
- `EventRole`: one role per user per event per role type (`[eventId, userId, role]`)
- `Sponsor`: one sponsor link per organization per event (`[eventId, organizationId]`)
- `Ticket.qrCode`: globally unique check-in token
- `TeamMember`: one membership per user per team (`[teamId, userId]`)
- `Score`: one score per assignment per criterion (`[assignmentId, criterionId]`)
- `AudienceVote`: one vote per user per event (`[eventId, userId]`)
- `SubmissionTrack`: one entry per submission per track (`[submissionId, trackId]`)
