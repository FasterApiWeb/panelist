# Agents Rules — Panelist

Shared repository instructions for **Claude Code**, **Google Antigravity**, Copilot, Cursor, and other AI coding agents working in this monorepo.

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
  - `lib/role.ts` — shared types/constants (importable anywhere)
  - `lib/role-server.ts` — server-only (imports `cookies`)
  - `components/layout/role-provider.tsx` — client context (writes cookie)
- **Admin mode** is a client-side toggle, not a role. `adminEnabled` means the user is admin AND has toggled it on.
- **Soft delete** pattern: `deletedAt` timestamp. Filter with `deletedAt: null`. Show deleted items only on admin page.

## Swarm Directory Ownership (Parallel Agent Guardrails)

When running multi-agent teams, strictly confine file writes to your assigned boundary:

- **Chief of Staff:** `agile/` (`BACKLOG.md`, `SPRINT_BOARD.md`, `CHANGELOG.md`)
- **Product Analyst:** `docs/specs/` (user stories, acceptance criteria, edge cases)
- **Architect:** `docs/architecture/`, `packages/shared/src/` (shared types, constants), contract files `apps/web/src/lib/validation.ts` (Zod schemas), `apps/web/src/lib/actions/shared.ts` (`ActionResult<T>`), `apps/web/src/lib/role.ts`, root configs
- **Database Engineer:** `packages/db/` (`prisma/schema.prisma`, migrations, seed scripts)
- **Backend Engineer:** `apps/web/src/lib/actions/` (except `shared.ts`), `apps/web/src/app/api/`, `apps/web/src/lib/better-auth/`, `apps/web/src/proxy.ts`, `apps/web/src/lib/role-server.ts`
- **Frontend Engineer:** `apps/web/src/app/(app)/`, `apps/web/src/app/(auth)/`, `apps/web/src/app/(info)/`, `apps/web/src/components/` (including `layout/role-provider.tsx`)
- **QA & QE Team:** `**/*.test.ts`, `**/*.test.tsx`, `apps/web/e2e/` (Playwright E2E), `apps/web/playwright.config.ts`, `apps/web/vitest.config.mts`
- **Security Reviewer:** `docs/security/` (read-only audit across all packages; veto power before merge)

`docs/specs/` and `docs/security/` don't exist yet; their owners create them on first use.

## Server Actions

All mutations go through server actions in `apps/web/src/lib/actions/`:

1. Authenticate the user
2. Validate input with Zod (schemas in `lib/validation.ts`)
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

## Testing & Verification Gate

- Unit tests with Vitest for validation schemas and pure business logic.
- Vitest config is ESM (`.mts` extension) — do not rename to `.ts`.
- Always test the golden path in the browser before marking a UI task complete.
- Run before reporting completion:
  - `npx prisma validate` (from `packages/db/`)
  - `npm run lint` and `npm run test` (from `apps/web/`)
  - `npm run build` (from `apps/web/`, must pass with `cacheComponents: true`)

## Deployment & Git Rules

- Target: **Vercel** at `https://panelist-web.vercel.app`
- Build: `npm run build` from `apps/web/`
- Database: Neon PostgreSQL (`DATABASE_URL` pooled for the app, `DATABASE_URL_UNPOOLED` for Prisma CLI)
- Auth: self-hosted Better Auth with magic link (Resend) + Google + GitHub OAuth. Users live in the app's `users` table; `sessions`, `accounts`, `verifications` are Better Auth's tables. Server: `getAuth()` in `lib/better-auth/server.ts`; browser: `authClient` in `lib/better-auth/client.ts`; route guard (cookie check only): `src/proxy.ts`
- CI/CD: feature PRs target `staging` (deploys to `panelist-staging.vercel.app`, staging Neon branch); release PRs go `staging` → `master` (production). GitHub Actions runs lint, test, build on both.
- **Git Branch Rule:** Never push directly to `master` or `staging`; create feature/fix branches targeting `staging` and never auto-delete branches after PR merge.
- Prisma: `packages/db` has a `postinstall` script that runs `prisma generate` — required because Vercel's npm blocks `@prisma/client`'s own postinstall.
- See [Deployment Guide](docs/guides/deployment.md) for secrets and environment setup.

## Role Skills

Named agent roles live in `.agents/skills/` (index: `.agents/skills/README.md`):
- **Planning & Coordination:** Chief of Staff, Product Analyst, Architect
- **Implementation:** Database Engineer, Backend Engineer, Frontend Engineer
- **Quality & Security:** Security Reviewer, QA Lead

Read the matching `SKILL.md` before doing that kind of work. Role skills add a mandate on top of `AGENTS.md`; they never override it. If a skill and `AGENTS.md` disagree, `AGENTS.md` wins and the skill gets fixed in a PR.
