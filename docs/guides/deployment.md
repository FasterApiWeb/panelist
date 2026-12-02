# Deployment

Panelist deploys to **Cloudflare Workers** using the **@opennextjs/cloudflare** adapter, with **Cloudflare Hyperdrive** for database connection pooling to **Supabase PostgreSQL**.

## Architecture

```mermaid
graph LR
    Browser -->|HTTPS| CF[Cloudflare Workers]
    CF -->|TCP proxy| HD[Hyperdrive]
    HD -->|PostgreSQL| SB[Supabase]
```

| Component | Purpose |
|-----------|---------|
| [Cloudflare Workers](https://workers.cloudflare.com) | Edge compute runtime |
| [Hyperdrive](https://developers.cloudflare.com/hyperdrive) | TCP connection pooling proxy |
| [@opennextjs/cloudflare](https://opennext.js.org) | Adapts Next.js output for Workers |
| [Supabase](https://supabase.com) | PostgreSQL database + Auth |

## Worker Configuration

The Worker is configured in `apps/web/wrangler.jsonc`:

```jsonc
{
  "name": "web",
  "compatibility_flags": ["nodejs_compat"],
  "hyperdrive": [{
    "binding": "HYPERDRIVE",
    "id": "<your-hyperdrive-config-id>"
  }],
  "assets": {
    "directory": ".open-next/assets",
    "binding": "ASSETS"
  },
  "main": ".open-next/worker.js"
}
```

The Worker deploys to `https://web.panelist.workers.dev`.

## CI/CD Pipeline

GitHub Actions runs on every push to `master`:

```mermaid
graph LR
    A[Lint & Typecheck] --> C[Build]
    B[Test] --> C
    C --> D[Deploy to Cloudflare]
```

| Job | Node | Purpose |
|-----|------|---------|
| Lint & Type Check | 20 | ESLint + `tsc --noEmit` |
| Test | 20 | Vitest (47 tests) |
| Build | 20 | Next.js production build |
| Deploy | 22 | `wrangler deploy` (requires Node >= 22.12) |

Deploy runs only on pushes to `master` (not PRs).

## Required Secrets

Configure these in **GitHub → Settings → Secrets and variables → Actions**:

| Secret | Where to find it |
|--------|-----------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase dashboard → Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase dashboard → Settings → API → anon public key |
| `DATABASE_URL` | Supabase dashboard → Settings → Database → Connection string |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Create Token → "Edit Cloudflare Workers" template |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID (right sidebar) |

!!! warning "Security"
    Never commit `.env.local` or `packages/db/.env` to git. The `.gitignore` already excludes them.

## Manual Deploy

To deploy from your local machine:

```bash
# Requires Node >= 22
nvm use 22

# Build the Worker
cd apps/web
npm run build:cloudflare

# Deploy
npx wrangler deploy
```

## Hyperdrive Setup

Hyperdrive acts as a TCP proxy between the Worker and Supabase, providing connection pooling at the edge.

To create a Hyperdrive configuration:

```bash
npx wrangler hyperdrive create panelist-db \
  --connection-string="postgresql://user:pass@host:5432/postgres"
```

Then add the returned config ID to `wrangler.jsonc`.

## Database Client

The Prisma client in `packages/db/src/index.ts` uses a lazy proxy pattern:

1. At module load time, a `Proxy` is created (Cloudflare bindings aren't available yet)
2. On first database access, the proxy initializes the real `PrismaClient`
3. In Workers: connects via Hyperdrive binding
4. In local dev: connects directly via `DATABASE_URL`

## Local Development vs Production

| Concern | Local | Production |
|---------|-------|-----------|
| Runtime | Node.js | Cloudflare Workers (workerd) |
| DB connection | Direct `DATABASE_URL` | Hyperdrive TCP proxy |
| Auth | Supabase (same) | Supabase (same) |
| Assets | Dev server | Cloudflare CDN |
| Node version | >= 20 | >= 22 (for wrangler) |
