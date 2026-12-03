# Panelist

**The judging platform for hackathons, conferences, and competitions.**

Panelist is an all-in-one platform where organizers run events end to end, participants register and submit projects, judges score with rubrics, and everyone builds a verified public profile. Every role — organizer, judge, participant, mentor, speaker — lives under a single account.

[Live App](https://panelist-web.vercel.app){ .md-button .md-button--primary }
[Source Code](https://github.com/FasterApiWeb/panelist){ .md-button }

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
| Results and leaderboard | :white_check_mark: Done |
| Certificate generation | :white_check_mark: Done |
| Timer management | :white_check_mark: Done |
| Notifications | :white_check_mark: Done |
| Public user profiles | :white_check_mark: Done |
| Conference CFP management | :white_check_mark: Done |
| Sponsorship management | :white_check_mark: Done |
| Ticket and check-in system | :white_check_mark: Done |
| Event series | :white_check_mark: Done |
| Organization management | :white_check_mark: Done |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Next.js 16](https://nextjs.org) (App Router, PPR) |
| UI | [shadcn/ui v4](https://ui.shadcn.com) (Base UI) + [Tailwind CSS v4](https://tailwindcss.com) |
| Auth | [Supabase Auth](https://supabase.com/auth) (magic link + OAuth) |
| Database | PostgreSQL ([Supabase](https://supabase.com)) |
| ORM | [Prisma](https://www.prisma.io) |
| Hosting | [Vercel](https://vercel.com) |
| Monorepo | npm workspaces |
| Testing | [Vitest](https://vitest.dev) |
| CI/CD | GitHub Actions |
