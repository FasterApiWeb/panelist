<p align="center">
  <h1 align="center">Panelist</h1>
  <p align="center">The open-source judging platform for hackathons, conferences, and competitions.</p>
  <p align="center">
    <a href="https://github.com/FasterApiWeb/panelist/actions/workflows/ci.yml"><img src="https://github.com/FasterApiWeb/panelist/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
    <a href="https://panelist-web.vercel.app"><img src="https://img.shields.io/badge/deploy-vercel-black?logo=vercel" alt="Deploy"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="License: MIT"></a>
    <a href="https://github.com/FasterApiWeb/panelist/releases"><img src="https://img.shields.io/github/v/release/FasterApiWeb/panelist?include_prereleases&sort=semver" alt="Release"></a>
    <a href="https://github.com/FasterApiWeb/panelist/issues"><img src="https://img.shields.io/github/issues/FasterApiWeb/panelist" alt="Issues"></a>
    <a href="https://github.com/FasterApiWeb/panelist/pulls"><img src="https://img.shields.io/github/issues-pr/FasterApiWeb/panelist" alt="PRs"></a>
  </p>
  <p align="center">
    <a href="https://panelist-web.vercel.app">Live App</a> ·
    <a href="https://fasterapiweb.github.io/panelist/">Documentation</a> ·
    <a href="CONTRIBUTING.md">Contributing</a> ·
    <a href="CHANGELOG.md">Changelog</a>
  </p>
</p>

---

**Panelist** is a free, hobby, open-source platform for users **18+** where organizers run events end to end, participants register and submit projects, judges score with rubrics, and everyone builds a verified public profile. Every role — organizer, co-organizer, judge, mentor, participant, speaker, volunteer, and sponsor representative — lives under a single account. Panelist processes **no in-app payments** and is **not a hiring marketplace**: sponsorship arrangements happen off-platform, and sponsors can contact winners only with explicit, revocable team consent.

## Features

| Feature | Status |
|---------|--------|
| Multi-auth (magic link, Google, GitHub) + 18+ attestation | Done |
| Event CRUD with full lifecycle | Done |
| Role-based UI with admin toggle | Done |
| Event status machine (draft → certificates) | Done |
| Track and rubric management | Done |
| Participant registration & role conflict enforcement | Done |
| Team formation | Done |
| Submission system | Done |
| Judge assignment, scoring, and pairwise comparison | Done |
| Soft delete with admin restore | Done |
| Dark mode | Done |
| Audit logging (MELT categories & redacted snapshots) | Done |
| CI/CD with auto-deploy & Playwright E2E | Done |
| Results and leaderboard | Done |
| Certificate generation | Done |
| Timer management | Done |
| Notifications | Done |
| Public user profiles | Done |
| Conference CFP management | Done |
| Organization & sponsorship management (no payments) | Done |
| Ticket and QR check-in system | Done |
| Event series | Done |
| Rate-limited API routes & CSV formula neutralization | Done |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Next.js 16](https://nextjs.org) (App Router, PPR) |
| UI | [shadcn/ui v4](https://ui.shadcn.com) (Base UI) + [Tailwind CSS v4](https://tailwindcss.com) |
| Auth | [Better Auth](https://www.better-auth.com) (magic link + OAuth) |
| Database | PostgreSQL ([Neon](https://neon.com) or local Docker Postgres) |
| ORM | [Prisma](https://www.prisma.io) |
| Hosting | [Vercel](https://vercel.com) |
| Monorepo | npm workspaces |
| Testing | [Vitest](https://vitest.dev) + [Playwright](https://playwright.dev) |
| CI/CD | GitHub Actions |

## Quick Start

### Prerequisites

- Node.js >= 20
- A [Neon](https://neon.com) project (free tier works), or Docker (`docker compose`) for a local PostgreSQL 16 container

### 1. Clone and install

```bash
git clone https://github.com/FasterApiWeb/panelist.git
cd panelist
npm install
```

### 2. Configure environment

```bash
cp apps/web/.env.example apps/web/.env.local
# Edit with your auth secret and database credentials

cp packages/db/.env.example packages/db/.env
# Edit with your database URLs (pooled + unpooled)
```

| Variable | Where | Description |
|----------|-------|-------------|
| `BETTER_AUTH_SECRET` | `apps/web/.env.local` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `apps/web/.env.local` | `http://localhost:3000` locally |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `apps/web/.env.local` | Optional locally; Google Cloud OAuth client |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | `apps/web/.env.local` | Optional locally; GitHub OAuth App |
| `RESEND_API_KEY` / `EMAIL_FROM` | `apps/web/.env.local` | Optional locally: without them, magic links are printed to the dev server log |
| `DATABASE_URL` | `apps/web/.env.local`, `packages/db/.env` | PostgreSQL connection string (pooled on Neon) |
| `DATABASE_URL_UNPOOLED` | `packages/db/.env` | Direct PostgreSQL connection string for Prisma CLI |

### 3. Generate Prisma client, push schema, and seed demo data

```bash
npm run db:generate && npm run db:push && npm run db:seed
```

### 4. Start dev server

```bash
npm run dev
```

Or run the containerized Postgres + Next.js stack with Docker Compose:

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). See [docs/RUNBOOK.md](docs/RUNBOOK.md) for full setup and troubleshooting details.

## Project Structure

```
panelist/
├── apps/web/                    # Next.js application
│   ├── src/
│   │   ├── app/                 # App Router pages & API routes
│   │   │   ├── (app)/           # Authenticated & event pages
│   │   │   ├── (auth)/          # Login / signup
│   │   │   ├── (info)/          # About, privacy, terms, contact
│   │   │   └── api/             # REST & Better Auth route handlers
│   │   ├── components/
│   │   │   ├── ui/              # shadcn/ui primitives (Base UI)
│   │   │   ├── layout/          # Header, role system, theme
│   │   │   ├── events/          # Event-specific components
│   │   │   └── settings/        # Profile & account
│   │   └── lib/
│   │       ├── actions/         # Server actions
│   │       ├── better-auth/     # Better Auth server, browser client, emails
│   │       ├── visibility.ts    # Event visibility & multi-role helpers
│   │       ├── auth-rbac.ts     # RBAC, redirects, CSV & query validation
│   │       ├── rate-limit.ts    # Sliding-window rate limiter
│   │       ├── validation.ts    # Zod schemas
│   │       └── auth.ts          # Auth helpers
│   ├── e2e/                     # E2E tests (Playwright)
│   └── vitest.config.mts        # Unit test config
├── packages/
│   ├── db/                      # Prisma schema, seed script, and client
│   │   └── prisma/schema.prisma
│   └── shared/                  # Shared types, constants & JSON logger
├── contracts/                   # Shared TypeScript contracts
├── security/                    # Threat model, security controls & audit log
├── docs/                        # Documentation (MkDocs & engineering specs)
├── docker-compose.yml           # Local PostgreSQL 16 + web dev container
└── .github/workflows/ci.yml     # CI/CD pipeline
```

## Development

```bash
npm run dev          # Start dev server (port 3000)
npm run build        # Production build
npm run lint         # ESLint
npm run typecheck    # TypeScript type check
npm test             # Run unit tests (Vitest)
npm run test:e2e     # Run E2E tests (Playwright)
npm run test:e2e:ui  # Run E2E tests with Playwright UI
npm run db:generate  # Generate Prisma client
npm run db:push      # Sync Prisma schema to database
npm run db:seed      # Seed local/staging test data (blocked in production)
npm run db:studio    # Open Prisma Studio
```

## Event Lifecycle

Events follow a state machine from creation to completion:

```
draft → open → live → grace_time → submissions_closed → judging → results → certificates
  ↓                ↓
cancelled        paused ↔ live
```

See [docs/architecture/event-lifecycle.md](docs/architecture/event-lifecycle.md) for the full state transition table, guards, and side effects.

## Documentation

| Document | Description |
|----------|-------------|
| [Architecture](docs/architecture/overview.md) | Stack, monorepo layout, auth flow, PPR, role system, MELT |
| [Data Model](docs/architecture/data-model.md) | Entity relationships, Better Auth tables, schema design decisions |
| [Event Lifecycle](docs/architecture/event-lifecycle.md) | Status machine, transitions, guards |
| [API Guide](docs/API_GUIDE.md) | REST endpoints, Zod validation, rate-limit headers, server action boundaries |
| [Runbook](docs/RUNBOOK.md) | Local Neon & Docker setup, env vars, CI/E2E troubleshooting, incident checks |
| [Conventions](docs/contributing/conventions.md) | Branch naming, PR format, code style, testing |
| [Deployment](docs/guides/deployment.md) | Vercel, Neon, CI/CD, secrets |
| [Cost Comparison](docs/guides/cost-comparison.md) | Hosting cost analysis vs alternatives |
| [Threat Model](security/THREAT_MODEL.md) | STRIDE & OWASP threat analysis |
| [Security Controls](security/SECURITY_CONTROLS.md) | Security headers, CSP, rate limiting, RBAC & privacy invariants |
| [AGENTS.md](AGENTS.md) | Rules for AI agents working in this repo |

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [Changelog](CHANGELOG.md)

## License

This project is licensed under the [MIT License](LICENSE).
