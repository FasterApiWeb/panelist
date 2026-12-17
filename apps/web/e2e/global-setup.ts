import { randomBytes } from "node:crypto";
import fs from "node:fs";
import { request, type FullConfig } from "@playwright/test";
import { prisma } from "@panelist/db";
import {
  AUTH_DIR,
  EMPTY_AUTH_STATE,
  PERSONAS,
  authStatePath,
} from "./helpers/auth";

export async function seedAuthStates(explicitBaseURL?: string): Promise<void> {
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  const isCI = process.env.CI === "true" || process.env.CI === "1";

  if (process.env.E2E_NO_DB === "1") {
    if (isCI) {
      throw new Error(
        "E2E_NO_DB=1 is not allowed in CI; seeded Postgres is required for authenticated E2E.",
      );
    }
    console.warn(
      "[e2e global-setup] E2E_NO_DB=1 set; skipping Better Auth session seeding and writing empty storageStates.",
    );
    for (const persona of PERSONAS) {
      fs.writeFileSync(
        authStatePath(persona.role),
        JSON.stringify(EMPTY_AUTH_STATE, null, 2),
      );
    }
    return;
  }

  if (!process.env.DATABASE_URL) {
    throw new Error(
      "DATABASE_URL must be set for seeded Playwright E2E tests (or pass E2E_NO_DB=1 locally to skip auth seeding).",
    );
  }

  const baseURL =
    explicitBaseURL ||
    process.env.PLAYWRIGHT_BASE_URL ||
    "http://localhost:3000";

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Database unreachable in E2E global-setup (${message}). Ensure Postgres is running, schema is pushed, and seed.ts has been run.`,
    );
  }

  try {
    for (let i = 0; i < PERSONAS.length; i++) {
      const persona = PERSONAS[i];
      const user = await prisma.user.findUnique({
        where: { email: persona.email },
        select: { id: true, emailVerified: true },
      });
      if (!user) {
        throw new Error(
          `Seeded user ${persona.email} not found. Run 'npm run db:seed' before running Playwright E2E tests.`,
        );
      }

      const token = randomBytes(32).toString("hex");
      await prisma.verification.create({
        data: {
          identifier: `magic-link:${token}`,
          value: JSON.stringify({
            type: "magic-link",
            email: persona.email,
            name: persona.name,
          }),
          expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        },
      });

      const apiContext = await request.newContext({
        baseURL,
        extraHTTPHeaders: {
          "x-forwarded-for": `198.51.100.${10 + i}`,
        },
      });

      try {
        const res = await apiContext.get(
          `/api/auth/magic-link/verify?token=${encodeURIComponent(token)}`,
        );
        if (!res.ok()) {
          const body = await res.text();
          throw new Error(
            `Better Auth magic-link verification failed for ${persona.email} (${res.status()}): ${body}`,
          );
        }
        const state = await apiContext.storageState();
        if (!state.cookies || state.cookies.length === 0) {
          throw new Error(
            `Better Auth did not set session cookie for ${persona.email}`,
          );
        }
        fs.writeFileSync(
          authStatePath(persona.role),
          JSON.stringify(state, null, 2),
        );
      } finally {
        await apiContext.dispose();
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

export default async function globalSetup(config?: FullConfig): Promise<void> {
  const baseURL = config?.projects?.[0]?.use?.baseURL;
  await seedAuthStates(baseURL);
}
