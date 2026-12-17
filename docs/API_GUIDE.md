# Panelist API & Server Action Guide

This guide documents Panelist's HTTP Route Handlers under `apps/web/src/app/api/`, request/error contracts, rate-limiting headers, CSV formula neutralization, and Server Action domain boundaries under `apps/web/src/lib/actions/`.

---

## 1. Error & Rate-Limit Contracts

### Standard JSON Error Envelope (`ApiErrorResponse`)

Defined in `contracts/rate-limit.ts` and `apps/web/src/lib/auth-rbac.ts`:

```json
{
  "error": "Human-readable error message",
  "code": "VALIDATION_ERROR",
  "details": [
    {
      "field": "limit",
      "message": "limit must be between 1 and 100"
    }
  ]
}
```

| HTTP Status | `code` | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid query parameter, invalid `eventId` UUID, or unsupported `type`/`status` |
| `401` | `UNAUTHORIZED` | Missing or invalid Better Auth session |
| `403` | `FORBIDDEN` | Authenticated user lacks organizer, co-organizer, or admin permission |
| `404` | `NOT_FOUND` | Event does not exist or is soft-deleted (`deletedAt !== null`) |
| `429` | `RATE_LIMIT_EXCEEDED` | Sliding-window rate limit exceeded for the endpoint tier |

### Rate-Limit Headers & `429` Response

Implemented in `apps/web/src/lib/rate-limit.ts` (`UpstashRateLimiter` when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set; bounded `InMemoryRateLimiter` fallback locally and in CI).

Rate-limited endpoints emit these headers on responses:

| Header | Description |
| --- | --- |
| `X-RateLimit-Limit` | Maximum requests permitted in the current window |
| `X-RateLimit-Remaining` | Remaining requests in the current window (`0` when blocked) |
| `X-RateLimit-Reset` | Unix epoch timestamp (seconds) when the window resets |
| `Retry-After` | Seconds to wait before retrying (included on `429` responses) |

When a limit is exceeded, the route returns HTTP `429` with:

```json
{
  "error": "Too many requests. Please try again later.",
  "code": "RATE_LIMIT_EXCEEDED",
  "tier": "public_read",
  "retryAfterSeconds": 42
}
```

### Rate-Limit Tiers (`RATE_LIMIT_TIERS`)

| Tier ID | Limit | Window | Partition Key (`keyBy`) | Scope |
| --- | --- | --- | --- | --- |
| `public_read` | `60` | `60s` | `ip` | `GET /api/events` |
| `handle_check` | `20` | `60s` | `ip` | `GET /api/handle-check` |
| `export_csv` | `10` | `60s` | `user_and_event` (`${userId}:${eventId}`) | `GET /api/events/[eventId]/export` |
| `auth_magic_link` | `5` | `300s` | `ip` | `POST /api/auth/sign-in/magic-link` |
| `mutation_action` | `30` | `60s` | `user_or_ip` | `POST /api/auth/sign-in*` (non-magic-link) and rate-limited server actions (`registerForEvent`, `inviteToEvent`, `submitSponsorshipRequest`, `submitReport`, `castVote`, `checkIn`) |

Client IP is extracted via `extractClientIp()` (`x-real-ip` first, then the first hop of `x-forwarded-for`) and hashed with SHA-256 (`rl:<tier>:<hash32>`) before storage.

---

## 2. REST Endpoints

### `GET /api/events`

Lists publicly discoverable, non-draft, non-deleted events (`PUBLIC_EVENT_DIRECTORY_WHERE`: `deletedAt: null`, `visibility: "public"`, `status: { not: "draft" }`).

- **Source**: `apps/web/src/app/api/events/route.ts`
- **Auth**: Public (no session required)
- **Rate Limit**: `public_read` (`60` req / `60s` per IP)

#### Query Parameters

Validated via `validateEventsListQuery()` (`apps/web/src/lib/auth-rbac.ts`):

| Parameter | Type | Default | Constraints |
| --- | --- | --- | --- |
| `type` | string | *(none)* | Optional enum: `hackathon`, `conference`, `competition` |
| `status` | string | *(none)* | Optional enum: `open`, `live`, `grace_time`, `submissions_closed`, `judging`, `results`, `certificates`, `paused`, `cancelled` (`draft` is rejected with `400`) |
| `limit` | integer | `20` | Integer between `1` and `100` |
| `offset` | integer | `0` | Integer between `0` and `10000` |

#### Responses

- **`200 OK`**:
  ```json
  {
    "events": [
      {
        "id": "uuid",
        "name": "Demo Hackathon 2026",
        "slug": "demo-hackathon-2026",
        "type": "hackathon",
        "status": "open",
        "startsAt": "2026-06-01T09:00:00.000Z",
        "endsAt": "2026-06-02T17:00:00.000Z",
        "location": "San Francisco, CA",
        "isOnline": false,
        "visibility": "public",
        "topics": ["AI"],
        "coverImage": null,
        "owner": { "name": "Demo Organizer", "handle": "demo-organizer" },
        "_count": { "eventRoles": 42 }
      }
    ],
    "total": 1,
    "limit": 20,
    "offset": 0
  }
  ```
- **`400 Bad Request`**: `VALIDATION_ERROR` with `details` array when `type`, `status`, `limit`, or `offset` is invalid (for example, `status=draft`, `limit=0`, or `offset=-1`).
- **`429 Too Many Requests`**: `RATE_LIMIT_EXCEEDED` with `Retry-After` and `X-RateLimit-*` headers.

---

### `GET /api/events/[eventId]/export`

Exports event participants, judging scores, or finalized results as a sanitized CSV download.

- **Source**: `apps/web/src/app/api/events/[eventId]/export/route.ts`
- **Auth**: Required (`getUser()`). Returns `401` JSON rather than redirecting to `/login`.
- **Authorization**: Accepted `organizer` or `co_organizer` (`requireOrganizer`), `event.ownerId`, or `dbUser.isAdmin`.
- **Rate Limit**: `export_csv` (`10` req / `60s` per `${dbUser.id}:${eventId}`)

#### Path & Query Parameters

| Parameter | Location | Constraints |
| --- | --- | --- |
| `eventId` | Path | Must be a valid UUID (`isValidUuid()`) |
| `type` | Query | Zod `exportTypeSchema`: `participants` (default), `scores`, or `results` |

#### CSV Formula Neutralization (`CWE-1236`)

Every exported cell passes through `neutralizeCsvCell()` (`apps/web/src/lib/auth-rbac.ts`):
1. If the cell value (or its `trimStart()` form) begins with `=`, `+`, `-`, `@`, `\t`, or `\r`, it is prefixed with a single quote (`'`).
2. Values containing `,`, `"`, `\n`, or `\r` are wrapped in double quotes with embedded quotes escaped (`""`) per RFC 4180.
3. The download filename is sanitized (`event.slug.replace(/[^a-z0-9-]/gi, "-") || "event"`) in `Content-Disposition: attachment; filename="<slug>-<type>.csv"`.

#### Responses

- **`200 OK`**: `Content-Type: text/csv; charset=utf-8` with `X-RateLimit-*` headers.
  - `type=participants`: `Name,Email,Handle,Role,Status,Applied At`
  - `type=scores`: `Team,Judge,Criterion,Score,Feedback,Updated At` (`Feedback` exports `teamVisibleText` only — never `privateNote`)
  - `type=results`: `Rank,Team,Track,Raw Score,Normalized Score,Override Reason`
- **`400 Bad Request`**: `VALIDATION_ERROR` for invalid `eventId` UUID or invalid `type`.
- **`401 Unauthorized`**: `{ "error": "Unauthorized", "code": "UNAUTHORIZED" }` when unauthenticated.
- **`403 Forbidden`**: `{ "error": "Not authorized", "code": "FORBIDDEN" }` when the user is not an organizer, co-organizer, owner, or admin.
- **`404 Not Found`**: `{ "error": "Event not found", "code": "NOT_FOUND" }` when the event does not exist or is soft-deleted.
- **`429 Too Many Requests`**: `RATE_LIMIT_EXCEEDED`.

---

### `GET /api/handle-check`

Checks whether a user profile handle is valid and available.

- **Source**: `apps/web/src/app/api/handle-check/route.ts`
- **Auth**: Optional (if signed in, the user's own current handle still reports `available: true`)
- **Rate Limit**: `handle_check` (`20` req / `60s` per IP)

#### Query Parameters

| Parameter | Type | Constraints |
| --- | --- | --- |
| `handle` | string | 3–30 characters matching `/^[a-zA-Z0-9_-]+$/` |

#### Responses

- **`200 OK`**:
  - Too short (`< 3` chars): `{ "available": false, "reason": "too_short" }`
  - Invalid characters or `> 30` chars: `{ "available": false, "reason": "invalid_chars" }`
  - Valid handle: `{ "available": true }` or `{ "available": false }`
- **`429 Too Many Requests`**: `RATE_LIMIT_EXCEEDED` with `Retry-After` and `X-RateLimit-*` headers.

---

### `GET | POST /api/auth/[...path]`

Better Auth catch-all endpoint handling magic-link sign-in/verification, Google & GitHub OAuth callbacks, session inspection, and account linking/unlinking.

- **Source**: `apps/web/src/app/api/auth/[...path]/route.ts`, `apps/web/src/lib/better-auth/server.ts`
- **Rate Limits on `POST`**:
  - `POST /api/auth/sign-in/magic-link`: `auth_magic_link` (`5` req / `300s` per IP)
  - Other `POST /api/auth/sign-in*`: `mutation_action` (`30` req / `60s` per `auth:${ip}`)
- **Note**: Redirect targets (`next` / `callbackURL`) passed through auth flows are validated by `sanitizeNextUrl()` (`apps/web/src/lib/auth-rbac.ts`) to prevent open redirects.

---

## 3. Server Action Domain Boundaries

Mutations across the UI use Next.js Server Actions in `apps/web/src/lib/actions/`.

### Execution & Security Invariants

1. **`"use server"` Exposure Rule**: Every exported function in a `"use server"` file is an HTTP POST endpoint. Internal server helpers (`shared.ts`, `notifications-internal.ts`) intentionally omit `"use server"` so helpers like `requireOrganizer`, `assertOrganizer`, and `logAudit` are never directly callable from the browser.
2. **Standard Pipeline**:
   `requireUser()` + `ensureDbUser()` → Zod validation (`apps/web/src/lib/validation.ts`) → authorization & cross-event IDOR checks → Prisma mutation → `logAudit()` (`audit_logs`) → `revalidatePath()` → `ActionResult<T>`.
3. **Return Contract**: Actions return `ActionResult<T>`:
   ```ts
   type ActionResult<T = void> = {
     error?: string;
     success?: boolean;
   } & (T extends void ? unknown : { data?: T });
   ```

### Action Modules by Domain

| Module (`apps/web/src/lib/actions/`) | Responsibilities & Boundaries |
| --- | --- |
| `events.ts`, `event-status.ts` | `createEvent`, `deleteEvent` (draft/owner/admin soft delete), `restoreEvent` (admin-only), `duplicateEvent`, `transitionEventStatus` (state-machine validation via `VALID_STATUS_TRANSITIONS`). |
| `registration.ts` | `registerForEvent` (self-registration role allowlist `participant`/`judge`/`mentor`/`speaker`, invite-only block, 18+ age attestation, bidirectional role-conflict matrix), `inviteToEvent`, `updateRoleStatus` (owner protection & co-organizer boundaries), `withdrawRegistration`, `acceptInvitation`, `declineInvitation`. |
| `teams.ts`, `submissions.ts` | Team creation, join/leave, captain transfer, lock toggle, member removal; `createSubmission` & `updateSubmission` (verifies `trackIds` belong to `eventId`, validates `http:`/`https:` URLs). |
| `tracks.ts`, `judging.ts`, `comparisons.ts` | Track & criterion CRUD (rubric lock guards); `autoAssignJudges`, `scoreSubmission`, `finalizeResults`; `submitComparison` (verifies `winnerId`/`loserId` belong to `track.eventId` and `trackId`). |
| `appeals.ts`, `audience-vote.ts`, `certificates.ts` | Team appeals (`submitAppeal`, `decideAppeal`), 1-per-user-per-event `castVote`/`removeVote` (scoped to `eventId` & `deletedAt: null`), `issueCertificate`, `bulkIssueCertificates`, `revokeCertificate`. |
| `organizations.ts`, `sponsors.ts` | Organization CRUD (`Organization.ownerId` / `isAdmin` ownership checks) and per-event sponsorship requests & status updates (no payment or hiring marketplace fields). |
| `tickets.ts` | `issueTicket`, `bulkIssueTickets` (128-bit `PNL-<32 hex>` unique tokens), `checkIn` (organizer-scoped, non-deleted event guard, rate-limited). |
| `talks.ts` | Conference CFP (`submitTalk`, `updateTalkStatus`, `scheduleTalk`, `deleteTalk`). |
| `announcements.ts`, `qa.ts`, `mentors.ts`, `timers.ts` | Role-targeted/pinned announcements, Q&A (`askQuestion`, `answerQuestion`, `upvoteQuestion`, `deleteQuestion`), mentor queue (`requestMentor` verified against `team.eventId`, `claimMentorRequest`, `completeMentorRequest`, `cancelMentorRequest`), countdown timers. |
| `reports.ts`, `series.ts`, `profile.ts`, `notifications.ts` | Content/behavior `submitReport` & admin `resolveReport`; event series management; user profile updates (`updateProfile`); in-app notification reads (`getNotifications`, `getUnreadCount`, `markAsRead`, `markAllAsRead`). |

See [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) and [`contracts/`](../contracts/README.md) for the canonical security, sponsor, and MELT TypeScript contracts.
