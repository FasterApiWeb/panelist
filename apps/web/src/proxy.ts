import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { sanitizeNextUrl } from "@/lib/auth-rbac";

const PUBLIC_ROUTES = [
  "/",
  "/login",
  "/signup",
  "/events",
  "/sponsors",
  "/u",
  "/api",
  "/about",
  "/privacy",
  "/terms",
  "/contact",
  "/robots.txt",
  "/sitemap.xml",
];

// Signed-in pages under a public prefix. Gating them here keeps ?next=, which
// requireUser()'s bare redirect to /login can't know.
const PROTECTED_UNDER_PUBLIC = [/^\/events\/new\/?$/, /^\/events\/[^/]+\/manage(\/|$)/];

function isPublic(pathname: string) {
  if (PROTECTED_UNDER_PUBLIC.some((re) => re.test(pathname))) return false;
  return PUBLIC_ROUTES.some((route) =>
    route === "/" ? pathname === "/" : pathname === route || pathname.startsWith(`${route}/`),
  );
}

// `'unsafe-inline'` is required: with cacheComponents (PPR) the static shell is built
// before any request, so nonces can't be injected, and Next.js streams the RSC payload
// through many inline scripts that no fixed hash list can cover. Browsers ignore
// `'unsafe-inline'` when any hash or nonce is also listed, so don't add one.
function buildCspHeader(isHttps: boolean): string {
  const isDev = process.env.NODE_ENV === "development";
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://avatars.githubusercontent.com https://lh3.googleusercontent.com",
    "font-src 'self' data:",
    "connect-src 'self' https://accounts.google.com https://github.com https://vitals.vercel-insights.com https://va.vercel-scripts.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com https://github.com",
    "object-src 'none'",
    // Only over https: on a plain-http production server (CI, local `next start`) it would
    // rewrite every script and stylesheet to https and break the page.
    ...(isHttps ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

// Cookie presence only: an optimistic gate. Pages still verify the session via requireUser().
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!isPublic(pathname) && !getSessionCookie(request)) {
    const safeNext = sanitizeNextUrl(`${pathname}${search}`);
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", safeNext);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const cspHeader = buildCspHeader(request.nextUrl.protocol === "https:");
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Content-Security-Policy", cspHeader);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|_vercel|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
