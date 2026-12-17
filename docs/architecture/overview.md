# Architecture

## Stack Overview

| Concern | Technology | Why |
|---------|-----------|-----|
| Framework | Next.js 16 (App Router, PPR) | Server components, streaming, partial prerendering (`cacheComponents: true`) |
| UI | shadcn/ui v4 (Base UI) + Tailwind CSS v4 | Accessible primitives, utility-first styling |
| Auth | Better Auth (self-hosted) | Magic link + Google/GitHub OAuth, no per-user fees, users stored in `users` |
| Database | PostgreSQL (Neon) | Relational model fits event/role/submission domain; branches isolate staging and previews |
| ORM | Prisma | Type-safe queries, schema-as-code, `@prisma/adapter-pg` connection pooling |
| Hosting | Vercel | Serverless deployment with auto-scaling |
| Testing | Vitest + Playwright | Fast ESM unit tests + browser E2E verification |

## Monorepo Layout

```
panelist/
├── apps/web/           → Next.js application (pages, API routes, server actions)
├── packages/db/        → Prisma schema, seed script, and generated client
├── packages/shared/    → Shared types, constants, and structured JSON logger
├── contracts/          → Cross-team TypeScript contracts (visibility, RBAC, rate-limit, sponsors, MELT)
├── security/           → Threat model, security controls, and audit log
└── docs/               → Project documentation (MkDocs)
```

Packages are linked via npm workspaces:
- `@panelist/db` → `packages/db/src/index.ts`
- `@panelist/shared` → `packages/shared/src/index.ts`

## Request & Security Flow

```
Browser → Next.js Proxy (apps/web/src/proxy.ts)
            ├── Optimistic session cookie check (redirects with sanitized ?next=)
            ├── Content-Security-Policy header (SHA-256 theme script hash)
            ↓
        App Router Pages / API Routes / Server Actions
            ├── Rate limiting (apps/web/src/lib/rate-limit.ts)
            ├── Session verification (getUser / requireUser)
            ├── Visibility & RBAC checks (visibility.ts, auth-rbac.ts)
            ↓
        Prisma Lazy Proxy → Neon PostgreSQL (or local Docker Postgres)
```

The app connects through Neon's pooled `DATABASE_URL`. Prisma CLI commands (`db push`, migrations) use the direct `DATABASE_URL_UNPOOLED`.

## Auth Flow

1. User signs up/in with `authClient` from `apps/web/src/lib/better-auth/client.ts` (magic link, Google, or GitHub) after confirming 18+ eligibility.
2. Better Auth's handler at `/api/auth/[...path]` creates or finds the row in `users` by email, stores linked providers in `accounts`, and sets a session cookie backed by `sessions`.
3. Magic-link emails go through Resend (`apps/web/src/lib/better-auth/email.ts`); in local development without `RESEND_API_KEY` (and outside Vercel), the link is printed to the server log.
4. `apps/web/src/proxy.ts` redirects unauthenticated requests on protected routes to `/login?next=...` using `sanitizeNextUrl()` to prevent open redirects. Because `proxy.ts` only checks cookie presence, every protected page, API route, and server action verifies the session server-side via `getUser()` / `requireUser()`.
5. Linking a GitHub account fills the GitHub profile link (`apps/web/src/lib/better-auth/github-profile.ts`).

## Role System

Two orthogonal concepts: **UI active role** and **server-enforced authorization**.

### UI Active Role

The active UI perspective is stored in a cookie (`panelist_role`) and read by:
- **Server**: `getActiveRole()` in `role-server.ts` reads from `cookies()`
- **Client**: `useRole()` hook reads from `RoleProvider` context

Roles gate UI navigation affordances via `RoleGate`:
```tsx
<RoleGate allow={["organizer"]} adminOverride>
  <CreateEventButton />
</RoleGate>
```

File separation prevents server/client import contamination:
- `role.ts` — shared types and constants (importable anywhere)
- `role-server.ts` — server-only (imports `cookies`)
- `role-provider.tsx` — client context (writes the cookie)

`panelist_role` is strictly a UI preference and never grants server-side permissions.

### Event Authorization & Admin Mode

- **Event Roles (`EventRole`)**: Stored in `event_roles` (`organizer`, `co_organizer`, `judge`, `mentor`, `participant`, `speaker`, `volunteer`, `sponsor_rep`) with status (`applied`, `invited`, `accepted`, `rejected`, `waitlisted`). Multi-role resolution (`resolveUserEventRoles` in `apps/web/src/lib/visibility.ts`) evaluates all accepted roles rather than picking a single role.
- **Event Visibility (`canViewEvent`)**: Central server predicate enforcing `deletedAt === null`, `draft` visibility (owner/organizers/admin), and `invite_only` visibility across pages and API routes.
- **Admin Mode**: `User.isAdmin` is stored in PostgreSQL; the UI gates admin navigation behind a client `adminEnabled` toggle, while server-side admin actions verify `dbUser.isAdmin` directly.

## Server Actions

Mutations go through server actions in `apps/web/src/lib/actions/`. Shared internal helpers live in `shared.ts` (without `"use server"`, so they are never exposed as client-callable endpoints):
- `shared.ts` — `getAuthenticatedUser()`, `requireOrganizer()`, `requireOrganizerOrFail()`, `assertOrganizer()`, `logAudit()`
- `validation.ts` — Zod schemas for action inputs

Each action follows this pattern:
1. Authenticate the user (`requireUser` + `ensureDbUser`)
2. Validate input with Zod
3. Check authorization (role, ownership, cross-event IDOR, and rate limits where applicable)
4. Perform the mutation
5. Log to `audit_logs`
6. Revalidate affected paths and return `ActionResult<T>`

See [API Guide](../API_GUIDE.md) for REST endpoints, error schemas, rate limits, and server action domain boundaries.

## Observability (MELT)

- **Metrics**: `@vercel/analytics` and `@vercel/speed-insights` (with matching CSP rules in `proxy.ts`).
- **Events**: `AuditLog` (`audit_logs`) with `AuditCategory`, optional `requestId`, and redacted `before`/`after`/`metadata` snapshots.
- **Logs**: Zero-dependency structured JSON logger (`packages/shared/src/logger.ts`) with recursive redaction of secrets and PII (`redactTelemetryObject`).
- **Traces**: OpenTelemetry instrumentation via `@vercel/otel` (`serviceName: "panelist-web"`).

## Partial Prerendering (PPR)

This app uses `cacheComponents: true` in `apps/web/next.config.ts`, which enables PPR.

**Rules:**
- Never use `export const dynamic` or `export const revalidate` — incompatible with `cacheComponents`
- Use `connection()` from `next/server` to signal dynamic boundaries
- Wrap every page that calls `cookies()`, `params`, or Prisma in `<Suspense>`
- Dev-mode `Date.now()` warnings are expected and informational

**Not-found status (decision, #65):** a page that calls `notFound()` inside a Suspense boundary (for example a missing, draft or private `/events/<slug>`) returns **HTTP 200** with the not-found UI and `<meta name="robots" content="noindex">`, because the prerendered shell has already committed the status. Search engines honor the `noindex`, and event existence still can't be enumerated. A real 404 would need a database lookup in `proxy.ts` on every `/events/*` request, which we don't do. JSON API routes (`/api/events/...`) still return real 404s. E2E accepts either form (`apps/web/e2e/helpers/assertions.ts`).

## Database Client

The Prisma client uses a lazy proxy pattern for initialization:

```
packages/db/src/index.ts
  → Connects via DATABASE_URL (Neon pooled connection or local Postgres) using pg pool
  → Creates PrismaClient with @prisma/adapter-pg
  → Wraps in a Proxy for lazy initialization
```

See [Deployment](../guides/deployment.md) and [Runbook](../RUNBOOK.md) for environment setup and operations.
