# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- MIT License and open source contribution files (CONTRIBUTING, CODE_OF_CONDUCT, SECURITY)
- README badges for CI, license, and deploy status
- E2E test suite with Playwright covering events, profiles, protected pages, info pages, event management, and API routes
- CHANGELOG to track project changes

### Changed
- Moved the database from Supabase to Neon PostgreSQL and auth from Supabase Auth to self-hosted Better Auth; route protection moved to `src/proxy.ts`
- Updated documentation to reflect all features as implemented

### Removed
- All remaining Supabase configuration, docs and agent rules; Neon is the only database

## [0.1.0] - 2026-12-01

### Added
- Multi-auth (magic link, Google, GitHub OAuth) via Supabase Auth
- Event CRUD with full lifecycle state machine (draft → certificates)
- Role-based UI with admin toggle
- Track and rubric management with locking
- Participant registration with capacity and waitlist
- Team formation with captain management
- Submission system with draft/submit stages
- Judge assignment and rubric-based scoring
- Comparison (pairwise) judging
- Audience voting
- Results calculation with leaderboard
- Appeals system with configurable window
- Certificate generation by role kind
- Timer management with pause/resume/grace period
- Announcements, Q&A, and mentor request queue
- In-app notifications with preferences
- Conference CFP management (talk/workshop/panel)
- Organization and sponsorship management
- Ticket and QR check-in system
- Event series
- Public user profiles with privacy controls
- Moderation/report system
- Full audit trail with before/after snapshots
- Soft delete with admin restore
- Dark mode
- CI/CD with GitHub Actions and Vercel auto-deploy
- MkDocs documentation site
