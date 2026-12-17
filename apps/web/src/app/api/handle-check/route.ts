import { NextResponse } from "next/server";
import { prisma } from "@panelist/db";
import { getUser } from "@/lib/auth";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  extractClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

export async function GET(request: Request) {
  const ip = extractClientIp(request.headers);
  const rl = await checkRateLimit("handle_check", ip);
  if (!rl.allowed) {
    return rateLimitResponse(rl);
  }
  const rlHeaders = buildRateLimitHeaders(rl);

  const { searchParams } = new URL(request.url);
  const handle = searchParams.get("handle");

  if (!handle || handle.length < 3) {
    return NextResponse.json(
      { available: false, reason: "too_short" },
      { headers: { ...rlHeaders } },
    );
  }

  if (handle.length > 30 || !/^[a-zA-Z0-9_-]+$/.test(handle)) {
    return NextResponse.json(
      { available: false, reason: "invalid_chars" },
      { headers: { ...rlHeaders } },
    );
  }

  const user = await getUser();
  const existing = await prisma.user.findUnique({
    where: { handle },
    select: { id: true },
  });

  const available = !existing || Boolean(user && existing.id === user.id);
  return NextResponse.json({ available }, { headers: { ...rlHeaders } });
}
