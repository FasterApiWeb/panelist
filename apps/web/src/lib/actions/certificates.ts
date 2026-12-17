"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { requireOrganizerOrFail, logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

type CertKind = "organizing" | "judging" | "mentoring" | "participation" | "winner" | "speaking" | "volunteering";

export async function issueCertificate(
  eventId: string,
  data: { userId: string; kind: string; trackId?: string; place?: number }
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const authErr = await requireOrganizerOrFail(eventId, dbUser.id);
  if (authErr) return authErr;

  const cert = await prisma.certificate.create({
    data: {
      eventId,
      userId: data.userId,
      kind: data.kind as CertKind,
      trackId: data.trackId || null,
      place: data.place ?? null,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "certificate",
    entityId: cert.id,
    action: "issued",
    after: { userId: data.userId, kind: data.kind },
  });

  revalidatePath(`/events`);
  return { success: true };
}

export async function bulkIssueCertificates(
  eventId: string,
  kind: string
): Promise<Result & { count?: number }> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(eventId, dbUser.id);
  if (authErr) return authErr;

  const roleMap: Record<string, string> = {
    participation: "participant",
    judging: "judge",
    mentoring: "mentor",
    organizing: "organizer",
    speaking: "speaker",
    volunteering: "volunteer",
  };

  const targetRole = roleMap[kind];
  if (!targetRole) return { error: "Invalid certificate kind for bulk issue" };

  const roles = await prisma.eventRole.findMany({
    where: {
      eventId,
      role: targetRole as "organizer" | "co_organizer" | "judge" | "mentor" | "participant" | "speaker" | "volunteer",
      status: "accepted",
    },
    select: { userId: true },
  });

  const existing = await prisma.certificate.findMany({
    where: { eventId, kind: kind as CertKind },
    select: { userId: true },
  });
  const existingIds = new Set(existing.map((c) => c.userId));

  const toCreate = roles.filter((r) => !existingIds.has(r.userId));

  if (toCreate.length === 0) return { error: "All certificates already issued" };

  await prisma.certificate.createMany({
    data: toCreate.map((r) => ({
      eventId,
      userId: r.userId,
      kind: kind as CertKind,
    })),
  });

  await logAudit({
    actorId: dbUser.id,
    eventId,
    entity: "certificate",
    entityId: eventId,
    action: "bulk_issued",
    after: { kind, count: toCreate.length },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  return { success: true, count: toCreate.length };
}

export async function revokeCertificate(
  certificateId: string,
  reason: string
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const cert = await prisma.certificate.findUnique({
    where: { id: certificateId },
    select: { eventId: true, event: { select: { slug: true } } },
  });
  if (!cert) return { error: "Certificate not found" };

  const authErr = await requireOrganizerOrFail(cert.eventId, dbUser.id);
  if (authErr) return authErr;

  await prisma.certificate.update({
    where: { id: certificateId },
    data: { revokedAt: new Date(), revokeReason: reason || null },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: cert.eventId,
    entity: "certificate",
    entityId: certificateId,
    action: "revoked",
    after: { reason },
  });

  revalidatePath(`/events/${cert.event.slug}/manage`);
  return { success: true };
}

export async function getUserCertificates(userId: string) {
  return prisma.certificate.findMany({
    where: { userId, revokedAt: null },
    include: {
      event: { select: { name: true, slug: true } },
    },
    orderBy: { issuedAt: "desc" },
  });
}
