"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import type { ActionResult } from "./shared";

export async function createOrganization(data: {
  name: string;
  domain?: string;
}): Promise<ActionResult<{ id: string }>> {
  await requireUser();

  if (!data.name || data.name.trim().length === 0) {
    return { error: "Organization name is required" };
  }
  if (data.name.length > 200) {
    return { error: "Name must be 200 characters or less" };
  }

  const org = await prisma.organization.create({
    data: {
      name: data.name.trim(),
      domain: data.domain?.trim() || null,
    },
  });

  revalidatePath("/organizations");
  return { success: true, data: { id: org.id } };
}

export async function updateOrganization(
  orgId: string,
  data: { name: string; domain?: string }
): Promise<ActionResult> {
  await requireUser();

  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) return { error: "Organization not found" };

  if (!data.name || data.name.trim().length === 0) {
    return { error: "Organization name is required" };
  }

  await prisma.organization.update({
    where: { id: orgId },
    data: {
      name: data.name.trim(),
      domain: data.domain?.trim() || null,
    },
  });

  revalidatePath("/organizations");
  return { success: true };
}

export async function deleteOrganization(orgId: string): Promise<ActionResult> {
  await requireUser();

  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: { _count: { select: { sponsors: true } } },
  });
  if (!org) return { error: "Organization not found" };
  if (org._count.sponsors > 0) {
    return { error: "Remove all sponsorships before deleting this organization" };
  }

  await prisma.organization.delete({ where: { id: orgId } });

  revalidatePath("/organizations");
  return { success: true };
}

export async function listOrganizations(search?: string) {
  return prisma.organization.findMany({
    where: search
      ? { name: { contains: search, mode: "insensitive" } }
      : undefined,
    include: { _count: { select: { sponsors: true } } },
    orderBy: { name: "asc" },
    take: 50,
  });
}
