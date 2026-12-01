import { NextResponse } from "next/server";
import { prisma } from "@panelist/db";
import { getUser } from "@/lib/auth";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const handle = searchParams.get("handle");

  if (!handle || handle.length < 3) {
    return NextResponse.json({ available: false, reason: "too_short" });
  }

  if (!/^[a-zA-Z0-9_-]+$/.test(handle)) {
    return NextResponse.json({ available: false, reason: "invalid_chars" });
  }

  const user = await getUser();
  const existing = await prisma.user.findUnique({
    where: { handle },
    select: { id: true },
  });

  const available = !existing || (user && existing.id === user.id);
  return NextResponse.json({ available });
}
