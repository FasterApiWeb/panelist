# Coding Conventions

## Branches

| Pattern | Use |
|---------|-----|
| `master` | Production branch, auto-deploys to Cloudflare |
| `feat/<name>` | New feature (e.g., `feat/team-formation`) |
| `fix/<name>` | Bug fix (e.g., `fix/login-redirect`) |
| `docs/<name>` | Documentation only |
| `refactor/<name>` | Code restructuring, no behavior change |
| `chore/<name>` | Build, CI, deps, config |

Branch names use **kebab-case**. Keep them short and descriptive.

## Pull Requests

### Title

Use a conventional commit prefix:

```
feat: add team formation flow
fix: handle empty track list on submission
docs: add deployment guide
refactor: extract shared action utilities
chore: bump vitest to v3
```

### Description

```markdown
## Summary
- 1-3 bullet points explaining what changed and why

## Test plan
- [ ] How to verify this works
- [ ] Edge cases checked
```

### Rules

- One logical change per PR
- Keep PRs under 400 lines when possible — split large features into stacked PRs
- All CI checks must pass before merge
- Squash merge to `master` to keep history clean

## Commits

- Use imperative mood: "Add feature" not "Added feature"
- First line under 72 characters
- Body explains **why**, not what (the diff shows what)

## Code Style

### TypeScript

- Strict mode enabled
- No `any` — use `unknown` and narrow
- No comments unless the **why** is non-obvious
- Prefer `const` over `let`
- Prefer early returns over nested conditionals

### File Organization

- One component per file
- Server and client concerns separated — no `"use client"` in files that need server APIs
- Colocate tests next to source: `validation.ts` → `validation.test.ts`

### Naming

| Thing | Convention | Example |
|-------|-----------|---------|
| Files | kebab-case | `team-section.tsx` |
| Components | PascalCase | `TeamSection` |
| Functions | camelCase | `createTeam` |
| Server actions | camelCase, verb-first | `registerForEvent` |
| DB columns | snake_case via `@map` | `@map("created_at")` |
| Types/Interfaces | PascalCase | `ActionResult` |
| Constants | UPPER_SNAKE_CASE | `VALID_STATUS_TRANSITIONS` |
| CSS classes | Tailwind utilities | `text-muted-foreground` |
| Routes | kebab-case | `/events/[slug]/manage` |

### Database

- Always add `@map("snake_case")` for new Prisma fields
- Add `deletedAt: null` filter to all user-facing queries for soft-deletable models
- Use `@default(dbgenerated("gen_random_uuid()"))` for IDs
- Run `npx prisma db push` from `packages/db/` to sync schema

### Server Actions

- All actions in `src/lib/actions/`
- Import shared utilities from `shared.ts`
- Import validation schemas from `validation.ts`
- Always authenticate → validate → authorize → mutate → audit → revalidate
- Return `ActionResult<T>` type

### shadcn/ui v4

- Built on Base UI, not Radix — API differs from v3
- Use `nativeButton` for native `<button>` elements
- Pass `label` prop to `SelectItem` for display text

## Testing

- Unit tests for validation schemas and pure business logic
- Test files colocated with source
- Use Vitest (`npm test` to run, `npm run test:watch` for watch mode)
- PPR dev-mode `Date.now()` warnings are expected — not errors
- Always test the golden path in the browser before marking UI work complete

## Dependencies

- Pin major versions in `package.json` (e.g., `^16.2.12` not `*`)
- Run `npm audit` before merging dependency updates
- Prefer established packages over rolling your own
