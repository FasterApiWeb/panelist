"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { canManageOrganization } from "@/lib/auth-rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  canManageOrgSponsorProfile,
  type OrganizationMemberRole,
} from "@/lib/sponsors";
import {
  addOrganizationMemberSchema,
  togglePublicSponsorProfileSchema,
  uuidSchema,
  validateSponsorPayload,
} from "@/lib/validation";
import { prisma } from "@panelist/db";
import { logger } from "@panelist/shared";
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
    category: "sponsor",
    entity: "organization",
    entityId: org.id,
    action: "created",
    after: { name: org.name, domain: org.domain },
  });

  logger.info("organization.created", {
    actorId: dbUser.id,
    outcome: "success",
    metadata: { organizationId: org.id },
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
  if (!org) {
    logger.warn("organization.updated", {
      actorId: dbUser.id,
      outcome: "not_found",
      metadata: { organizationId: orgId },
    });
    return { error: "Organization not found" };
  }

  if (!canManageOrganization({ ownerId: org.ownerId ?? null }, { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) })) {
    logger.warn("organization.updated", {
      actorId: dbUser.id,
      outcome: "denied",
      metadata: { organizationId: orgId },
    });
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
    category: "sponsor",
    entity: "organization",
    entityId: orgId,
    action: "updated",
    before: { name: org.name, domain: org.domain },
    after: { name: updatedName, domain: updatedDomain },
  });

  logger.info("organization.updated", {
    actorId: dbUser.id,
    outcome: "success",
    metadata: { organizationId: orgId },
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
  if (!org) {
    logger.warn("organization.deleted", {
      actorId: dbUser.id,
      outcome: "not_found",
      metadata: { organizationId: orgId },
    });
    return { error: "Organization not found" };
  }

  if (!canManageOrganization({ ownerId: org.ownerId ?? null }, { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) })) {
    logger.warn("organization.deleted", {
      actorId: dbUser.id,
      outcome: "denied",
      metadata: { organizationId: orgId },
    });
    return { error: "Not authorized" };
  }

  if (org._count.sponsors > 0) {
    return { error: "Remove all sponsorships before deleting this organization" };
  }

  await prisma.organization.delete({ where: { id: orgId } });

  await logAudit({
    actorId: dbUser.id,
    category: "sponsor",
    entity: "organization",
    entityId: orgId,
    action: "deleted",
    before: { name: org.name },
  });

  logger.info("organization.deleted", {
    actorId: dbUser.id,
    outcome: "success",
    metadata: { organizationId: orgId },
  });

  revalidatePath("/organizations");
  return { success: true };
}

export async function togglePublicSponsorProfile(
  orgId: string,
  data: { enabled: boolean; sponsorSummary?: string | null },
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `org-profile:${dbUser.id}`);
  if (!rl.allowed) {
    logger.warn("organization.sponsor_profile_updated", {
      actorId: dbUser.id,
      outcome: "rate_limited",
      metadata: { organizationId: orgId },
    });
    return { error: "Too many requests. Please try again later." };
  }

  const validation = validateSponsorPayload(togglePublicSponsorProfileSchema, {
    orgId,
    ...data,
  });
  if (!validation.ok) {
    logger.warn("organization.sponsor_profile_updated", {
      actorId: dbUser.id,
      outcome: "validation_error",
      metadata: { organizationId: orgId },
    });
    return { error: validation.error };
  }

  const org = await prisma.organization.findUnique({
    where: { id: validation.data.orgId },
    include: {
      members: {
        select: { organizationId: true, userId: true, role: true },
      },
    },
  });
  if (!org) return { error: "Organization not found" };

  if (
    !canManageOrgSponsorProfile({
      org: { ownerId: org.ownerId ?? null },
      actor: { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) },
      memberships: org.members,
    })
  ) {
    logger.warn("organization.sponsor_profile_updated", {
      actorId: dbUser.id,
      outcome: "denied",
      metadata: { organizationId: org.id },
    });
    return { error: "Not authorized" };
  }

  const nextSummary =
    validation.data.sponsorSummary !== undefined
      ? validation.data.sponsorSummary?.trim() || null
      : org.sponsorSummary;

  await prisma.organization.update({
    where: { id: org.id },
    data: {
      publicSponsorProfileEnabled: validation.data.enabled,
      sponsorSummary: nextSummary,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    category: "sponsor",
    entity: "organization",
    entityId: org.id,
    action: "sponsor_profile_updated",
    before: {
      publicSponsorProfileEnabled: org.publicSponsorProfileEnabled,
      sponsorSummary: org.sponsorSummary,
    },
    after: {
      publicSponsorProfileEnabled: validation.data.enabled,
      sponsorSummary: nextSummary,
    },
  });

  logger.info("organization.sponsor_profile_updated", {
    actorId: dbUser.id,
    outcome: "success",
    metadata: {
      organizationId: org.id,
      enabled: validation.data.enabled,
    },
  });

  revalidatePath("/organizations");
  revalidatePath("/sponsors");
  return { success: true };
}

export async function addOrganizationMember(
  orgId: string,
  email: string,
  role: OrganizationMemberRole = "rep",
): Promise<ActionResult<{ id: string }>> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `org-member:${dbUser.id}`);
  if (!rl.allowed) {
    return { error: "Too many requests. Please try again later." };
  }

  const validation = validateSponsorPayload(addOrganizationMemberSchema, {
    orgId,
    email,
    role,
  });
  if (!validation.ok) {
    return { error: validation.error };
  }

  const org = await prisma.organization.findUnique({
    where: { id: validation.data.orgId },
    include: {
      members: {
        select: { organizationId: true, userId: true, role: true },
      },
    },
  });
  if (!org) return { error: "Organization not found" };

  if (
    !canManageOrgSponsorProfile({
      org: { ownerId: org.ownerId ?? null },
      actor: { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) },
      memberships: org.members,
    })
  ) {
    logger.warn("organization.member_added", {
      actorId: dbUser.id,
      outcome: "denied",
      metadata: { organizationId: org.id },
    });
    return { error: "Not authorized" };
  }

  const normalizedEmail = validation.data.email.toLowerCase();
  const targetUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (!targetUser) {
    return {
      error: "No Panelist account found for that email. Ask them to sign up first.",
    };
  }

  if (org.ownerId === targetUser.id && validation.data.role !== "owner") {
    return { error: "Organization owner cannot be downgraded to rep" };
  }

  const member = await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: org.id,
        userId: targetUser.id,
      },
    },
    create: {
      organizationId: org.id,
      userId: targetUser.id,
      role: validation.data.role,
    },
    update: {
      role: validation.data.role,
    },
  });

  await logAudit({
    actorId: dbUser.id,
    category: "rbac",
    entity: "organization_member",
    entityId: member.id,
    action: "added",
    after: {
      organizationId: org.id,
      userId: targetUser.id,
      role: validation.data.role,
    },
  });

  logger.info("organization.member_added", {
    actorId: dbUser.id,
    outcome: "success",
    metadata: {
      organizationId: org.id,
      targetUserId: targetUser.id,
      role: validation.data.role,
    },
  });

  revalidatePath("/organizations");
  return { success: true, data: { id: member.id } };
}

export async function removeOrganizationMember(
  orgId: string,
  userId: string,
): Promise<ActionResult> {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const rl = await checkRateLimit("mutation_action", `org-member:${dbUser.id}`);
  if (!rl.allowed) {
    return { error: "Too many requests. Please try again later." };
  }

  const parsedOrgId = uuidSchema.safeParse(orgId);
  if (!parsedOrgId.success) return { error: parsedOrgId.error.issues[0].message };
  const parsedUserId = uuidSchema.safeParse(userId);
  if (!parsedUserId.success) return { error: parsedUserId.error.issues[0].message };

  const org = await prisma.organization.findUnique({
    where: { id: parsedOrgId.data },
    include: {
      members: {
        select: { organizationId: true, userId: true, role: true },
      },
    },
  });
  if (!org) return { error: "Organization not found" };

  if (
    !canManageOrgSponsorProfile({
      org: { ownerId: org.ownerId ?? null },
      actor: { id: dbUser.id, isAdmin: Boolean(dbUser.isAdmin) },
      memberships: org.members,
    })
  ) {
    logger.warn("organization.member_removed", {
      actorId: dbUser.id,
      outcome: "denied",
      metadata: { organizationId: org.id },
    });
    return { error: "Not authorized" };
  }

  if (org.ownerId === parsedUserId.data) {
    return { error: "Organization owner cannot be removed" };
  }

  const existing = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: {
        organizationId: org.id,
        userId: parsedUserId.data,
      },
    },
  });
  if (!existing) return { error: "Member not found" };

  await prisma.organizationMember.delete({
    where: { id: existing.id },
  });

  await logAudit({
    actorId: dbUser.id,
    category: "rbac",
    entity: "organization_member",
    entityId: existing.id,
    action: "removed",
    before: {
      organizationId: org.id,
      userId: parsedUserId.data,
      role: existing.role,
    },
  });

  logger.info("organization.member_removed", {
    actorId: dbUser.id,
    outcome: "success",
    metadata: {
      organizationId: org.id,
      targetUserId: parsedUserId.data,
    },
  });

  revalidatePath("/organizations");
  return { success: true };
}
