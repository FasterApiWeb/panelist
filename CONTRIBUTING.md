# Contributing to Panelist

Thank you for your interest in contributing to Panelist! This guide will help you get started.

## Getting Started

1. **Fork the repository** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/<your-username>/panelist.git
   cd panelist
   ```
3. **Install dependencies**:
   ```bash
   npm install
   ```
4. **Set up environment** — copy the example files and add your auth secret and database credentials:
   ```bash
   cp apps/web/.env.example apps/web/.env.local
   cp packages/db/.env.example packages/db/.env
   ```
5. **Push the database schema**:
   ```bash
   npm run db:push
   ```
6. **Start the dev server**:
   ```bash
   npm run dev
   ```

## Development Workflow

1. Create a feature branch from `master`:
   ```bash
   git checkout -b feat/your-feature
   ```
2. Make your changes
3. Run checks before committing:
   ```bash
   npm run lint
   npm run typecheck
   npm test
   ```
4. Commit with a descriptive message (see [Commit Messages](#commit-messages))
5. Push your branch and open a pull request

## Branch Naming

| Prefix | Use |
|--------|-----|
| `feat/` | New feature |
| `fix/` | Bug fix |
| `docs/` | Documentation only |
| `chore/` | Maintenance, CI, dependencies |
| `refactor/` | Code restructuring without behavior change |

## Commit Messages

Use conventional commit style:

```
feat: add audience voting to event detail page
fix: prevent duplicate judge assignments
docs: update deployment guide for connection pooler
chore: upgrade prisma to 6.x
```

## Pull Request Guidelines

- Keep PRs focused — one feature or fix per PR
- Include a clear description of what changed and why
- Add or update tests if applicable
- Ensure CI passes (lint, typecheck, build)
- Link any related issues

## Code Style

- **No comments** unless the WHY is non-obvious
- **One component per file**
- **Server and client separation** — no `"use client"` in files that need server APIs
- **Soft delete** — use `deletedAt` timestamp pattern, filter with `deletedAt: null`
- **Server actions** return `ActionResult<T>` and go through auth → validate → authorize → mutate → audit → revalidate

See [Conventions](docs/contributing/conventions.md) for the full style guide.

## Project Structure

```
panelist/
├── apps/web/          # Next.js application
├── packages/db/       # Prisma schema & client
├── packages/shared/   # Shared types & constants
└── docs/              # MkDocs documentation
```

Packages are linked via npm workspaces: `@panelist/db` and `@panelist/shared`.

## Testing

- **Unit tests**: Vitest for validation schemas and business logic
- **E2E tests**: Playwright for user flows
- **Browser testing**: Always test UI changes in the browser before marking done

```bash
npm test              # Unit tests
npm run test:e2e      # E2E tests
npm run test:e2e:ui   # E2E with Playwright UI
```

## Database Changes

- Edit `packages/db/prisma/schema.prisma`
- Add `@map("snake_case")` for new fields
- Use `@default(dbgenerated("gen_random_uuid()"))` for IDs
- Run `npm run db:push` from `packages/db/` to sync

## Reporting Issues

- Use [GitHub Issues](https://github.com/FasterApiWeb/panelist/issues)
- Include steps to reproduce, expected behavior, and actual behavior
- Add screenshots for UI issues

## Code of Conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating, you agree to uphold this code.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
