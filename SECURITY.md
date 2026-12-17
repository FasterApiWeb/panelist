# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Panelist, please report it responsibly.

**Do not open a public GitHub issue for security vulnerabilities.**

Instead, use **Report a vulnerability** on the repository's GitHub **Security** tab (private vulnerability reporting) with:

- A description of the vulnerability
- Steps to reproduce the issue
- The potential impact
- Any suggested fixes (optional)

We will acknowledge your report within 48 hours and aim to provide a fix within 7 days for critical issues.

## Supported Versions

| Version | Supported |
|---------|-----------|
| Latest on `master` | Yes |
| Latest on `staging` | Yes (pre-release QA) |
| Older commits | No |

## Security Architecture & Documentation

Panelist maintains detailed security design and control baselines in the repository:

- [**Threat Model (`security/THREAT_MODEL.md`)**](security/THREAT_MODEL.md) — Crown-jewel assets, trust boundaries, actor privilege matrix, and STRIDE/OWASP threat mappings.
- [**Security Controls (`security/SECURITY_CONTROLS.md`)**](security/SECURITY_CONTROLS.md) — Mandatory HTTP security headers, Content Security Policy (CSP), rate-limiting tiers, safe redirect rules, RBAC/visibility gates, and IDOR controls.
- [**Operations Runbook (`docs/RUNBOOK.md`)**](docs/RUNBOOK.md) — Incident triage checklist, audit log queries, and environment hygiene.

## Security Practices

- **Authentication**: Self-hosted Better Auth with magic link (Resend), Google, and GitHub OAuth, plus explicit 18+ age attestation.
- **Authorization & Privacy**: Server-side session verification (`requireUser()`), central event visibility gating (`canViewEvent`), multi-role conflict enforcement, organization ownership checks, and cross-event IDOR guards across server actions and route handlers.
- **HTTP Hardening & Redirect Safety**: Strict `Content-Security-Policy` (hash-verified inline theme script in `apps/web/src/proxy.ts`), `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `sanitizeNextUrl()` open-redirect validation.
- **Rate Limiting**: Sliding-window throttling across `/api/*` and sensitive mutations (`apps/web/src/lib/rate-limit.ts`) returning `429` with `Retry-After` and `X-RateLimit-*` headers.
- **Data & Export Protection**: All connections use HTTPS/TLS and database SSL; CSV exports apply formula neutralization (`neutralizeCsvCell()`); ticket QR codes use 128-bit cryptographic tokens (`PNL-<32 hex>`).
- **Input Validation**: All user input validated with Zod schemas and `http:`/`https:` URL allowlists before processing.
- **Audit Trail & Redacted Logging**: Mutations log to `audit_logs` with `AuditCategory` and `requestId`; structured JSON logs (`packages/shared/src/logger.ts`) automatically redact secrets and sensitive PII.
- **Soft Delete**: Events use soft delete (`deletedAt`) rather than immediate destructive removal.
- **Secrets**: Environment variables are managed through Vercel and local `.env.local` / `packages/db/.env` files excluded by `.gitignore` — never committed to the repository.

## Scope

The following are in scope for security reports:

- Authentication and authorization bypasses
- SQL injection or other injection attacks
- Cross-site scripting (XSS) and CSV formula injection
- Cross-site request forgery (CSRF) and open redirects
- Insecure direct object references (IDOR)
- Sensitive data exposure
- Server-side request forgery (SSRF)

## Out of Scope

- Vulnerabilities in third-party services (Neon, Vercel, Resend, Upstash) — report those to the respective providers
- Social engineering attacks
- Denial of service attacks
- Issues in dependencies — please open a regular issue or PR for dependency updates

## Recognition

We appreciate security researchers who help keep Panelist safe. With your permission, we will acknowledge your contribution in our release notes.
