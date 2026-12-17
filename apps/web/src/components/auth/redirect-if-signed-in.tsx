import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import { sanitizeNextClientUrl } from "@/components/url-safety";

export async function RedirectIfSignedIn({
  nextUrl,
}: {
  nextUrl?: string;
} = {}) {
  if (await getUser()) {
    redirect(sanitizeNextClientUrl(nextUrl));
  }
  return null;
}
