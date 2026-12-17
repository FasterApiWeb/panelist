// Internal server helpers. No "use server": these must not be client-callable actions.

import { headers } from "next/headers";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma, Prisma } from "@panelist/db";
import type { AuditCategory } from "@panelist/db";
import { redactTelemetryObject } from "@panelist/shared";

export type ActionResult<T = void> = { error?: string; success?: boolean } & (T extends void ? unknown : { data?: T });

export const AUDIT_EVENT_TAXONOMY = {
  eventCreated: { category: "event", entity: "event", action: "created" },
  eventStatusChanged: { category: "event", entity: "event", action: "status_changed" },
  eventDeleted: { category: "event", entity: "event", action: "deleted" },
  eventRestored: { category: "admin", entity: "event", action: "restored" },
  roleRegistered: { category: "registration", entity: "event_role", action: "registered" },
  roleWaitlisted: { category: "registration", entity: "event_role", action: "waitlisted" },
  roleInvited: { category: "rbac", entity: "event_role", action: "invited" },
  roleStatusChanged: { category: "rbac", entity: "event_role", action: "role_status_changed" },
  ticketIssued: { category: "ticket", entity: "ticket", action: "issued" },
  ticketCheckedIn: { category: "ticket", entity: "ticket", action: "checked_in" },
  scoreSubmitted: { category: "judging", entity: "score", action: "scored" },
  resultsFinalized: { category: "judging", entity: "result", action: "finalized" },
  sponsorConfirmed: { category: "sponsor", entity: "sponsor", action: "confirmed" },
  sponsorshipStatusUpdated: {
    category: "sponsor",
    entity: "sponsorship_request",
    action: "status_updated",
  },
  winnerContactConsentUpdated: {
    category: "sponsor",
    entity: "submission",
    action: "winner_consent_updated",
  },
  winnerContactViewed: {
    category: "sponsor",
    entity: "submission",
    action: "winner_contact_viewed",
  },
  reportResolved: { category: "moderation", entity: "report", action: "resolved" },
} as const satisfies Record<
  string,
  { category: AuditCategory; entity: string; action: string }
>;

export function resolveAuditCategory(
  entity: string,
  action: string,
  explicitCategory?: AuditCategory,
): AuditCategory {
  if (explicitCategory) return explicitCategory;

  for (const entry of Object.values(AUDIT_EVENT_TAXONOMY)) {
    if (entry.entity === entity && entry.action === action) {
      return entry.category;
    }
  }

  if (entity === "event" && action === "restored") return "admin";
  if (
    entity === "event" ||
    entity === "event_series" ||
    entity === "track" ||
    entity === "criterion" ||
    entity === "timer" ||
    entity === "announcement" ||
    entity === "talk"
  ) {
    return "event";
  }
  if (entity === "event_role") {
    return action === "registered" ||
      action === "waitlisted" ||
      action === "withdrawn"
      ? "registration"
      : "rbac";
  }
  if (entity === "organization_member") return "rbac";
  if (
    entity === "organization" ||
    entity === "sponsor" ||
    entity === "sponsorship_request"
  ) {
    return "sponsor";
  }
  if (
    entity === "submission" &&
    (action === "winner_consent_updated" || action === "winner_contact_viewed")
  ) {
    return "sponsor";
  }
  if (
    entity === "score" ||
    entity === "result" ||
    entity === "assignment" ||
    entity === "comparison" ||
    entity === "appeal"
  ) {
    return "judging";
  }
  if (entity === "ticket") return "ticket";
  if (entity === "report") return "moderation";
  return "domain";
}

export async function getRequestIdFromHeaders(): Promise<string | undefined> {
  try {
    const reqHeaders = await headers();
    return (
      reqHeaders.get("x-request-id") ??
      reqHeaders.get("x-vercel-id") ??
      undefined
    );
  } catch {
    return undefined;
  }
}

export async function getAuthenticatedUser() {
  const authUser = await requireUser();
  const dbUser = await ensureDbUser(authUser);
  return { authUser, dbUser };
}

export async function requireOrganizer(eventId: string, userId: string): Promise<boolean> {
  const role = await prisma.eventRole.findFirst({
    where: {
      eventId,
      userId,
      role: { in: ["organizer", "co_organizer"] },
      status: "accepted",
    },
  });
  return !!role;
}

export async function requireOrganizerOrFail(eventId: string, userId: string): Promise<ActionResult | null> {
  const isOrg = await requireOrganizer(eventId, userId);
  if (!isOrg) return { error: "Not authorized" };
  return null;
}

/** Throwing variant: cannot be silently discarded by callers. */
export async function assertOrganizer(eventId: string, userId: string): Promise<void> {
  const err = await requireOrganizerOrFail(eventId, userId);
  if (err) throw new Error("Not authorized");
}

function sanitizeAuditJson(
  value: Record<string, unknown> | Prisma.InputJsonValue | null | undefined,
): Prisma.InputJsonValue | undefined {
  if (value === undefined || value === null) return undefined;
  return redactTelemetryObject(value) as Prisma.InputJsonValue;
}

export async function logAudit(params: {
  actorId: string;
  eventId?: string;
  category?: AuditCategory;
  entity: string;
  entityId: string;
  action: string;
  requestId?: string | null;
  before?: Record<string, unknown> | Prisma.InputJsonValue | null;
  after?: Record<string, unknown> | Prisma.InputJsonValue | null;
  metadata?: Record<string, unknown> | Prisma.InputJsonValue | null;
}) {
  const category = resolveAuditCategory(
    params.entity,
    params.action,
    params.category,
  );
  const requestId =
    params.requestId !== undefined
      ? params.requestId
      : await getRequestIdFromHeaders();

  const before = sanitizeAuditJson(params.before);
  const after = sanitizeAuditJson(params.after);
  const metadata = sanitizeAuditJson(params.metadata);

  return prisma.auditLog.create({
    data: {
      actorId: params.actorId,
      ...(params.eventId !== undefined ? { eventId: params.eventId } : {}),
      category,
      entity: params.entity,
      entityId: params.entityId,
      action: params.action,
      ...(requestId ? { requestId } : {}),
      ...(before !== undefined ? { before } : {}),
      ...(after !== undefined ? { after } : {}),
      ...(metadata !== undefined ? { metadata } : {}),
    },
  });
}
