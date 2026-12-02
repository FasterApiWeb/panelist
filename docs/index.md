# Panelist

**The judging platform for hackathons, conferences, and competitions.**

Panelist is a platform (think levels.fyi for hackathons) where organizers run events end to end, participants register and submit projects, judges score with rubrics, and everyone builds a verified public profile. Every role — organizer, judge, participant, mentor, speaker — lives under a single account.

[Live App](https://web.panelist.workers.dev){ .md-button .md-button--primary }
[Source Code](https://github.com/EshwarCVS/panelist){ .md-button }

---

## Features

| Feature | Status |
|---------|--------|
| Multi-auth (magic link, Google, GitHub) | :white_check_mark: Done |
| Event CRUD with full lifecycle | :white_check_mark: Done |
| Role-based UI with admin toggle | :white_check_mark: Done |
| Event status machine (draft → certificates) | :white_check_mark: Done |
| Track and rubric management | :white_check_mark: Done |
| Participant registration | :white_check_mark: Done |
| Team formation | :white_check_mark: Done |
| Submission system | :white_check_mark: Done |
| Judge assignment and scoring | :white_check_mark: Done |
| Soft delete with admin restore | :white_check_mark: Done |
| Dark mode | :white_check_mark: Done |
| Audit logging | :white_check_mark: Done |
| CI/CD with auto-deploy | :white_check_mark: Done |
| Results and leaderboard | :material-clock-outline: Planned |
| Certificate generation | :material-clock-outline: Planned |
| Timer management | :material-clock-outline: Planned |
| Notifications | :material-clock-outline: Planned |
| Public user profiles | :material-clock-outline: Planned |
| Conference CFP management | :material-clock-outline: Planned |
| Sponsorship management | :material-clock-outline: Planned |
| Ticket and check-in system | :material-clock-outline: Planned |
| Event series | :material-clock-outline: Planned |
| Organization management | :material-clock-outline: Planned |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Next.js 16](https://nextjs.org) (App Router, PPR) |
| UI | [shadcn/ui v4](https://ui.shadcn.com) (Base UI) + [Tailwind CSS v4](https://tailwindcss.com) |
| Auth | [Supabase Auth](https://supabase.com/auth) (magic link + OAuth) |
| Database | PostgreSQL ([Supabase](https://supabase.com)) |
| ORM | [Prisma](https://www.prisma.io) |
| Hosting | [Cloudflare Workers](https://workers.cloudflare.com) via [OpenNext](https://opennext.js.org) |
| DB Proxy | [Cloudflare Hyperdrive](https://developers.cloudflare.com/hyperdrive) |
| Monorepo | npm workspaces |
| Testing | [Vitest](https://vitest.dev) |
| CI/CD | GitHub Actions |
