# Agents Rules — Panelist

Rules for AI agents (Claude Code, Copilot, Cursor, etc.) working in this repository.

> **Full documentation**: run `mkdocs serve` or see the `docs/` directory.
> Key references: [Architecture](docs/architecture/overview.md) · [Data Model](docs/architecture/data-model.md) · [Conventions](docs/contributing/conventions.md) · [Deployment](docs/guides/deployment.md)

## Security — Read First

- **Never commit or push** `Panelist_PRD.md`, `.env.local`, `packages/db/.env`, or any file containing secrets.
- **Never add** `export const dynamic` or `export const revalidate` route segment config — this project uses `cacheComponents: true` which is incompatible with those.
- `DATABASE_URL` is set as a Vercel environment variable — never log or expose it in build output.

## Framework — Next.js 16

- This project uses **Next.js 16** with breaking changes — read guides in `node_modules/next/dist/docs/` before writing code.
- Use `connection()` from `next/server` to signal dynamic rendering in PPR mode.
- Wrap every page that calls `cookies()`, `params`, or Prisma in a `<Suspense>` boundary.
- PPR dev-mode `Date.now()` warnings are expected informational messages — not errors.

## Architecture

- **Monorepo** with npm workspaces: `apps/web`, `packages/db`, `packages/shared`.
- Import paths: `@panelist/db`, `@panelist/shared`.
- **shadcn/ui v4** uses Base UI, not Radix. Use `nativeButton` for native `<button>` elements. Pass `label` prop to `SelectItem` for display text.
- **Role system**: cookies (server) + React context (client). Never import `next/headers` in files that client components import.
  - `role.ts` — shared types/constants (importable anywhere)
  - `role-server.ts` — server-only (imports `cookies`)
  - `role-provider.tsx` — client context (writes cookie)
- **Admin mode** is a client-side toggle, not a role. `adminEnabled` means the user is admin AND has toggled it on.
- **Soft delete** pattern: `deletedAt` timestamp. Filter with `deletedAt: null`. Show deleted items only on admin page.

## Server Actions

All mutations go through server actions in `apps/web/src/lib/actions/`:

1. Authenticate the user
2. Validate input with Zod (schemas in `validation.ts`)
3. Check authorization (role/organizer check)
4. Perform the mutation
5. Log to audit trail
6. Revalidate affected paths

Always return `ActionResult<T>` type from `shared.ts`.

## Database

- Run `npx prisma db push` from `packages/db/` to sync schema to Neon (uses `DATABASE_URL_UNPOOLED`).
- Always add `@map("snake_case")` for new fields to keep PostgreSQL column names snake_case.
- Use `@default(dbgenerated("gen_random_uuid()"))` for IDs.
- Add `deletedAt: null` filter to all user-facing queries for models with soft delete.
- See [Data Model](docs/architecture/data-model.md) for entity relationships and design decisions.

## Code Style

- No comments unless the WHY is non-obvious.
- Prefer editing existing files over creating new ones.
- No feature flags or backwards-compatibility shims.
- Keep server and client concerns separated — no `"use client"` in files that need server APIs.
- One component per file, colocate tests next to source.
- See [Conventions](docs/contributing/conventions.md) for naming, branch, and PR conventions.

## Testing

- Unit tests with Vitest for validation schemas and pure business logic.
- Always test the golden path in the browser before marking a UI task complete.
- Vitest config is ESM (`.mts` extension) — do not rename to `.ts`.

## Deployment

- Target: **Vercel** at `https://panelist-web.vercel.app`
- Build: `npm run build` from `apps/web/`
- Database: Neon PostgreSQL (`DATABASE_URL` pooled for the app, `DATABASE_URL_UNPOOLED` for Prisma CLI)
- Auth: self-hosted Better Auth with magic link (Resend) + Google + GitHub OAuth. Users live in the app's `users` table; `sessions`, `accounts`, `verifications` are Better Auth's tables. Server: `getAuth()` in `lib/better-auth/server.ts`; browser: `authClient` in `lib/better-auth/client.ts`; route guard (cookie check only): `src/proxy.ts`
- CI/CD: feature PRs target `staging` (deploys to `panelist-staging.vercel.app`, staging Neon branch); release PRs go `staging` → `master` (production). GitHub Actions runs lint, test, build on both
- Prisma: `packages/db` has a `postinstall` script that runs `prisma generate` — required because Vercel's npm blocks `@prisma/client`'s own postinstall
- See [Deployment Guide](docs/guides/deployment.md) for secrets and environment setup.

## Role Skills

Named agent roles live in `.agents/skills/` (index: `.agents/skills/README.md`):
Architect, Security Reviewer, QA Lead, and Chief of Staff. Read the role's
`SKILL.md` before doing that kind of work. Role skills add a mandate on top of
this file; they never override it. If a skill and this file disagree, this
file wins and the skill gets fixed in a PR.
