<p align="center">
  <h1 align="center">Panelist</h1>
  <p align="center">The judging platform for hackathons, conferences, and competitions.</p>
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

**Panelist** is an all-in-one platform where organizers run events end to end, participants register and submit projects, judges score with rubrics, and everyone builds a verified public profile. Every role — organizer, judge, participant, mentor, speaker — lives under a single account.

## Features

| Feature | Status |
|---------|--------|
| Multi-auth (magic link, Google, GitHub) | Done |
| Event CRUD with full lifecycle | Done |
| Role-based UI with admin toggle | Done |
| Event status machine (draft → certificates) | Done |
| Track and rubric management | Done |
| Participant registration | Done |
| Team formation | Done |
| Submission system | Done |
| Judge assignment and scoring | Done |
| Soft delete with admin restore | Done |
| Dark mode | Done |
| Audit logging | Done |
| CI/CD with auto-deploy | Done |
| Results and leaderboard | Done |
| Certificate generation | Done |
| Timer management | Done |
| Notifications | Done |
| Public user profiles | Done |
| Conference CFP management | Done |
| Sponsorship management | Done |
| Ticket and check-in system | Done |
| Event series | Done |
| Organization management | Done |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Next.js 16](https://nextjs.org) (App Router, PPR) |
| UI | [shadcn/ui v4](https://ui.shadcn.com) (Base UI) + [Tailwind CSS v4](https://tailwindcss.com) |
| Auth | [Better Auth](https://www.better-auth.com) (magic link + OAuth) |
| Database | PostgreSQL ([Neon](https://neon.com)) |
| ORM | [Prisma](https://www.prisma.io) |
| Hosting | [Vercel](https://vercel.com) |
| Monorepo | npm workspaces |
| Testing | [Vitest](https://vitest.dev) |
| CI/CD | GitHub Actions |

## Quick Start

### Prerequisites

- Node.js >= 20
- A [Neon](https://neon.com) project, or any PostgreSQL database (free tier works)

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
# Edit with your database URL
```

| Variable | Where | Description |
|----------|-------|-------------|
| `BETTER_AUTH_SECRET` | `apps/web/.env.local` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `apps/web/.env.local` | `http://localhost:3000` locally |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | `apps/web/.env.local` | Optional locally; Google Cloud OAuth client |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | `apps/web/.env.local` | Optional locally; GitHub OAuth App |
| `RESEND_API_KEY` / `EMAIL_FROM` | `apps/web/.env.local` | Optional locally: without them, magic links are printed to the dev server log |
| `DATABASE_URL` | `packages/db/.env` | PostgreSQL connection string |

### 3. Push database schema

```bash
npm run db:push
```

### 4. Start dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Project Structure

```
panelist/
├── apps/web/                    # Next.js application
│   ├── src/
│   │   ├── app/                 # App Router pages
│   │   │   ├── (app)/           # Authenticated pages
│   │   │   ├── (auth)/          # Login / signup
│   │   │   └── api/             # API routes
│   │   ├── components/
│   │   │   ├── ui/              # shadcn/ui primitives
│   │   │   ├── layout/          # Header, role system, theme
│   │   │   ├── events/          # Event-specific components
│   │   │   └── settings/        # Profile & account
│   │   └── lib/
│   │       ├── actions/         # Server actions
│   │       ├── better-auth/     # Better Auth server, browser client, emails
│   │       ├── validation.ts    # Zod schemas
│   │       └── auth.ts          # Auth helpers
│   ├── e2e/                     # E2E tests (Playwright)
│   └── vitest.config.mts        # Unit test config
├── packages/
│   ├── db/                      # Prisma schema & client
│   │   └── prisma/schema.prisma
│   └── shared/                  # Shared types & constants
├── docs/                        # Documentation (MkDocs)
│   ├── architecture/            # Architecture, data model, lifecycle
│   ├── contributing/            # Conventions, agent rules
│   ├── getting-started/         # Quickstart, project structure
│   └── guides/                  # Deployment, cost comparison
└── .github/workflows/ci.yml    # CI/CD pipeline
```

## Development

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
| [Architecture](docs/architecture/overview.md) | Stack, monorepo layout, auth flow, PPR, role system |
| [Data Model](docs/architecture/data-model.md) | Entity relationships, schema design decisions |
| [Event Lifecycle](docs/architecture/event-lifecycle.md) | Status machine, transitions, guards |
| [Conventions](docs/contributing/conventions.md) | Branch naming, PR format, code style, testing |
| [Deployment](docs/guides/deployment.md) | Vercel, Neon, CI/CD, secrets |
| [Cost Comparison](docs/guides/cost-comparison.md) | Hosting cost analysis vs alternatives |
| [AGENTS.md](AGENTS.md) | Rules for AI agents working in this repo |

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [Changelog](CHANGELOG.md)

## License

This project is licensed under the [MIT License](LICENSE).
