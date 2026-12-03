# Roadmap & Contribution Opportunities

This document lists areas where contributors can make an impact. Features are grouped by complexity.

## Good First Issues

These are small, well-scoped tasks ideal for first-time contributors:

- [x] Add `packages/db/.env.example` with placeholder DATABASE_URL
- [ ] Add loading skeletons to event list and event detail pages
- [ ] Add `aria-label` attributes to icon-only buttons across the app
- [x] Add meta descriptions to all pages for SEO
- [x] Add favicon and Open Graph images
- [ ] Improve mobile responsiveness on event manage tabs

## Testing

- [x] Add unit tests for events server actions (delete, restore)
- [ ] Add unit tests for remaining server actions (scoring, certificates, timers)
- [ ] Add E2E tests for authenticated flows (requires test user setup)
- [ ] Add E2E tests for event creation and management workflow
- [ ] Add E2E tests for judging and scoring flow
- [ ] Add visual regression tests with Playwright screenshots

## Developer Experience

- [ ] Add Husky + lint-staged for pre-commit hooks
- [ ] Add Commitlint for conventional commit enforcement
- [x] Set up Dependabot for dependency updates
- [ ] Add Docker Compose for local development (PostgreSQL + app)
- [x] Add database seed script for demo/development data
- [ ] Add Storybook for UI component documentation

## Features — Medium

- [ ] Email notifications (digest of in-app notifications)
- [ ] Webhook support for event lifecycle changes
- [x] Export event data as CSV (participants, scores, results)
- [ ] Bulk judge assignment (auto-distribute submissions)
- [x] Event duplication (clone an event as a template)
- [ ] Dark mode toggle persistence across devices (currently cookie-based)
- [x] Search and filter on events listing page
- [ ] Pagination for large event lists

## Features — Large

- [ ] Real-time updates with Supabase Realtime (live scores, timer sync)
- [ ] API documentation with OpenAPI/Swagger
- [ ] Public API with API key authentication
- [ ] Internationalization (i18n) support
- [ ] Event analytics dashboard for organizers
- [ ] Custom branding per event (logo, colors)
- [ ] Multi-language certificate templates
- [ ] SSO integration for enterprise organizations

## Infrastructure

- [ ] Add rate limiting to API routes
- [ ] Add error monitoring (Sentry or similar)
- [ ] Add performance monitoring
- [ ] Database migrations workflow (currently using `db push`)
- [ ] Staging environment with separate database
- [ ] Automated backups documentation

## Documentation

- [ ] API reference documentation
- [ ] Video walkthrough for event setup
- [ ] Architecture decision records (ADRs)
- [ ] Deployment guide for self-hosting (non-Vercel)
- [ ] Translation/localization guide

---

Want to pick something up? Comment on the relevant [GitHub Issue](https://github.com/FasterApiWeb/panelist/issues) or open a new one referencing this list.
