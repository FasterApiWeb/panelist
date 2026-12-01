"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser, ensureDbUser } from "@/lib/auth";

export async function disconnectAccount(provider: string) {
  const authUser = await requireUser();
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.identities) {
    return { error: "Could not load identities" };
  }

  if (user.identities.length <= 1) {
    return { error: "You must have at least one connected account" };
  }

  const identity = user.identities.find((i) => i.provider === provider);
  if (!identity) {
    return { error: "Identity not found" };
  }

  const { error } = await supabase.auth.unlinkIdentity(identity);
  if (error) {
    return { error: error.message };
  }

  const { data: { user: updatedUser } } = await supabase.auth.getUser();
  if (updatedUser) {
    await ensureDbUser(updatedUser);
  }

  revalidatePath("/settings");
  return { success: true };
}
