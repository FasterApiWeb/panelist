# Deployment

Panelist deploys to **Vercel** with **Supabase PostgreSQL** as the database.

## Architecture

```mermaid
graph LR
    Browser -->|HTTPS| V[Vercel]
    V -->|PostgreSQL| SB[Supabase]
```

| Component | Purpose |
|-----------|---------|
| [Vercel](https://vercel.com) | Hosting and serverless functions |
| [Supabase](https://supabase.com) | PostgreSQL database + Auth |

## CI/CD Pipeline

Every change reaches production in three stages. GitHub Actions runs lint, typecheck, test, and build on pull requests into `staging` and `master`.

```mermaid
graph LR
    A[Feature branch] -->|PR| B[staging]
    B -->|PR after QA| C[master]
    A --> P[Preview URL]
    B --> S[panelist-staging.vercel.app]
    C --> D[panelist-web.vercel.app]
```

| Branch | URL | Supabase project | Purpose |
|--------|-----|------------------|---------|
| feature branches | `panelist-web-git-<branch>-panelist.vercel.app` | staging | Per-PR preview |
| `staging` | [panelist-staging.vercel.app](https://panelist-staging.vercel.app) | staging (`mqecwynyztjrdddjzcmn`) | QA before release |
| `master` | [panelist-web.vercel.app](https://panelist-web.vercel.app) | production (`qpostcsjoxjgghfrpbjr`) | Production |

Open feature PRs against `staging`. Once staging has been tested, open a release PR from `staging` into `master`. Dependabot PRs also target `staging`.

## Required Environment Variables

Configure these in **Vercel → Project Settings → Environment Variables**:

| Variable | Where to find it |
|----------|-----------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard → Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase dashboard → Settings → API → anon public key |
| `POSTGRES_URL` | Auto-set by Supabase-Vercel integration (connection pooler) |
| `DATABASE_URL` | Supabase dashboard → Settings → Database → Connection string (local dev) |

!!! warning "Security"
    Never commit `.env.local` or `packages/db/.env` to git. The `.gitignore` already excludes them.

## Manual Deploy

Vercel handles deploys automatically via GitHub integration. To trigger a manual redeploy, push to `staging` or `master`, or use the Vercel dashboard.

For local builds:

```bash
cd apps/web
npm run build
```

## Database Client

The Prisma client in `packages/db/src/index.ts` uses a lazy proxy pattern:

1. At module load time, a `Proxy` is created
2. On first database access, the proxy initializes the real `PrismaClient` with a `pg` pool
3. Connects via `POSTGRES_URL` (connection pooler, production) or `DATABASE_URL` (direct, local dev)
4. Overrides `sslmode` to `no-verify` for Supabase pooler compatibility

## Prisma on Vercel

Vercel's npm `allowScripts` blocks `@prisma/client`'s postinstall script. The `packages/db/package.json` includes an explicit `"postinstall": "prisma generate"` to ensure types are generated during the build.

## Local Development vs Production

| Concern | Local | Production |
|---------|-------|-----------|
| Runtime | Node.js | Vercel Serverless Functions |
| DB connection | Direct `DATABASE_URL` | `POSTGRES_URL` (connection pooler) |
| Auth | Supabase (same) | Supabase (same) |
| Assets | Dev server | Vercel CDN |
