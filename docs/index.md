# Panelist

**The open-source judging platform for hackathons, conferences, and competitions.**

Panelist is a free, hobby, open-source platform for users **18+** where organizers run events end to end, participants register and submit projects, judges score with rubrics, and everyone builds a verified public profile. Every role — organizer, co-organizer, judge, mentor, participant, speaker, volunteer, and sponsor representative — lives under a single account. There are no in-app payments and no hiring marketplace features; sponsors interact with events and consent-only winners within clear event boundaries.

[Live App](https://panelist-web.vercel.app){ .md-button .md-button--primary }
[Source Code](https://github.com/FasterApiWeb/panelist){ .md-button }

---

## Features

| Feature | Status |
|---------|--------|
| Multi-auth (magic link, Google, GitHub) + 18+ attestation | :white_check_mark: Done |
| Event CRUD with full lifecycle | :white_check_mark: Done |
| Role-based UI with admin toggle | :white_check_mark: Done |
| Event status machine (draft → certificates) | :white_check_mark: Done |
| Track and rubric management | :white_check_mark: Done |
| Participant registration & conflict enforcement | :white_check_mark: Done |
| Team formation | :white_check_mark: Done |
| Submission system | :white_check_mark: Done |
| Judge assignment, scoring & pairwise comparisons | :white_check_mark: Done |
| Soft delete with admin restore | :white_check_mark: Done |
| Dark mode | :white_check_mark: Done |
| Audit logging (MELT categories & redacted snapshots) | :white_check_mark: Done |
| CI/CD with auto-deploy & Playwright E2E | :white_check_mark: Done |
| Results and leaderboard | :white_check_mark: Done |
| Certificate generation | :white_check_mark: Done |
| Timer management | :white_check_mark: Done |
| Notifications | :white_check_mark: Done |
| Public user profiles | :white_check_mark: Done |
| Conference CFP management | :white_check_mark: Done |
| Organization & sponsorship management (no payments) | :white_check_mark: Done |
| Ticket and QR check-in system | :white_check_mark: Done |
| Event series | :white_check_mark: Done |
| Rate-limited API routes & CSV neutralization | :white_check_mark: Done |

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

## Key Documentation

- [Quick Start](getting-started/quickstart.md) & [Project Structure](getting-started/structure.md)
- [Architecture Overview](architecture/overview.md), [Data Model](architecture/data-model.md), & [Event Lifecycle](architecture/event-lifecycle.md)
- [API Guide](API_GUIDE.md) — REST endpoints, rate limits, and server action domain boundaries
- [Runbook](RUNBOOK.md) — Neon & Docker local setup, troubleshooting, and security/MELT checks
- [Deployment Guide](guides/deployment.md) & [Cost Comparison](guides/cost-comparison.md)
- [Contributing Conventions](contributing/conventions.md) & [Agent Rules](contributing/agents.md)
