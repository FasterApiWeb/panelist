# Panelist Operations & Developer Runbook

This runbook covers clean-state local setup (Neon or Docker Compose), environment variables, database initialization and seeding, CI/Turbopack/Playwright troubleshooting, and security/MELT operational checks.

---

## 1. Local Setup (Clean State)

### Prerequisites

- **Node.js >= 20** and **npm**
- **Option A (Hosted PostgreSQL)**: A [Neon](https://neon.com) project/branch (free tier works)
- **Option B (Local Containers)**: Docker Desktop / Docker Engine with `docker compose`

### Option A: Neon / Hosted PostgreSQL (Host Node.js)

1. **Install dependencies** (also sets up Husky git hooks via `"prepare": "husky"`):
   ```bash
   git clone https://github.com/FasterApiWeb/panelist.git
   cd panelist
   npm install
   ```
2. **Create env files** from the repository examples:
   ```bash
   cp apps/web/.env.example apps/web/.env.local
   cp packages/db/.env.example packages/db/.env
   ```
3. **Populate required values** (see [Environment Variables](#2-environment-variables)):
   - Generate `BETTER_AUTH_SECRET` with `openssl rand -base64 32`
   - Set `BETTER_AUTH_URL=http://localhost:3000`
   - Set `DATABASE_URL` (pooled Neon URL) in both `apps/web/.env.local` and `packages/db/.env`
   - Set `DATABASE_URL_UNPOOLED` (direct Neon URL) in `packages/db/.env`
4. **Generate Prisma client, push schema, and seed demo data**:
   ```bash
   npm run db:generate && npm run db:push && npm run db:seed
   ```
5. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). Without `RESEND_API_KEY`, magic-link sign-in URLs are printed directly to the dev server console.

### Option B: Docker Compose Local Stack (`docker-compose.yml`)

`docker-compose.yml` defines two services:
- `db`: `postgres:16-alpine` on port `5432` (`POSTGRES_USER=postgres`, `POSTGRES_PASSWORD=postgres`, `POSTGRES_DB=panelist`, persistent `postgres_data` volume, `pg_isready` healthcheck)
- `web`: builds `apps/web/Dockerfile` (`target: dev`), waits for `db` healthcheck, runs `npm run db:generate && npm run db:push && npm run dev` on port `3000`

**Full containerized dev (Postgres + Next.js):**
```bash
docker compose up --build
```
To seed the containerized database in another terminal:
```bash
docker compose exec web npm run db:seed
```

**Hybrid mode (Docker Postgres + host Next.js):**
```bash
docker compose up -d db
```
Then set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` to `postgresql://postgres:postgres@127.0.0.1:5432/panelist` in `apps/web/.env.local` and `packages/db/.env`, and run:
```bash
npm run db:generate && npm run db:push && npm run db:seed
npm run dev
```

---

## 2. Environment Variables

### `apps/web/.env.local` (template: `apps/web/.env.example`)

| Variable | Required | Notes |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | Yes | `openssl rand -base64 32`. Must be >= 32 characters in production/preview deployments. |
| `BETTER_AUTH_URL` | Yes (local) | `http://localhost:3000` locally; Vercel deploys fall back to `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_BRANCH_URL` if unset. |
| `DATABASE_URL` | Yes | PostgreSQL connection string (Neon pooled `-pooler` URL in deployed environments). |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional locally | Google Cloud OAuth credentials. Callback: `<BETTER_AUTH_URL>/api/auth/callback/google`. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional locally | GitHub OAuth App credentials. Callback: `<BETTER_AUTH_URL>/api/auth/callback/github`. |
| `RESEND_API_KEY` / `EMAIL_FROM` | Optional locally | Required in production/Vercel for magic-link delivery. Locally (`NODE_ENV=development` and `!VERCEL`), magic links log to stdout when unset. |
| `PLAYWRIGHT_BASE_URL` | Optional | Set when running Playwright against an already-running server (e.g., `http://127.0.0.1:3000`). |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Optional (Recommended in prod) | Enables distributed sliding-window rate limiting via Upstash Redis REST. Falls back to `InMemoryRateLimiter` when unset. |
| `OTEL_SDK_DISABLED` | Optional | Set to `"true"` in tests/offline CI (`vitest` / `next build`) to skip OpenTelemetry initialization. |

### `packages/db/.env` (template: `packages/db/.env.example`)

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled PostgreSQL URL (`-pooler` on Neon) |
| `DATABASE_URL_UNPOOLED` | Yes | Direct PostgreSQL URL used by Prisma CLI (`prisma db push`, migrations) |

---

## 3. Database Initialization & Seed Reference

Root npm workspace scripts (`package.json`):

```bash
npm run db:generate   # Generate @prisma/client from packages/db/prisma/schema.prisma
npm run db:push       # Push schema to DATABASE_URL_UNPOOLED (runs in packages/db)
npm run db:seed       # Execute packages/db/prisma/seed.ts via tsx
npm run db:studio     # Open Prisma Studio
```

> **Safety guard**: `packages/db/prisma/seed.ts` refuses to run if `VERCEL_ENV === "production"` or `PANELIST_ENV === "production"`. Never run `db:seed` against production data.

Deterministic seed fixtures (`packages/db/prisma/seed.ts`) include:
- **Personas**: `admin@panelist.dev`, `organizer@panelist.dev`, `co-organizer@panelist.dev`, `judge@panelist.dev`, `multi-role@panelist.dev`, `participant@panelist.dev`, `mentor@panelist.dev`, `speaker@panelist.dev`, `sponsor-rep@panelist.dev`, and `unattested@panelist.dev` (`attested18PlusAt: null`).
- **Events**: `demo-hackathon-2026` (public, `open`), `judging-hackathon-2026` (public, `judging`), `invite-only-summit-2026` (`invite_only`, `open`), `draft-event-2026` (public, `draft`), and `deleted-event-2026` (soft-deleted).

---

## 4. Verification Commands & CI Parity

Run the same checks enforced by `.github/workflows/ci.yml` before opening a PR:

```bash
npm run db:generate
npm run lint
npm run typecheck
OTEL_SDK_DISABLED=true npm test
npm run build
```

Pre-commit hooks (`.husky/pre-commit`) run `npx --no-install lint-staged` on staged files in `apps/web/` and `packages/shared/`.

---

## 5. Troubleshooting

### Prisma Client Not Generated / Stale Types
- **Symptom**: `Module '"@prisma/client"' has no exported member ...` during `typecheck` or `build`.
- **Fix**: Run `npm run db:generate` from the repository root (or `npx prisma generate` inside `packages/db/`). On Vercel, `packages/db/package.json` runs `"postinstall": "prisma generate"` because Vercel's npm blocks `@prisma/client`'s own postinstall.

### `next build` Fails Locally Without Production Env Vars
- **Symptom**: Better Auth or database initialization errors during build.
- **Fix**: Use dummy build-only env vars matching `.github/workflows/ci.yml`:
  ```bash
  DATABASE_URL="postgresql://placeholder:placeholder@localhost:5432/panelist" \
  DATABASE_URL_UNPOOLED="postgresql://placeholder:placeholder@localhost:5432/panelist" \
  BETTER_AUTH_SECRET="ci-placeholder-secret-not-for-production-use" \
  BETTER_AUTH_URL="http://localhost:3000" \
  OTEL_SDK_DISABLED="true" \
  npm run build
  ```

### Next.js 16 `cacheComponents: true` (PPR) & Turbopack Issues
- **Symptom**: Build error mentioning `export const dynamic` or uncached data outside `<Suspense>`.
- **Fix**: Never add `export const dynamic` or `export const revalidate` to routes. Call `await connection()` from `next/server` and wrap `cookies()`, `params`, `searchParams`, or Prisma reads in `<Suspense>`.
- **Note**: Dev-mode `Date.now()` PPR warnings in the console are expected informational messages, not failures.

### Playwright E2E Failures
- **Symptom**: `Executable doesn't exist` for Chromium.
  - **Fix**: `npx playwright install --with-deps chromium`
- **Symptom**: Port `3000` already in use or server not ready.
  - **Fix**: Either stop the existing dev server so `playwright.config.ts` starts `npm run dev`, or start the production server on `127.0.0.1:3000` and pass `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000 npm run test:e2e`.
- **Symptom**: Missing seed rows in local DB.
  - **Fix**: Run `npm run db:push && npm run db:seed` against your test Postgres instance first.

### Better Auth Magic Link / OAuth Issues
- **Magic link not arriving locally**: Check the Next.js server terminal output; when `RESEND_API_KEY` is unset locally, the verification URL is logged via `console.info`.
- **Magic link fails in production (`500` from `/api/auth/sign-in/magic-link`)**: Check the Vercel function log for `[auth] Resend rejected magic-link email`. Confirm both `RESEND_API_KEY` and `EMAIL_FROM` are set in Vercel, and that `EMAIL_FROM` uses a domain verified in Resend (for example `Panelist <login@your-domain>`). Resend's shared `onboarding@resend.dev` sender can only deliver to the Resend account owner's address, so other users' sign-in emails are rejected until a domain is verified.
- **OAuth callback mismatch**: Confirm `BETTER_AUTH_URL` matches your browser origin and the provider callback URL (`<BETTER_AUTH_URL>/api/auth/callback/google` or `/github`).

---

## 6. Security, Rate-Limit & Audit Log Operations

Reference documents: [`security/THREAT_MODEL.md`](../security/THREAT_MODEL.md) and [`security/SECURITY_CONTROLS.md`](../security/SECURITY_CONTROLS.md).

### Audit Log Inspection (`audit_logs`)

`AuditLog` rows record domain and security mutations with `category` (`auth`, `rbac`, `event`, `registration`, `judging`, `ticket`, `sponsor`, `moderation`, `admin`, `domain`), `actor_id`, `event_id`, `entity`, `entity_id`, `action`, `request_id`, and redacted `before`/`after`/`metadata` JSON snapshots.

Useful read-only triage queries (via `psql` against a non-public DB console or `npm run db:studio`):

```sql
-- Recent security/RBAC/admin events
SELECT at, category, action, entity, entity_id, actor_id, event_id, request_id
FROM audit_logs
WHERE category IN ('auth', 'rbac', 'admin', 'moderation', 'sponsor')
ORDER BY at DESC
LIMIT 50;

-- All actions for a specific event
SELECT at, category, action, entity, actor_id, request_id
FROM audit_logs
WHERE event_id = '<EVENT_UUID>'
ORDER BY at DESC;
```

### Structured Logs (`packages/shared/src/logger.ts`)

Server logs emit single-line JSON (`StructuredLogEntry`: `timestamp`, `level`, `service: "panelist-web"`, `action`, `outcome`, `requestId`, `traceId`, `actorId`, `eventId`, `durationMs`, `errorCode`, `metadata`). Sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`, `qrcode`, `email`, `phone`, `dob`, `database_url`, `better_auth_secret`, `resend_api_key`) are automatically scrubbed to `"[REDACTED]"`.

### Rate-Limit Checks

Verify rate limiting against a local server:
```bash
# Public events endpoint (public_read: 60 req / 60s)
curl -i "http://localhost:3000/api/events?limit=5"

# Invalid query params should return HTTP 400 VALIDATION_ERROR (never 500)
curl -i "http://localhost:3000/api/events?status=draft"
```
Confirm `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset` headers are present, and `429` responses include `Retry-After`. In Vercel deployments, verify `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured so limits hold across serverless instances.

### Security Incident Checklist

1. **Contain compromised sessions**: Delete active rows in `sessions` for affected `user_id`(s) or rotate `BETTER_AUTH_SECRET` in Vercel environment settings (invalidates all active Better Auth session signatures).
2. **Triage scope**: Correlate `request_id` across Vercel structured JSON logs and `audit_logs`.
3. **Abuse / moderation**: Review open `reports` and soft-deleted/flagged events via `/admin` (`User.isAdmin === true`).
4. **Rotate leaked credentials**: If any secret (`BETTER_AUTH_SECRET`, `DATABASE_URL`, `RESEND_API_KEY`, OAuth secrets, `UPSTASH_REDIS_REST_TOKEN`) is suspected exposed, rotate it at the provider immediately and redeploy. Never commit `.env.local` or `packages/db/.env`.
