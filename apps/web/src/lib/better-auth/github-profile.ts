import { prisma } from "@panelist/db";

// accountId is the numeric GitHub user id, which the public API resolves without a token.
export async function linkGithubProfile(userId: string, accountId: string) {
  try {
    const profile = await prisma.profile.findUnique({ where: { userId }, select: { links: true } });
    const links = (profile?.links as Record<string, string>) ?? {};
    if (links.github) return;

    const response = await fetch(`https://api.github.com/user/${encodeURIComponent(accountId)}`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) return;
    const { login } = (await response.json()) as { login?: string };
    if (!login) return;

    links.github = `https://github.com/${login}`;
    await prisma.profile.upsert({
      where: { userId },
      create: { userId, links },
      update: { links },
    });
  } catch (error) {
    console.warn("[auth] Could not fill the GitHub profile link", error);
  }
}
