# Cost Comparison

Panelist uses a serverless-first architecture to minimize costs. This page compares hosting costs across alternatives at different traffic levels.

## Current Stack Costs

| Service | Free Tier | Cost at Scale |
|---------|-----------|---------------|
| **Cloudflare Workers** | 100K requests/day | $5/mo (10M requests) |
| **Cloudflare Hyperdrive** | Included with Workers paid | Included |
| **Supabase (database)** | 500 MB, 50K MAU | $25/mo (8 GB, 100K MAU) |
| **Supabase Auth** | 50K MAU | Included in plan |
| **GitHub Actions** | 2,000 min/mo | Free for public repos |

### Monthly Cost Estimates

| Traffic Level | Monthly Requests | Monthly Cost |
|--------------|-----------------|-------------|
| **Hobby** (< 100K req/day) | ~3M | **$0** |
| **Small event** (500 participants) | ~10M | **$5** |
| **Medium** (5K participants) | ~50M | **$30** |
| **Large** (50K participants) | ~200M | **$105** |

## Comparison with Alternatives

### vs. Vercel + PlanetScale

| Concern | Panelist (Cloudflare) | Vercel + PlanetScale |
|---------|----------------------|---------------------|
| Compute | Workers ($5/10M req) | Serverless ($20/mo Pro) |
| Database | Supabase ($0–25/mo) | PlanetScale ($39/mo Scaler) |
| Auth | Supabase Auth (free) | Auth.js (free) + self-host |
| CDN | Included | Included |
| **Hobby total** | **$0/mo** | **$0/mo** |
| **Small event** | **$5/mo** | **$59/mo** |
| **Medium** | **$30/mo** | **$79/mo** |

### vs. AWS (ECS + RDS)

| Concern | Panelist (Cloudflare) | AWS (ECS + RDS) |
|---------|----------------------|-----------------|
| Compute | Workers ($5/10M req) | ECS Fargate (~$30/mo min) |
| Database | Supabase ($0–25/mo) | RDS PostgreSQL (~$15/mo min) |
| Load balancer | Included | ALB (~$16/mo) |
| **Hobby total** | **$0/mo** | **~$61/mo** |
| **Small event** | **$5/mo** | **~$61/mo** |
| **Medium** | **$30/mo** | **~$100/mo** |

### vs. Railway / Render

| Concern | Panelist (Cloudflare) | Railway/Render |
|---------|----------------------|---------------|
| Compute | Workers ($5/10M req) | $5–20/mo per service |
| Database | Supabase ($0–25/mo) | $7–20/mo PostgreSQL |
| **Hobby total** | **$0/mo** | **$5–12/mo** |
| **Small event** | **$5/mo** | **$12–25/mo** |

## Why Cloudflare Workers?

1. **Generous free tier** — 100K requests/day covers most development and hobby use
2. **Edge deployment** — code runs in 300+ data centers, low latency globally
3. **No cold starts** — Workers use V8 isolates, not containers
4. **Hyperdrive** — connection pooling to Supabase without Pgbouncer setup
5. **Predictable pricing** — $5/mo for 10M requests, $0.50 per additional million

## Tradeoffs

| Advantage | Limitation |
|-----------|-----------|
| $0 at hobby scale | Workers have a 128 MB memory limit |
| Global edge deployment | No persistent file system (use R2 for storage) |
| No cold starts | CPU time limit: 10ms free, 30ms paid per request |
| Supabase Auth is free | Supabase free tier pauses after 1 week of inactivity |
| OpenNext adapter handles Next.js | Some Next.js features may need adapter updates |

## Scaling Strategy

1. **Start free** — Cloudflare Workers free tier + Supabase free tier
2. **First paid tier** — When you exceed 100K req/day: Workers $5/mo
3. **Database upgrade** — When you exceed 500 MB: Supabase Pro $25/mo
4. **High traffic** — Cloudflare paid plan ($5) handles up to 10M requests; add $0.50/M after that
