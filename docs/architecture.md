# Architecture

## Stack

- **Next.js 16** with App Router, Partial Prerendering (PPR), and `cacheComponents: true`
- **shadcn/ui v4** (built on Base UI, not Radix)
- **Tailwind CSS v4** with oklch color system
- **Supabase** for auth (magic link + Google + GitHub OAuth) and PostgreSQL database
- **Prisma** as ORM
- **npm workspaces** monorepo

## Monorepo Layout

```
apps/web         — Next.js frontend
packages/db      — Prisma schema and generated client
packages/shared  — Shared types and utilities (future)
```

## Role System

Panelist has two orthogonal concepts: **roles** and **admin**.

### Roles (Organizer, Participant, Judge, Mentor, Speaker)

The active role is stored in a cookie (`panelist_role`) and read by:
- **Server**: `getActiveRole()` in `role-server.ts` reads from `cookies()`
- **Client**: `useRole()` hook reads from `RoleProvider` context

Role determines which UI elements are visible via `RoleGate`:
```tsx
<RoleGate allow={["organizer"]} adminOverride>
  <CreateEventButton />
</RoleGate>
```

### Admin Mode

Admin is a **property of the user** (`isAdmin` on User model), not a role. It's a toggle:
- `isAdmin` — user has admin privileges (from DB)
- `adminEnabled` — admin has toggled the button ON (client state)
- `adminOverride` on `RoleGate` — allows admin to bypass role checks when enabled

## Auth Flow

1. User signs up/in via Supabase Auth (magic link, Google, or GitHub)
2. Supabase redirects to `/auth/callback` with code
3. Callback exchanges code for session
4. `ensureDbUser()` creates/syncs the User record in our DB
5. `syncIdentities()` syncs OAuth identities to `auth_identities` table
6. `syncProfileLinks()` auto-fills GitHub profile link from OAuth data

## Data Model Highlights

- **Soft delete**: Events have `deletedAt` — filtered from all user queries, visible in admin
- **Display name vs Full name**: `displayName` (optional) falls back to `name` (full name)
- **Audit log**: All significant actions (create, delete, restore) are recorded

## PPR (Partial Prerendering)

This app uses `cacheComponents: true` which enables PPR. Key rules:
- Never use `export const dynamic` — incompatible
- Use `connection()` from `next/server` to mark dynamic boundaries
- Wrap dynamic content in `<Suspense>` boundaries
- Dev-mode `Date.now()` warnings are expected and informational
