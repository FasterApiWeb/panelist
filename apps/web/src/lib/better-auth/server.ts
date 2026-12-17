import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { prisma } from "@panelist/db";
import { sendMagicLinkEmail } from "./email";
import { linkGithubProfile } from "./github-profile";

function appUrl() {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  const host =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_BRANCH_URL;
  return host ? `https://${host}` : "http://localhost:3000";
}

function trustedOrigins() {
  const vercelHosts = [process.env.VERCEL_BRANCH_URL, process.env.VERCEL_URL]
    .filter(Boolean)
    .map((host) => `https://${host}`);
  return [appUrl(), ...vercelHosts];
}

function socialProviders() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET } = process.env;
  return {
    ...(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? { google: { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET } }
      : {}),
    ...(GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET
      ? { github: { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET } }
      : {}),
  };
}

function createAuth() {
  const isDeployedVercel =
    process.env.VERCEL_ENV === "production" || process.env.VERCEL_ENV === "preview";
  const secret = process.env.BETTER_AUTH_SECRET;
  if (isDeployedVercel && (!secret || secret.length < 32)) {
    throw new Error(
      "BETTER_AUTH_SECRET must be set and at least 32 characters in production or preview deployments.",
    );
  }

  return betterAuth({
    baseURL: appUrl(),
    secret,
    trustedOrigins: trustedOrigins(),
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    advanced: { database: { generateId: "uuid" } },
    user: { fields: { image: "avatarUrl" } },
    account: {
      encryptOAuthTokens: true,
      // Magic link always works for the account's email, so dropping every social login is safe.
      accountLinking: { enabled: true, trustedProviders: ["google", "github"], allowUnlinkingAll: true },
    },
    socialProviders: socialProviders(),
    databaseHooks: {
      account: {
        create: {
          after: async (account) => {
            if (account.providerId === "github") {
              await linkGithubProfile(account.userId, account.accountId);
            }
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 60 * 15,
        sendMagicLink: ({ email, url }) => sendMagicLinkEmail(email, url),
      }),
      nextCookies(),
    ],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

// Created on first use so `next build` works without auth env vars.
export function getAuth() {
  instance ??= createAuth();
  return instance;
}
