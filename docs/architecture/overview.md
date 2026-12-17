# Architecture

## Stack Overview

| Concern | Technology | Why |
|---------|-----------|-----|
| Framework | Next.js 16 (App Router, PPR) | Server components, streaming, partial prerendering |
| UI | shadcn/ui v4 (Base UI) + Tailwind CSS v4 | Accessible primitives, utility-first styling |
| Auth | Neon Auth (Managed Better Auth) | Magic link + Google/GitHub OAuth, users stored in the same database |
| Database | PostgreSQL (Neon) | Relational model fits event/role/submission domain; branches give staging and previews their own data |
| ORM | Prisma | Type-safe queries, schema-as-code, easy migrations |
| Hosting | Vercel | Serverless deployment with auto-scaling |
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
Browser → Vercel (serverless)
            ↓
        Next.js App Router (server components)
            ↓
        Prisma → Neon PostgreSQL
```

The app connects through Neon's pooled `DATABASE_URL`. Prisma CLI commands (`db push`, migrations) use the direct `DATABASE_URL_UNPOOLED`.

## Auth Flow

1. User signs up/in via Neon Auth (magic link, Google, or GitHub) using `authClient` from `lib/neon-auth/client.ts`
2. Neon Auth redirects back to `/auth/callback`; `src/proxy.ts` (Neon Auth middleware) sets the session cookies
3. `ensureDbUser()` creates the `User` record, or re-keys a pre-Neon user to the new auth id when the provider verified the email
4. `syncIdentities()` copies linked accounts (`listAccounts`) into the `auth_identities` table
5. A linked GitHub account auto-fills the GitHub profile link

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

## Database Client

The Prisma client uses a lazy proxy pattern for initialization:

```
packages/db/src/index.ts
  → Connects via POSTGRES_URL (pooler) or DATABASE_URL (direct) using pg pool
  → Creates PrismaClient with @prisma/adapter-pg
  → Wraps in a Proxy for lazy initialization
```

See [Deployment](../guides/deployment.md) for environment setup.
