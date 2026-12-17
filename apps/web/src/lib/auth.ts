import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@panelist/db";
import { getNeonAuth } from "@/lib/neon-auth/server";

export type AuthUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  image?: string;
};

export async function getUser(): Promise<AuthUser | null> {
  await connection();
  const { data } = await getNeonAuth().getSession();
  const user = data?.user;
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerified,
    name: user.name || undefined,
    image: user.image ?? undefined,
  };
}

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export async function ensureDbUser(authUser: AuthUser) {
  const existing = await prisma.user.findUnique({ where: { id: authUser.id } });
  if (existing) return existing;

  // Users created before the move to Neon Auth have a different auth id.
  // Re-key their row (cascades to every FK) once the provider has verified the email.
  if (authUser.emailVerified) {
    const legacy = await prisma.user.findUnique({ where: { email: authUser.email } });
    if (legacy) {
      return prisma.user.update({
        where: { id: legacy.id },
        data: { id: authUser.id },
      });
    }
  }

  return prisma.user.create({
    data: {
      id: authUser.id,
      email: authUser.email,
      name: authUser.name,
      avatarUrl: authUser.image,
    },
  });
}

export async function syncIdentities(userId: string) {
  const { data: accounts } = await getNeonAuth().listAccounts();
  if (!accounts) return;

  const providerUids = accounts.map((a) => a.accountId);

  await prisma.authIdentity.deleteMany({
    where: { userId, providerUid: { notIn: providerUids } },
  });

  for (const account of accounts) {
    await prisma.authIdentity.upsert({
      where: {
        provider_providerUid: {
          provider: account.providerId,
          providerUid: account.accountId,
        },
      },
      create: {
        userId,
        provider: account.providerId,
        providerUid: account.accountId,
        verified: true,
      },
      update: {},
    });
  }

  const github = accounts.find((a) => a.providerId === "github");
  if (github) await syncGithubLink(userId, github.accountId);
}

async function syncGithubLink(userId: string, accountId: string) {
  const profile = await prisma.profile.findUnique({
    where: { userId },
    select: { links: true },
  });
  const links = (profile?.links as Record<string, string>) ?? {};
  if (links.github) return;

  const { data } = await getNeonAuth().accountInfo({ query: { accountId } });
  const username = (data?.data as { login?: string } | undefined)?.login;
  if (!username) return;

  links.github = `https://github.com/${username}`;
  await prisma.profile.upsert({
    where: { userId },
    create: { userId, links },
    update: { links },
  });
}
