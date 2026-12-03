# Quick Start

## Prerequisites

- Node.js >= 20
- A [Supabase](https://supabase.com) project (free tier works)

## 1. Clone and install

```bash
git clone https://github.com/FasterApiWeb/panelist.git
cd panelist
npm install
```

## 2. Configure environment

```bash
cp apps/web/.env.example apps/web/.env.local
# Edit with your Supabase credentials

cp packages/db/.env.example packages/db/.env
# Edit with your database URL
```

| Variable | Where | Description |
|----------|-------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | `apps/web/.env.local` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `apps/web/.env.local` | Supabase anon/public key |
| `DATABASE_URL` | `packages/db/.env` | PostgreSQL connection string |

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
