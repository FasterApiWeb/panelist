import { NextResponse } from "next/server";
import { getUser, ensureDbUser, syncIdentities } from "@/lib/auth";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const nextParam = searchParams.get("next");
  const next = nextParam?.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";

  const user = await getUser();
  if (!user) {
    return NextResponse.redirect(`${origin}/login?error=auth`);
  }

  const dbUser = await ensureDbUser(user);
  await syncIdentities(dbUser.id);
  return NextResponse.redirect(`${origin}${next}`);
}
