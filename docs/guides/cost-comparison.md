# Cost Comparison

Panelist uses a serverless-first architecture to minimize costs. This page compares hosting costs across alternatives at different traffic levels.

## Current Stack Costs

| Service | Free Tier | Cost at Scale |
|---------|-----------|---------------|
| **Vercel** | 100 GB bandwidth, serverless | $20/mo (Pro) |
| **Supabase (database)** | 500 MB, 50K MAU | $25/mo (8 GB, 100K MAU) |
| **Supabase Auth** | 50K MAU | Included in plan |
| **GitHub Actions** | 2,000 min/mo | Free for public repos |

### Monthly Cost Estimates

| Traffic Level | Monthly Cost |
|--------------|-------------|
| **Hobby** (low traffic) | **$0** |
| **Small event** (500 participants) | **$0–20** |
| **Medium** (5K participants) | **$45** |
| **Large** (50K participants) | **$45+** |

## Comparison with Alternatives

### vs. AWS (ECS + RDS)

| Concern | Panelist (Vercel) | AWS (ECS + RDS) |
|---------|-------------------|-----------------|
| Compute | Vercel ($0–20/mo) | ECS Fargate (~$30/mo min) |
| Database | Supabase ($0–25/mo) | RDS PostgreSQL (~$15/mo min) |
| Load balancer | Included | ALB (~$16/mo) |
| **Hobby total** | **$0/mo** | **~$61/mo** |

### vs. Railway / Render

| Concern | Panelist (Vercel) | Railway/Render |
|---------|-------------------|---------------|
| Compute | Vercel ($0–20/mo) | $5–20/mo per service |
| Database | Supabase ($0–25/mo) | $7–20/mo PostgreSQL |
| **Hobby total** | **$0/mo** | **$5–12/mo** |

## Why Vercel?

1. **Generous free tier** — hobby plan includes serverless functions and 100 GB bandwidth
2. **Zero-config Next.js** — built by the Next.js team, first-class support for all features
3. **Auto-scaling** — serverless functions scale to zero and up with traffic
4. **Preview deployments** — every PR gets a unique URL for testing
5. **Global CDN** — static assets served from edge locations worldwide

## Tradeoffs

| Advantage | Limitation |
|-----------|-----------|
| $0 at hobby scale | Pro plan is $20/mo per team member |
| Zero-config deploys | Serverless function timeout: 10s free, 60s Pro |
| Preview deployments on PRs | Bandwidth limit: 100 GB free |
| Supabase Auth is free | Supabase free tier pauses after 1 week of inactivity |

## Scaling Strategy

1. **Start free** — Vercel hobby plan + Supabase free tier
2. **First paid tier** — When you need team features or longer timeouts: Vercel Pro $20/mo
3. **Database upgrade** — When you exceed 500 MB: Supabase Pro $25/mo
