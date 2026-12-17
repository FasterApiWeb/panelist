import { NextResponse } from "next/server";
import { prisma } from "@panelist/db";
import { validateEventsListQuery } from "@/lib/auth-rbac";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  extractClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { PUBLIC_EVENT_DIRECTORY_WHERE } from "@/lib/visibility";

export async function GET(request: Request) {
  const ip = extractClientIp(request.headers);
  const rl = await checkRateLimit("public_read", ip);
  if (!rl.allowed) {
    return rateLimitResponse(rl);
  }

  const rlHeaders = buildRateLimitHeaders(rl);
  const { searchParams } = new URL(request.url);
  const parsed = validateEventsListQuery(searchParams);
  if (!parsed.ok) {
    return NextResponse.json(parsed.response, {
      status: 400,
      headers: { ...rlHeaders },
    });
  }

  const { type, status, limit, offset } = parsed.data;

  const where = {
    ...PUBLIC_EVENT_DIRECTORY_WHERE,
    ...(type ? { type } : {}),
    ...(status ? { status } : {}),
  };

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
        visibility: true,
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

  return NextResponse.json(
    { events, total, limit, offset },
    { headers: { ...rlHeaders } },
  );
}
