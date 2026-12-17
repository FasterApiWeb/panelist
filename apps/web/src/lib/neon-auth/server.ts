import { createNeonAuth, type NeonAuth } from "@neon/auth/next/server";

let instance: NeonAuth | undefined;

// Created on first use: createNeonAuth throws without its env vars, which would fail `next build`.
export function getNeonAuth(): NeonAuth {
  instance ??= createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL!,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
  });
  return instance;
}
