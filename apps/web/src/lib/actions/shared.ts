"use server";

import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma, Prisma } from "@panelist/db";

export type ActionResult<T = void> = { error?: string; success?: boolean } & (T extends void ? unknown : { data?: T });

export async function getAuthenticatedUser() {
  const supabaseUser = await requireUser();
  const dbUser = await ensureDbUser(supabaseUser);
  return { supabaseUser, dbUser };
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

export async function logAudit(params: {
  actorId: string;
  eventId: string;
  entity: string;
  entityId: string;
  action: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
}) {
  return prisma.auditLog.create({ data: params });
}
