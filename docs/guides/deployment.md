# Deployment

Panelist deploys to **Vercel** with **Neon** for PostgreSQL and self-hosted Better Auth.

## Architecture

```mermaid
graph LR
    Browser -->|HTTPS| V[Vercel]
    V -->|PostgreSQL + Auth| N[Neon]
    V -.->|Optional Rate Limits| U[Upstash Redis]
    V -.->|Magic Links| R[Resend]
```

| Component | Purpose |
|-----------|---------|
| [Vercel](https://vercel.com) | Hosting, serverless functions, Analytics, Speed Insights, OpenTelemetry |
| [Neon](https://neon.com) | PostgreSQL database (application data, Better Auth users/sessions, audit logs) |
| [Resend](https://resend.com) | Magic-link emails |
| [Upstash Redis](https://upstash.com) | Optional distributed sliding-window rate limiting across serverless instances |

## CI/CD Pipeline

Every change reaches production in three stages. GitHub Actions (`.github/workflows/ci.yml`) runs lint, typecheck, Vitest unit tests, production build, and Playwright E2E against a `postgres:16` service container on pull requests into `staging` and `master`.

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
| feature branches | `panelist-web-git-<branch>-panelist.vercel.app` | `staging` (shared) | Per-PR preview |
| `staging` | [panelist-staging.vercel.app](https://panelist-staging.vercel.app) | `staging` | QA before release |
| `master` | [panelist-web.vercel.app](https://panelist-web.vercel.app) | `main` | Production |

Neon has exactly two branches: `main` for production and `staging` for everything else. The Neon integration is connected to **Production only**, with automatic preview branching **off** (Vercel → Storage → Neon database → Projects → ⋮ → Update Project Connection), so no `preview/<branch>` databases are created; turning it back on would recreate them and override the `staging` mapping. Staging and preview sign-ins never touch production users.

Open feature PRs against `staging`. Once staging has been tested, open a release PR from `staging` into `master`. Dependabot PRs also target `staging`.

## Required Environment Variables

Configure these in **Vercel → Project Settings → Environment Variables**:

| Variable | Where to find it |
|----------|-----------------|
| `DATABASE_URL` | Pooled Neon connection. Production: `main` branch (set by the Neon integration). Preview + Development: `staging` branch (set by hand) |
| `DATABASE_URL_UNPOOLED` | Direct Neon connection for the Prisma CLI, split the same way |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32`, >= 32 chars, different per environment |
| `BETTER_AUTH_URL` | Production: `https://panelist-web.vercel.app`; staging: `https://panelist-staging.vercel.app`; previews fall back to `VERCEL_BRANCH_URL` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google Cloud OAuth client |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth App (one per environment: an app has a single callback URL) |
| `RESEND_API_KEY` / `EMAIL_FROM` | Resend API key and a sender on a verified domain |
| `CONTACT_EMAIL` | Public contact address shown on `/contact`, `/privacy` and `/terms`; read at build time, so redeploy after changing it. Without it those pages say the address is coming soon |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Optional; Upstash Redis REST credentials for distributed API/action rate limiting |
| `OTEL_SDK_DISABLED` | Optional; set `"true"` to disable `@vercel/otel` tracing in non-Node or offline test runs |

### Variables the Neon integration adds

The Neon Vercel Marketplace integration copies one variable set per Neon feature into the project, whether or not the app uses it. The app reads only `DATABASE_URL` and `DATABASE_URL_UNPOOLED` from that set; Prisma (`packages/db/prisma/schema.prisma`) and `lib/better-auth/server.ts` use nothing else.

| Variables | Source | Used |
|-----------|--------|------|
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Neon connection strings | Yes |
| `PG*`, `POSTGRES_*`, `NEON_PROJECT_ID` | The same connection, in other client formats | No |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`, `VITE_NEON_AUTH_URL` | Managed Neon Auth (disabled; we self-host Better Auth) | No |
| `NEON_DATA_API_URL` | Neon Data API (disabled) | No |
| `NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN` | Neon AI Gateway | No |
| `AWS_*` | Neon object storage (no buckets) | No |

`DATABASE_URL` and `DATABASE_URL_UNPOOLED` have two entries each: the integration's value scoped to **Production** (Neon `main`) and a hand-set value scoped to **Preview** and **Development** (Neon `staging`). Never widen the production entry to Preview; feature-PR previews would then write to the production database.

The unused variables can be deleted from **Vercel → Settings → Environment Variables**. The integration may add them again if the Neon store is reconnected, which is harmless.

!!! warning "Security"
    Never commit `.env.local` or `packages/db/.env` to git. The `.gitignore` already excludes them. See [Security Policy](../../SECURITY.md) and [Runbook](../RUNBOOK.md) for incident response and operational checks.

## Manual Deploy

Vercel handles deploys automatically via GitHub integration. To trigger a manual redeploy, push to `staging` or `master`, or use the Vercel dashboard.

For local builds:

```bash
npm run db:generate
npm run build
```

## Schema Changes

Deploys never apply `schema.prisma`. Apply it to the target Neon branch **before** merging, so code never runs ahead of its columns:

1. Generate the SQL against the target branch (`staging` for PRs into `staging`, `main` for release PRs into `master`), from `packages/db/`:
   ```bash
   npx prisma migrate diff --from-url "$TARGET_DATABASE_URL_UNPOOLED" --to-schema-datamodel prisma/schema.prisma --script > change.sql
   ```
2. Review `change.sql`. Anything that drops or rewrites data needs a backfill plan first.
3. Apply it: `npx prisma db execute --url "$TARGET_DATABASE_URL_UNPOOLED" --file change.sql`.
4. Re-run the **Schema drift** check on the PR and merge once it's green.

The **Schema drift** workflow (`.github/workflows/schema-drift.yml`) runs on PRs into `staging` and `master` that change `schema.prisma`, and fails while the target database is behind. It reads two repository secrets: `STAGING_SCHEMA_CHECK_URL` and `PROD_SCHEMA_CHECK_URL`. Each holds an unpooled connection string for a **read-only** Neon role on that branch.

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
| Runtime | Node.js (host or Docker Compose) | Vercel Serverless Functions |
| DB connection | Neon dev branch or local Docker Postgres (`DATABASE_URL`) | Neon production branch `DATABASE_URL` (pooled) |
| Auth | Better Auth; magic links printed to the dev log | Better Auth; magic links sent by Resend |
| Rate limiting | Bounded in-memory sliding window (unless Upstash env vars set) | Upstash Redis REST (`InMemoryRateLimiter` fallback if unset) |
| Assets | Dev server | Vercel CDN |
