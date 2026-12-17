import { NextResponse, type NextRequest } from "next/server";
import { getNeonAuth } from "@/lib/neon-auth/server";

const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/signup",
  "/auth",
  "/events",
  "/u",
  "/verify",
  "/api",
  "/about",
  "/privacy",
  "/terms",
  "/contact",
];

let guard: ReturnType<ReturnType<typeof getNeonAuth>["middleware"]> | undefined;

export function proxy(request: NextRequest) {
  // CI/Dependabot builds have no secrets; never throw on empty env.
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_COOKIE_SECRET) {
    return NextResponse.next();
  }
  guard ??= getNeonAuth().middleware({ loginUrl: "/login", publicRoutes: PUBLIC_ROUTES });
  return guard(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
