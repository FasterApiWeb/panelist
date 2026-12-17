# Panelist role skills

Shared role definitions for AI agents working on Panelist. The repository is
the shared memory: Gemini, Claude, and Muse read the same files, so a role
means the same thing no matter which agent picks it up.

Panelist is a hobby, open-source build, not a startup or company. It is free
for its first users, 18+ only, with no payments in the app. One account can
hold several roles per event: organizer, participant, judge, mentor, speaker,
and sponsor representative. Scores are viewable by judges and organizers.
Organizers list their sponsors on their event, and events can discover and
request sponsors through Panelist; sponsors contact winners only with consent.
There is no hiring marketplace.

## Roles

| Skill | Mandate |
| --- | --- |
| [panelist-architect](panelist-architect/SKILL.md) | Design decisions, data model, boundaries |
| [panelist-security-reviewer](panelist-security-reviewer/SKILL.md) | Auth, authorization, JWT, RLS review |
| [panelist-qa-lead](panelist-qa-lead/SKILL.md) | Playwright, UX flows, regression coverage |
| [panelist-chief-of-staff](panelist-chief-of-staff/SKILL.md) | Priorities, sequencing, status reports |

## How each agent uses these

- **All agents:** read [`AGENTS.md`](../../AGENTS.md) first. It holds the
  repo rules (Next.js 16, server actions, Prisma, secrets). A role skill adds
  a mandate on top; it never overrides `AGENTS.md`. If a skill and
  `AGENTS.md` disagree, `AGENTS.md` wins and the skill gets fixed in a PR.
- **Claude / Claude Code:** point a subagent or session at the role's
  `SKILL.md`, for example "act as panelist-security-reviewer and review this
  PR". The frontmatter `name` and `description` match the skill convention.
- **Gemini:** create a Skill (or paste the file as standing instructions)
  named after the role, with the `SKILL.md` body as its instructions, and
  attach this folder as reference files. Re-sync when this folder changes.
- **Muse:** spawn a subagent with the role file as its brief, or read the
  file before doing that kind of work directly.

## Rules for every role

1. Small themed PRs, linked to an issue. Merge only on green CI, then delete
   the merged branch.
2. Never commit secrets, `.env` files, or the PRD. Never put fake data in
   the production database; use local, preview, or clearly marked test accounts.
3. No payments, monetization, or sponsor deals as operator. Money for
   sponsorships stays outside Panelist.
4. Report honestly: partial is partial, unverified is unverified. Never claim
   a preview, test, or merge happened when it did not.
5. Escalate to the maintainer (eshhh) for product direction, anything
   touching real users or production data, legal or immigration questions,
   and any decision a skill marks as escalation.

## Changing a role

Edit the `SKILL.md` in a PR like any other change. Keep each skill concise:
mandate, inputs to read first, checklist, output format, guardrails,
escalation. One definition per role, in this folder only.
