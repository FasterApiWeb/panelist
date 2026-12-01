# Agents Rules — Panelist

Rules for AI agents (Claude Code, Copilot, Cursor, etc.) working in this repository.

## General

- **Never commit or push** `Panelist_PRD.md`, `.env.local`, `packages/db/.env`, or any file containing secrets.
- **Never add** `export const dynamic` or `export const revalidate` route segment config — this project uses `cacheComponents: true` which is incompatible with those.
- Use `connection()` from `next/server` to signal dynamic rendering in PPR mode.
- Wrap every page that calls `cookies()`, `params`, or Prisma in a `<Suspense>` boundary.
- This project uses **Next.js 16** with breaking changes — read guides in `node_modules/next/dist/docs/` before writing code.

## Architecture

- **Monorepo** with npm workspaces: `apps/web`, `packages/db`, `packages/shared`.
- **shadcn/ui v4** uses Base UI, not Radix. Use `nativeButton` for native `<button>` elements. Pass `label` prop to `SelectItem` for display text.
- **Role system**: cookies (server) + React context (client). Never import `next/headers` in files that client components import.
  - `role.ts` — shared types/constants (importable anywhere)
  - `role-server.ts` — server-only (imports `cookies`)
  - `role-provider.tsx` — client context (writes cookie)
- **Admin mode** is a client-side toggle, not a role. `adminEnabled` means the user is admin AND has toggled it on.
- **Soft delete** pattern: `deletedAt` timestamp. Filter with `deletedAt: null`. Show deleted items only on admin page.

## Database

- Run `npx prisma db push` from `packages/db/` to sync schema to Supabase.
- Always add `@map("snake_case")` for new fields to keep PostgreSQL column names snake_case.
- Add `deletedAt: null` filter to all user-facing queries for models with soft delete.

## Code Style

- No comments unless the WHY is non-obvious.
- Prefer editing existing files over creating new ones.
- No feature flags or backwards-compatibility shims.
- Keep server and client concerns separated — no `"use client"` in files that need server APIs.

## Testing

- PPR dev-mode `Date.now()` warnings are expected informational messages — not errors.
- Always test the golden path in the browser before marking a UI task complete.

## Deployment

- Target: Cloudflare Pages
- Build: `npm run build` from root
- Database: Supabase PostgreSQL (remote)
- Auth: Supabase Auth with magic link + Google + GitHub OAuth
