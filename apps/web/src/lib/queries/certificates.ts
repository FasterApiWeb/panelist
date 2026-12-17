// Server-only query helper (never "use server").

import { prisma } from "@panelist/db";
import { PUBLIC_EVENT_DIRECTORY_WHERE } from "@/lib/visibility";

export async function getUserCertificates(userId: string) {
  return prisma.certificate.findMany({
    where: {
      userId,
      revokedAt: null,
      event: PUBLIC_EVENT_DIRECTORY_WHERE,
    },
    include: {
      event: { select: { name: true, slug: true } },
    },
    orderBy: { issuedAt: "desc" },
  });
}
