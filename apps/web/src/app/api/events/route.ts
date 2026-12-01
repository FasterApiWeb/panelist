import { NextResponse } from "next/server";
import { prisma } from "@panelist/db";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");
  const status = searchParams.get("status");
  const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 100);
  const offset = parseInt(searchParams.get("offset") || "0");

  const where: Record<string, unknown> = {
    visibility: "public",
  };
  if (type) where.type = type;
  if (status) where.status = status;

  const [events, total] = await Promise.all([
    prisma.event.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        type: true,
        status: true,
        startsAt: true,
        endsAt: true,
        location: true,
        isOnline: true,
        topics: true,
        coverImage: true,
        owner: { select: { name: true, handle: true } },
        _count: {
          select: {
            eventRoles: {
              where: { role: "participant", status: "accepted" },
            },
          },
        },
      },
      orderBy: { startsAt: "asc" },
      take: limit,
      skip: offset,
    }),
    prisma.event.count({ where }),
  ]);

  return NextResponse.json({ events, total, limit, offset });
}
