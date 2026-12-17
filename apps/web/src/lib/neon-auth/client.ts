"use client";

import { createAuthClient } from "@neon/auth/next";

export const authClient = createAuthClient();

// The client throws on HTTP failures but returns `{ error }` for rejected requests; normalize both.
export async function authErrorFrom(
  call: Promise<{ error?: { message?: string } | null }>,
  fallback: string,
): Promise<string | null> {
  try {
    const { error } = await call;
    return error ? error.message || fallback : null;
  } catch (err) {
    return err instanceof Error && err.message ? err.message : fallback;
  }
}

export function authCallbackUrl(next?: string) {
  const url = new URL("/auth/callback", window.location.origin);
  if (next) url.searchParams.set("next", next);
  return url.toString();
}
