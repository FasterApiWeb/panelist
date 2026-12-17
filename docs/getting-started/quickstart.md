# Quick Start

## Prerequisites

- Node.js >= 20
- A [Neon](https://neon.com) project, or any PostgreSQL database (free tier works)

## 1. Clone and install

```bash
git clone https://github.com/FasterApiWeb/panelist.git
cd panelist
npm install
```

## 2. Configure environment

```bash
cp apps/web/.env.example apps/web/.env.local
# Edit with your auth secret and database credentials

cp packages/db/.env.example packages/db/.env
# Edit with your database URL
```

| Variable | Where | Description |
|----------|-------|-------------|
| `BETTER_AUTH_SECRET` | `apps/web/.env.local` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `apps/web/.env.local` | `http://localhost:3000` locally |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `apps/web/.env.local` | Optional locally; Google Cloud OAuth client |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | `apps/web/.env.local` | Optional locally; GitHub OAuth App |
| `RESEND_API_KEY` / `EMAIL_FROM` | `apps/web/.env.local` | Optional locally: without them, magic links are printed to the dev server log |
| `DATABASE_URL` | `apps/web/.env.local`, `packages/db/.env` | Neon pooled connection string |
| `DATABASE_URL_UNPOOLED` | `packages/db/.env` | Neon direct connection string (schema pushes) |

## 3. Push database schema

```bash
npm run db:push
```

## 4. Start dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Available Commands

```bash
npm run dev          # Start dev server (port 3000)
npm run build        # Production build
npm run lint         # ESLint
npm run typecheck    # TypeScript type check
npm test             # Run tests (Vitest)
npm run test:e2e     # Run E2E tests (Playwright)
npm run test:e2e:ui  # Run E2E tests with Playwright UI
npm run db:push      # Sync Prisma schema to database
npm run db:studio    # Open Prisma Studio
```
