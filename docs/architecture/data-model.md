# Data Model

The complete schema lives in `packages/db/prisma/schema.prisma`. This page documents the entity relationships and design decisions.

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ EventRole : "has roles in"
    User ||--o| Profile : "has"
    User ||--o{ AuthIdentity : "signed in via"
    User ||--o{ Team : "captains"
    User ||--o{ TeamMember : "belongs to"

    Event ||--o{ EventRole : "has"
    Event ||--o{ Track : "has"
    Event ||--o{ Rubric : "has"
    Event ||--o{ Team : "has"
    Event ||--o{ Submission : "has"
    Event ||--o{ Deadline : "has"
    Event ||--o{ Timer : "has"
    Event ||--o{ Talk : "has"
    Event ||--o{ Sponsor : "has"
    Event ||--o{ Result : "has"
    Event }o--o| EventSeries : "part of"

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

    Organization ||--o{ Sponsor : "sponsors"
```

## Domain Groups

### Users & Auth

| Model | Purpose |
|-------|---------|
| `User` | Core identity — email, handle, avatar, admin flag |
| `AuthIdentity` | OAuth provider link (Google, GitHub) per user |
| `Profile` | Public profile — headline, bio, skills, links |

A single `User` can authenticate via multiple providers. The `Profile` is 1:1 with `User` and controls public visibility.

### Events

| Model | Purpose |
|-------|---------|
| `Event` | The main entity — hackathon, conference, or competition |
| `EventSeries` | Groups recurring events (e.g., "HackMIT 2024", "HackMIT 2025") |
| `EventRole` | Junction table: who has what role in which event |
| `Deadline` | Named deadlines (registration, submission, judging) |
| `Timer` | Countdown timers with pause/resume support |
| `TimerLog` | Audit trail for timer actions |

**Event status** follows a state machine: `draft → open → live → grace_time → submissions_closed → judging → results → certificates`. See [Event Lifecycle](event-lifecycle.md).

**Soft delete**: Events have a `deletedAt` timestamp. All user-facing queries must filter with `deletedAt: null`.

### Teams & Submissions

| Model | Purpose |
|-------|---------|
| `Team` | A group of participants, led by a captain |
| `TeamMember` | Junction: user ↔ team |
| `Submission` | A team's project entry |
| `SubmissionTrack` | Junction: which tracks a submission is entered in |

Submissions go through stages: `draft → submitted → shortlisted → finalist`.

### Judging

| Model | Purpose |
|-------|---------|
| `Track` | A category or prize track (can have its own rubric and sponsor) |
| `Rubric` | A scoring rubric, lockable after judging starts |
| `Criterion` | A single scoring dimension within a rubric |
| `Assignment` | Links a judge to a submission in a specific track |
| `Score` | One judge's score for one criterion on one assignment |
| `Feedback` | Written feedback from judge to team |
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
| `Organization` | A company/group that can sponsor events |
| `Sponsor` | Links an org to an event at a tier |
| `SponsorshipRequest` | Inbound sponsorship inquiries |

### Communications

| Model | Purpose |
|-------|---------|
| `Announcement` | Broadcast messages (optionally targeted by role, urgent/pinned) |
| `Question` | Q&A questions with upvotes |
| `Answer` | Answers to questions |
| `MentorRequest` | Help requests from teams to mentors |
| `Notification` | In-app notifications |
| `NotificationPref` | Per-user mute settings per notification type/channel |

### Moderation & Audit

| Model | Purpose |
|-------|---------|
| `Report` | Content/behavior reports |
| `AuditLog` | Full audit trail: who did what, before/after JSON snapshots |

## Design Decisions

### UUIDs Everywhere

All IDs use `gen_random_uuid()` generated at the database level. This avoids ID collisions in distributed systems and makes IDs non-guessable.

### snake_case Columns

Prisma fields are camelCase in TypeScript, but every field maps to snake_case in PostgreSQL via `@map()`. This follows PostgreSQL conventions while keeping TypeScript idiomatic.

### Soft Delete

Only `Event` uses soft delete (`deletedAt` timestamp). Other models use cascade delete via foreign keys. The admin page shows soft-deleted events for restoration.

### JSON Fields

`Submission.customAnswers`, `Submission.consentFlags`, and `Profile.links` use JSON columns for flexible, schema-less data that varies per event or user.

### Unique Constraints

Key uniqueness constraints prevent data corruption:

- `EventRole`: one role per user per event per type
- `TeamMember`: one membership per user per team
- `Score`: one score per assignment per criterion
- `AudienceVote`: one vote per user per event
- `SubmissionTrack`: one entry per submission per track
