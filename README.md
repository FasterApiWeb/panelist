# Panelist

The easiest judging tool for hackathons, conferences, and competitions. One account, a public track record, and the tools to run, enter, and judge events.

## Overview

Panelist is a platform (think levels.fyi for hackathons) where organizers create events, participants register and submit projects, judges score with rubrics, and everyone builds a verified profile. Every role — organizer, judge, participant, mentor, speaker — lives under a single account.

### Key Features

- **Event lifecycle** — Draft → Open → Live → Submissions → Judging → Results → Certificates
- **Role-based UI** — Switch between organizer, participant, judge, mentor, speaker views
- **Soft delete** — Deleted events are recoverable by admins
- **Admin mode** — Toggle admin powers on/off; admin can override role restrictions
- **Multi-auth** — Magic link, Google, and GitHub OAuth via Supabase
- **Display name** — Separate display name and full name fields
- **Dark mode** — Theme toggle with persistence

### Built With

| Layer        | Tech                                     |
| ------------ | ---------------------------------------- |
| Framework    | Next.js 16 (App Router, PPR)             |
| UI           | shadcn/ui v4 (Base UI), Tailwind CSS v4  |
| Auth         | Supabase Auth (magic link + OAuth)       |
| Database     | PostgreSQL (Supabase)                    |
| ORM          | Prisma                                   |
| Monorepo     | npm workspaces                           |
| Deployment   | Cloudflare Pages                         |

## Project Structure

```
panelist/
├── apps/
│   └── web/              # Next.js web application
│       ├── src/
│       │   ├── app/      # App Router pages & API routes
│       │   ├── components/
│       │   │   ├── ui/       # shadcn/ui components
│       │   │   ├── layout/   # Header, footer, role system
│       │   │   ├── events/   # Event-specific components
│       │   │   ├── settings/ # Profile & account settings
│       │   │   └── auth/     # Login & signup forms
│       │   └── lib/
│       │       ├── actions/  # Server actions
│       │       ├── supabase/ # Supabase client setup
│       │       ├── auth.ts   # Auth helpers
│       │       ├── role.ts   # Role types & constants
│       │       └── role-server.ts # Server-side role reader
│       └── public/
├── packages/
│   ├── db/               # Prisma schema & client
│   │   └── prisma/
│   │       └── schema.prisma
│   └── shared/           # Shared utilities (future)
├── supabase/             # Supabase config
└── docs/                 # Project documentation
```

## Getting Started

### Prerequisites

- Node.js >= 20
- A Supabase project (free tier works)
- npm

### Setup

1. **Clone and install:**
   ```bash
   git clone <repo-url> panelist
   cd panelist
   npm install
   ```

2. **Configure environment:**
   ```bash
   # apps/web/.env.local
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>

   # packages/db/.env
   DATABASE_URL=postgresql://postgres:<password>@db.<project>.supabase.co:5432/postgres
   ```

3. **Push database schema:**
   ```bash
   npm run db:push
   ```

4. **Run dev server:**
   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000).

### Supabase Auth Setup

1. Enable **Email (magic link)** in Supabase Auth → Providers
2. Enable **Google** and **GitHub** OAuth with appropriate credentials
3. Set redirect URL to `http://localhost:3000/auth/callback` (dev) or your production URL

## Development

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run lint         # ESLint
npm run typecheck    # TypeScript check
npm run db:push      # Sync schema to database
npm run db:studio    # Open Prisma Studio
```

## Event Lifecycle

Events follow this status flow:

```
draft → open → live → grace_time → submissions_closed → judging → results → certificates
                                                                    ↑
                                                               paused/cancelled
```

| Status              | Description                                 |
| ------------------- | ------------------------------------------- |
| `draft`             | Event is being configured, not visible       |
| `open`              | Registration is open                         |
| `live`              | Event is running, timer active               |
| `grace_time`        | Extra time after timer ends                  |
| `submissions_closed`| No more submissions accepted                 |
| `judging`           | Judges are scoring submissions               |
| `results`           | Results published, appeals window open        |
| `certificates`      | Certificates issued, event complete           |
| `paused`            | Temporarily halted                           |
| `cancelled`         | Event cancelled                              |

## Role System

Users select a role via the header dropdown. The role controls which UI elements are visible:

| Role          | Capabilities                              |
| ------------- | ----------------------------------------- |
| Organizer     | Create/manage events, full control         |
| Participant   | Register, form teams, submit projects      |
| Judge         | Score submissions, declare conflicts       |
| Mentor        | Accept mentoring requests                  |
| Speaker       | Submit talks (conferences)                 |

**Admin mode** (toggle button, only visible to users with `isAdmin: true`) overrides all role restrictions when enabled.

## What's Implemented

- [x] Auth (magic link, Google, GitHub OAuth)
- [x] User profiles with display name / full name
- [x] Event CRUD with soft delete and admin restore
- [x] Role-based UI with admin toggle
- [x] Event browse, detail, and management pages
- [x] Settings with connected accounts
- [x] Admin dashboard
- [x] Dark mode

## What's Planned

- [ ] Participant registration flow
- [ ] Team formation and management
- [ ] Submission creation and editing
- [ ] Track and rubric CRUD
- [ ] Judge assignments and scoring
- [ ] Results calculation and leaderboard
- [ ] Certificate generation
- [ ] Timer management
- [ ] Announcements and Q&A
- [ ] Mentor request system
- [ ] Notifications
- [ ] Audience voting
- [ ] Conference talk/CFP management
- [ ] Sponsorship management
- [ ] Ticket and check-in system
- [ ] Public user profiles
- [ ] Event series
- [ ] Organization management

## License

Private — not open source.
