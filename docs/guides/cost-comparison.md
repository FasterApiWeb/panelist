# Cost Comparison

Panelist uses a serverless-first architecture to minimize costs. This page compares hosting costs across alternatives at different traffic levels.

## Current Stack Costs

| Service | Free Tier | Cost at Scale |
|---------|-----------|---------------|
| **Vercel** | 100 GB bandwidth, serverless | $20/mo (Pro) |
| **Neon (database)** | 1 GB storage + 100 CU-hours per project, branches included | Usage-based (Neon cites ~$15/mo typical spend) |
| **Better Auth** | Open source, no per-user fees | Free; runs inside the app |
| **Resend** (magic-link email) | 3,000 emails/mo | Paid plans for higher volume |
| **GitHub Actions** | 2,000 min/mo | Free for public repos |

### Monthly Cost Estimates

| Traffic Level | Monthly Cost |
|--------------|-------------|
| **Hobby** (low traffic) | **$0** |
| **Small event** (500 participants) | **$0–20** |
| **Medium** (5K participants) | **$20 + Neon usage** |
| **Large** (50K participants) | **$20 + Neon usage** |

## Comparison with Alternatives

### vs. AWS (ECS + RDS)

| Concern | Panelist (Vercel) | AWS (ECS + RDS) |
|---------|-------------------|-----------------|
| Compute | Vercel ($0–20/mo) | ECS Fargate (~$30/mo min) |
| Database | Neon ($0 + usage) | RDS PostgreSQL (~$15/mo min) |
| Load balancer | Included | ALB (~$16/mo) |
| **Hobby total** | **$0/mo** | **~$61/mo** |

### vs. Railway / Render

| Concern | Panelist (Vercel) | Railway/Render |
|---------|-------------------|---------------|
| Compute | Vercel ($0–20/mo) | $5–20/mo per service |
| Database | Neon ($0 + usage) | $7–20/mo PostgreSQL |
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
| Auth has no per-user cost | Neon scales idle compute to zero, so the first request after idle is slower |

## Scaling Strategy

1. **Start free** — Vercel hobby plan + Neon free plan
2. **First paid tier** — When you need team features or longer timeouts: Vercel Pro $20/mo
3. **Database upgrade** — When you exceed 1 GB or 100 CU-hours a month: a usage-based Neon paid plan
