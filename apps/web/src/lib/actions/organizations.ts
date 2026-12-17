"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { canManageOrganization } from "@/lib/auth-rbac";
import { prisma } from "@panelist/db";
import { logAudit, type ActionResult } from "./shared";

export async function createOrganization(data: {
  name: string;
  domain?: string;
}): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!data.name || data.name.trim().length === 0) {
    return { error: "Organization name is required" };
  }
  if (data.name.length > 200) {
    return { error: "Name must be 200 characters or less" };
  }
  if (data.domain && data.domain.trim().length > 253) {
    return { error: "Domain must be 253 characters or less" };
  }

  const org = await prisma.organization.create({
    data: {
      ownerId: dbUser.id,
      name: data.name.trim(),
      domain: data.domain?.trim() || null,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    entity: "organization",
    entityId: org.id,
    action: "created",
    after: { name: org.name, domain: org.domain },
  });

  revalidatePath("/organizations");
  return { success: true, data: { id: org.id } };
}

export async function updateOrganization(
  orgId: string,
  data: { name: string; domain?: string },
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) return { error: "Organization not found" };

  if (!canManageOrganization({ ownerId: org.ownerId ?? null }, { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) })) {
    return { error: "Not authorized" };
  }

  if (!data.name || data.name.trim().length === 0) {
    return { error: "Organization name is required" };
  }
  if (data.name.length > 200) {
    return { error: "Name must be 200 characters or less" };
  }
  if (data.domain && data.domain.trim().length > 253) {
    return { error: "Domain must be 253 characters or less" };
  }

  const updatedName = data.name.trim();
  const updatedDomain = data.domain?.trim() || null;

  await prisma.organization.update({
    where: { id: orgId },
    data: {
      name: updatedName,
      domain: updatedDomain,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    entity: "organization",
    entityId: orgId,
    action: "updated",
    before: { name: org.name, domain: org.domain },
    after: { name: updatedName, domain: updatedDomain },
  });

  revalidatePath("/organizations");
  return { success: true };
}

export async function deleteOrganization(orgId: string): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: { _count: { select: { sponsors: true } } },
  });
  if (!org) return { error: "Organization not found" };

  if (!canManageOrganization({ ownerId: org.ownerId ?? null }, { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) })) {
    return { error: "Not authorized" };
  }

  if (org._count.sponsors > 0) {
    return { error: "Remove all sponsorships before deleting this organization" };
  }

  await prisma.organization.delete({ where: { id: orgId } });

  await logAudit({
    actorId: dbUser.id,
    entity: "organization",
    entityId: orgId,
    action: "deleted",
    before: { name: org.name },
  });

  revalidatePath("/organizations");
  return { success: true };
}
