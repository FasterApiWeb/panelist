"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import {
  bulkIssueCertificatesSchema,
  issueCertificateSchema,
  uuidSchema,
} from "@/lib/validation";
import { prisma } from "@panelist/db";
import { requireOrganizerOrFail, logAudit } from "./shared";

type Result = { error?: string; success?: boolean };

type CertKind =
  | "organizing"
  | "judging"
  | "mentoring"
  | "participation"
  | "winner"
  | "speaking"
  | "volunteering";

export async function issueCertificate(
  eventId: string,
  data: { userId: string; kind: string; trackId?: string; place?: number },
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = issueCertificateSchema.safeParse({ eventId, ...data });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId, deletedAt: null },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(parsed.data.eventId, dbUser.id);
  if (authErr) return authErr;

  const recipientRole = await prisma.eventRole.findFirst({
    where: {
      eventId: parsed.data.eventId,
      userId: parsed.data.userId,
      status: "accepted",
    },
    select: { id: true },
  });
  if (!recipientRole) {
    return { error: "User does not hold an accepted role in this event" };
  }

  if (parsed.data.trackId) {
    const track = await prisma.track.findFirst({
      where: { id: parsed.data.trackId, eventId: parsed.data.eventId },
      select: { id: true },
    });
    if (!track) {
      return { error: "Track does not belong to this event" };
    }
  }

  const cert = await prisma.certificate.create({
    data: {
      eventId: parsed.data.eventId,
      userId: parsed.data.userId,
      kind: parsed.data.kind as CertKind,
      trackId: parsed.data.trackId || null,
      place: parsed.data.place ?? null,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsed.data.eventId,
    entity: "certificate",
    entityId: cert.id,
    action: "issued",
    after: { userId: parsed.data.userId, kind: parsed.data.kind },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  revalidatePath("/dashboard");
  return { success: true };
}

export async function bulkIssueCertificates(
  eventId: string,
  kind: string,
): Promise<Result & { count?: number }> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsed = bulkIssueCertificatesSchema.safeParse({ eventId, kind });
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }

  const event = await prisma.event.findUnique({
    where: { id: parsed.data.eventId, deletedAt: null },
    select: { slug: true },
  });
  if (!event) return { error: "Event not found" };

  const authErr = await requireOrganizerOrFail(parsed.data.eventId, dbUser.id);
  if (authErr) return authErr;

  const roleMap: Record<
    string,
    Array<
      | "organizer"
      | "co_organizer"
      | "judge"
      | "mentor"
      | "participant"
      | "speaker"
      | "volunteer"
    >
  > = {
    participation: ["participant"],
    judging: ["judge"],
    mentoring: ["mentor"],
    organizing: ["organizer", "co_organizer"],
    speaking: ["speaker"],
    volunteering: ["volunteer"],
  };

  const targetRoles = roleMap[parsed.data.kind];
  if (!targetRoles) return { error: "Invalid certificate kind for bulk issue" };

  const roles = await prisma.eventRole.findMany({
    where: {
      eventId: parsed.data.eventId,
      role: { in: targetRoles },
      status: "accepted",
    },
    select: { userId: true },
  });

  const existing = await prisma.certificate.findMany({
    where: { eventId: parsed.data.eventId, kind: parsed.data.kind as CertKind },
    select: { userId: true },
  });
  const existingIds = new Set(existing.map((c) => c.userId));

  const seenUserIds = new Set<string>();
  const toCreate: Array<{ userId: string }> = [];
  for (const r of roles) {
    if (existingIds.has(r.userId) || seenUserIds.has(r.userId)) continue;
    seenUserIds.add(r.userId);
    toCreate.push(r);
  }

  if (toCreate.length === 0) return { error: "All certificates already issued" };

  await prisma.certificate.createMany({
    data: toCreate.map((r) => ({
      eventId: parsed.data.eventId,
      userId: r.userId,
      kind: parsed.data.kind as CertKind,
    })),
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: parsed.data.eventId,
    entity: "certificate",
    entityId: parsed.data.eventId,
    action: "bulk_issued",
    after: { kind: parsed.data.kind, count: toCreate.length },
  });

  revalidatePath(`/events/${event.slug}/manage`);
  revalidatePath("/dashboard");
  return { success: true, count: toCreate.length };
}

export async function revokeCertificate(
  certificateId: string,
  reason: string,
): Promise<Result> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const parsedId = uuidSchema.safeParse(certificateId);
  if (!parsedId.success) return { error: parsedId.error.issues[0].message };

  const cert = await prisma.certificate.findUnique({
    where: { id: parsedId.data },
    select: {
      eventId: true,
      event: { select: { slug: true, deletedAt: true } },
    },
  });
  if (!cert || cert.event.deletedAt !== null) {
    return { error: "Certificate not found" };
  }

  const authErr = await requireOrganizerOrFail(cert.eventId, dbUser.id);
  if (authErr) return authErr;

  const trimmedReason = typeof reason === "string" ? reason.trim().slice(0, 500) : "";

  await prisma.certificate.update({
    where: { id: parsedId.data },
    data: { revokedAt: new Date(), revokeReason: trimmedReason || null },
  });

  await logAudit({
    actorId: dbUser.id,
    eventId: cert.eventId,
    entity: "certificate",
    entityId: parsedId.data,
    action: "revoked",
    after: { reason: trimmedReason },
  });

  revalidatePath(`/events/${cert.event.slug}/manage`);
  revalidatePath("/dashboard");
  return { success: true };
}
