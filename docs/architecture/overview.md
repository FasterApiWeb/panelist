# Architecture

## Stack Overview

| Concern | Technology | Why |
|---------|-----------|-----|
| Framework | Next.js 16 (App Router, PPR) | Server components, streaming, partial prerendering |
| UI | shadcn/ui v4 (Base UI) + Tailwind CSS v4 | Accessible primitives, utility-first styling |
| Auth | Supabase Auth | Magic link + Google/GitHub OAuth, zero custom auth code |
| Database | PostgreSQL (Supabase) | Relational model fits event/role/submission domain |
| ORM | Prisma | Type-safe queries, schema-as-code, easy migrations |
| Hosting | Cloudflare Workers + Hyperdrive | Edge deployment, TCP pooling to Supabase |
| Adapter | @opennextjs/cloudflare | Bridges Next.js to Cloudflare Workers runtime |
| Testing | Vitest | Fast, ESM-native, works with our validation layer |

## Monorepo Layout

```
panelist/
├── apps/web/           → Next.js frontend (the only app for now)
├── packages/db/        → Prisma schema + generated client
├── packages/shared/    → Shared types, constants, utilities
└── docs/               → Project documentation
```

Packages are linked via npm workspaces. Import paths:
- `@panelist/db` → `packages/db/src/index.ts`
- `@panelist/shared` → `packages/shared/src/index.ts`

## Request Flow

```
Browser → Cloudflare Workers (edge)
            ↓
        Next.js App Router (server components)
            ↓
        Prisma → Hyperdrive (TCP proxy) → Supabase PostgreSQL
```

For local dev, Prisma connects directly to Supabase via `DATABASE_URL`.
In production, the Cloudflare Worker uses Hyperdrive for connection pooling.

## Auth Flow

1. User signs up/in via Supabase Auth (magic link, Google, or GitHub)
2. Supabase redirects to `/auth/callback` with an authorization code
3. Callback route exchanges the code for a session (sets cookies)
4. `ensureDbUser()` creates or syncs the `User` record in our database
5. `syncIdentities()` syncs OAuth identities to the `auth_identities` table
6. `syncProfileLinks()` auto-fills GitHub profile link from OAuth data

## Role System

Two orthogonal concepts: **roles** and **admin**.

### Roles

The active role is stored in a cookie (`panelist_role`) and read by:
- **Server**: `getActiveRole()` in `role-server.ts` reads from `cookies()`
- **Client**: `useRole()` hook reads from `RoleProvider` context

Roles gate UI visibility via `RoleGate`:
```tsx
<RoleGate allow={["organizer"]} adminOverride>
  <CreateEventButton />
</RoleGate>
```

File separation prevents server/client import contamination:
- `role.ts` — shared types and constants (importable anywhere)
- `role-server.ts` — server-only (imports `cookies`)
- `role-provider.tsx` — client context (writes the cookie)

### Admin Mode

Admin is a **property of the user** (`isAdmin` on `User` model), not a role. It's a client-side toggle:
- `isAdmin` — user has admin privileges (from DB)
- `adminEnabled` — admin has toggled the switch ON (client state)
- `adminOverride` on `RoleGate` — allows admin to bypass role checks

## Server Actions

All mutations go through server actions in `src/lib/actions/`. Shared utilities:
- `shared.ts` — `getAuthenticatedUser()`, `requireOrganizer()`, `logAudit()`
- `validation.ts` — Zod schemas for all input types

Each action follows this pattern:
1. Authenticate the user
2. Validate input with Zod
3. Check authorization (role/organizer check)
4. Perform the mutation
5. Log to audit trail
6. Revalidate affected paths

## Partial Prerendering (PPR)

This app uses `cacheComponents: true` which enables PPR.

**Rules:**
- Never use `export const dynamic` or `export const revalidate` — incompatible with `cacheComponents`
- Use `connection()` from `next/server` to signal dynamic boundaries
- Wrap every page that calls `cookies()`, `params`, or Prisma in `<Suspense>`
- Dev-mode `Date.now()` warnings are expected and informational

## Database Client (Cloudflare Workers)

The Prisma client uses a lazy proxy pattern because Cloudflare bindings aren't available at module load time:

```
packages/db/src/index.ts
  → Checks for Hyperdrive binding (Cloudflare Workers)
  → Falls back to DATABASE_URL (local dev)
  → Creates PrismaClient with @prisma/adapter-pg
  → Wraps in a Proxy for lazy initialization
```

See [Deployment](../guides/deployment.md) for the Hyperdrive configuration.
