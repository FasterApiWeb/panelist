// Server-only query helper (never "use server").

import { prisma } from "@panelist/db";

export async function listOrganizationsForActor(
  actor: { id: string; isAdmin: boolean },
  search?: string,
) {
  return prisma.organization.findMany({
    where: {
      ...(actor.isAdmin
        ? {}
        : {
            OR: [
              { ownerId: actor.id },
              { members: { some: { userId: actor.id } } },
            ],
          }),
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    },
    include: {
      _count: { select: { sponsors: true } },
      members: {
        select: {
          id: true,
          userId: true,
          role: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              displayName: true,
              handle: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
      sponsorshipRequests: {
        select: {
          id: true,
          eventId: true,
          direction: true,
          tier: true,
          status: true,
          message: true,
          createdAt: true,
          event: {
            select: { id: true, name: true, slug: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
    },
    orderBy: { name: "asc" },
    take: 50,
  });
}
