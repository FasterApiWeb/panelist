import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { prisma } from "@panelist/db";
import type { User as SupabaseUser } from "@supabase/supabase-js";

export async function getUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}

export async function ensureDbUser(supabaseUser: SupabaseUser) {
  const existing = await prisma.user.findUnique({
    where: { id: supabaseUser.id },
  });

  const dbUser = existing ?? await prisma.user.create({
    data: {
      id: supabaseUser.id,
      email: supabaseUser.email!,
      name: supabaseUser.user_metadata?.name ?? supabaseUser.user_metadata?.full_name ?? null,
      avatarUrl: supabaseUser.user_metadata?.avatar_url ?? null,
    },
  });

  if (supabaseUser.identities?.length) {
    await syncIdentities(supabaseUser.id, supabaseUser.identities);
  }

  return dbUser;
}

async function syncIdentities(
  userId: string,
  identities: NonNullable<SupabaseUser["identities"]>,
) {
  const providerUids = identities.map((i) => i.id);

  await prisma.authIdentity.deleteMany({
    where: { userId, providerUid: { notIn: providerUids } },
  });

  for (const identity of identities) {
    await prisma.authIdentity.upsert({
      where: {
        provider_providerUid: {
          provider: identity.provider,
          providerUid: identity.id,
        },
      },
      create: {
        userId,
        provider: identity.provider,
        providerUid: identity.id,
        email: identity.identity_data?.email ?? null,
        verified: true,
      },
      update: {
        email: identity.identity_data?.email ?? null,
      },
    });
  }
}
