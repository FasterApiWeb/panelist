# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in Panelist, please report it responsibly.

**Do not open a public GitHub issue for security vulnerabilities.**

Instead, email **security@panelist.app** with:

- A description of the vulnerability
- Steps to reproduce the issue
- The potential impact
- Any suggested fixes (optional)

We will acknowledge your report within 48 hours and aim to provide a fix within 7 days for critical issues.

## Supported Versions

| Version | Supported |
|---------|-----------|
| Latest on `master` | Yes |
| Older commits | No |

## Security Practices

- **Authentication**: Better Auth (self-hosted) with magic link, Google, and GitHub OAuth
- **Authorization**: Role-based access control checked in every server action
- **Data protection**: All connections use HTTPS/TLS; database connections use SSL
- **Input validation**: All user input validated with Zod schemas before processing
- **Audit trail**: All mutations logged with before/after snapshots
- **Soft delete**: Data is soft-deleted (recoverable) rather than permanently removed
- **Secrets**: Environment variables managed through Vercel; never committed to the repository

## Scope

The following are in scope for security reports:

- Authentication and authorization bypasses
- SQL injection or other injection attacks
- Cross-site scripting (XSS)
- Cross-site request forgery (CSRF)
- Insecure direct object references
- Sensitive data exposure
- Server-side request forgery (SSRF)

## Out of Scope

- Vulnerabilities in third-party services (Neon, Vercel) — report those to the respective providers
- Social engineering attacks
- Denial of service attacks
- Issues in dependencies — please open a regular issue or PR for dependency updates

## Recognition

We appreciate security researchers who help keep Panelist safe. With your permission, we will acknowledge your contribution in our release notes.
