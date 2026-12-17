import { getAuth } from "@/lib/better-auth/server";
import {
  checkRateLimit,
  extractClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

export function GET(request: Request) {
  return getAuth().handler(request);
}

export async function POST(request: Request) {
  const { pathname } = new URL(request.url);

  if (pathname.startsWith("/api/auth/sign-in/magic-link")) {
    const ip = extractClientIp(request.headers);
    const rl = await checkRateLimit("auth_magic_link", ip);
    if (!rl.allowed) {
      return rateLimitResponse(rl);
    }
  } else if (pathname.startsWith("/api/auth/sign-in")) {
    const ip = extractClientIp(request.headers);
    const rl = await checkRateLimit("mutation_action", `auth:${ip}`);
    if (!rl.allowed) {
      return rateLimitResponse(rl);
    }
  }

  return getAuth().handler(request);
}
