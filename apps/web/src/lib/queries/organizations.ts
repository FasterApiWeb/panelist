// Server-only query helper (never "use server").

import { prisma } from "@panelist/db";

export async function listOrganizationsForActor(
  actor: { id: string; isAdmin: boolean },
  search?: string,
) {
  return prisma.organization.findMany({
    where: {
      ...(actor.isAdmin ? {} : { ownerId: actor.id }),
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    },
    include: { _count: { select: { sponsors: true } } },
    orderBy: { name: "asc" },
    take: 50,
  });
}
