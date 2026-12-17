# Deployment

Panelist deploys to **Vercel** with **Neon** for PostgreSQL and auth.

## Architecture

```mermaid
graph LR
    Browser -->|HTTPS| V[Vercel]
    V -->|PostgreSQL + Auth| N[Neon]
```

| Component | Purpose |
|-----------|---------|
| [Vercel](https://vercel.com) | Hosting and serverless functions |
| [Neon](https://neon.com) | PostgreSQL database + Neon Auth |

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

| Branch | URL | Neon branch | Purpose |
|--------|-----|-------------|---------|
| feature branches | `panelist-web-git-<branch>-panelist.vercel.app` | `preview/<branch>`, created by the Neon Vercel integration | Per-PR preview |
| `staging` | [panelist-staging.vercel.app](https://panelist-staging.vercel.app) | `preview/staging`, created by the Neon Vercel integration on the first staging deploy | QA before release |
| `master` | [panelist-web.vercel.app](https://panelist-web.vercel.app) | `main` (production) | Production |

Each Neon branch has its own data and its own Neon Auth instance (`NEON_AUTH_BASE_URL`), so staging and preview sign-ins never touch production users.

Open feature PRs against `staging`. Once staging has been tested, open a release PR from `staging` into `master`. Dependabot PRs also target `staging`.

## Required Environment Variables

Configure these in **Vercel → Project Settings → Environment Variables**:

| Variable | Where to find it |
|----------|-----------------|
| `DATABASE_URL` | Set by the Neon Vercel integration (pooled connection) |
| `DATABASE_URL_UNPOOLED` | Set by the Neon Vercel integration (direct connection, Prisma CLI) |
| `NEON_AUTH_BASE_URL` | Neon Console → branch → Auth → Configuration (one per branch) |
| `NEON_AUTH_COOKIE_SECRET` | `openssl rand -base64 32` |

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
3. Connects via Neon's pooled `DATABASE_URL`

## Prisma on Vercel

Vercel's npm `allowScripts` blocks `@prisma/client`'s postinstall script. The `packages/db/package.json` includes an explicit `"postinstall": "prisma generate"` to ensure types are generated during the build.

## Local Development vs Production

| Concern | Local | Production |
|---------|-------|-----------|
| Runtime | Node.js | Vercel Serverless Functions |
| DB connection | Neon dev branch `DATABASE_URL` | Neon production branch `DATABASE_URL` (pooled) |
| Auth | Neon Auth on the dev branch | Neon Auth on the production branch |
| Assets | Dev server | Vercel CDN |
