# Project Structure

Panelist is an npm workspaces monorepo with three packages:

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
│   │   │   ├── notifications/    # Notification components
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
├── docs/                        # MkDocs documentation (this site)
└── .github/workflows/ci.yml     # CI/CD pipeline
```

## Package Imports

Packages are linked via npm workspaces:

- `@panelist/db` → `packages/db/src/index.ts`
- `@panelist/shared` → `packages/shared/src/index.ts`

## Key Files

| File | Purpose |
|------|---------|
| `apps/web/src/lib/actions/shared.ts` | Auth helpers, audit logging, shared action utilities |
| `apps/web/src/lib/actions/events.ts` | Event CRUD server actions |
| `apps/web/src/lib/validation.ts` | Zod schemas for all input types |
| `apps/web/src/lib/role.ts` | Role types and constants (shared) |
| `apps/web/src/lib/role-server.ts` | Server-only role helpers (reads cookies) |
| `apps/web/src/components/layout/role-provider.tsx` | Client-side role context |
| `packages/db/prisma/schema.prisma` | Complete data model |
| `packages/db/src/index.ts` | Prisma client with lazy proxy |
