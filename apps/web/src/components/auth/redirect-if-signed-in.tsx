import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";

export async function RedirectIfSignedIn() {
  if (await getUser()) redirect("/dashboard");
  return null;
}
