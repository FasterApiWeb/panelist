import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@panelist/db";
import { getAuth } from "@/lib/better-auth/server";

export type AuthUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  image?: string;
};

export async function getUser(): Promise<AuthUser | null> {
  const requestHeaders = await headers();
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  const user = session?.user;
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

// Better Auth writes straight to the users table, so the row always exists for a signed-in user.
export async function ensureDbUser(authUser: AuthUser) {
  return prisma.user.findUniqueOrThrow({ where: { id: authUser.id } });
}
