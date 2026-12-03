# Agent Rules

This page is for AI coding agents (Claude Code, Copilot, Cursor, etc.) working in this repository. The canonical version lives at [`AGENTS.md`](https://github.com/FasterApiWeb/panelist/blob/master/AGENTS.md) in the repo root.

## Quick Reference

!!! danger "Security"
    - Never commit `Panelist_PRD.md`, `.env.local`, `packages/db/.env`, or any secrets
    - Never add `export const dynamic` or `export const revalidate` (incompatible with `cacheComponents: true`)

!!! warning "Next.js 16"
    - Read guides in `node_modules/next/dist/docs/` before writing code
    - Use `connection()` from `next/server` for dynamic rendering
    - Wrap pages calling `cookies()`, `params`, or Prisma in `<Suspense>`

## Before You Start

1. Read [AGENTS.md](https://github.com/FasterApiWeb/panelist/blob/master/AGENTS.md) for the full rules
2. Understand the [Architecture](../architecture/overview.md) — especially the role system and PPR rules
3. Check the [Data Model](../architecture/data-model.md) before adding or modifying database queries
4. Follow the [Conventions](conventions.md) for naming, branches, and PRs

## Common Pitfalls

| Mistake | Fix |
|---------|-----|
| Importing `cookies` in a client component file | Split into `*-server.ts` file |
| Adding `export const dynamic = "force-dynamic"` | Use `connection()` instead |
| Forgetting `deletedAt: null` in queries | Always add for `Event` queries |
| Using Radix API for shadcn components | shadcn v4 uses Base UI |
| Running `prisma db push` from root | Must run from `packages/db/` |
| Missing Prisma types on Vercel | `packages/db` has `postinstall: prisma generate` |
