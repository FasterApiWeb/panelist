"use server";

import { revalidatePath } from "next/cache";
import { requireUser, ensureDbUser, syncIdentities } from "@/lib/auth";

export async function refreshConnectedAccounts() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);
  await syncIdentities(dbUser.id);
  revalidatePath("/settings");
  return { success: true };
}
