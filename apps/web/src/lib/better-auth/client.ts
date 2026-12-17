"use client";

import { createAuthClient } from "better-auth/react";
import { magicLinkClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [magicLinkClient()] });

// Normalizes `{ error }` results and thrown network failures into one message.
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
