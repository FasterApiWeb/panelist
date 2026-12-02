import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@panelist/db";
import { requireUser, ensureDbUser } from "@/lib/auth";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  const { eventId } = await params;
  const authUser = await requireUser();
  const dbUser = await ensureDbUser(authUser);

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { id: true, name: true, slug: true, ownerId: true },
  });

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const isOrganizer = await prisma.eventRole.findFirst({
    where: {
      eventId: event.id,
      userId: dbUser.id,
      role: "organizer",
      status: "accepted",
    },
  });

  if (!isOrganizer && event.ownerId !== dbUser.id && !dbUser.isAdmin) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const type = request.nextUrl.searchParams.get("type") ?? "participants";

  if (type === "participants") {
    const roles = await prisma.eventRole.findMany({
      where: { eventId: event.id },
      include: { user: { select: { name: true, email: true, handle: true } } },
      orderBy: { appliedAt: "asc" },
    });

    const rows = [
      ["Name", "Email", "Handle", "Role", "Status", "Applied At"].join(","),
      ...roles.map((r) =>
        [
          csvEscape(r.user.name ?? ""),
          csvEscape(r.user.email),
          csvEscape(r.user.handle ?? ""),
          r.role,
          r.status,
          r.appliedAt.toISOString(),
        ].join(",")
      ),
    ];

    return csvResponse(rows.join("\n"), `${event.slug}-participants.csv`);
  }

  if (type === "scores") {
    const assignments = await prisma.assignment.findMany({
      where: { track: { eventId: event.id } },
      include: {
        judge: { select: { name: true, email: true } },
        submission: { include: { team: { select: { name: true } } } },
        scores: {
          include: { criterion: { select: { name: true } } },
        },
      },
    });

    const scoreRows: string[][] = [];
    for (const a of assignments) {
      for (const s of a.scores) {
        scoreRows.push([
          csvEscape(a.submission?.team?.name ?? "Unknown"),
          csvEscape(a.judge.name ?? ""),
          csvEscape(s.criterion.name),
          String(s.value),
          csvEscape(""),
          s.updatedAt.toISOString(),
        ]);
      }
    }

    const rows = [
      ["Team", "Judge", "Criterion", "Score", "Feedback", "Updated At"].join(","),
      ...scoreRows.map((r) => r.join(",")),
    ];

    return csvResponse(rows.join("\n"), `${event.slug}-scores.csv`);
  }

  if (type === "results") {
    const results = await prisma.result.findMany({
      where: { eventId: event.id },
      include: {
        submission: { include: { team: { select: { name: true } } } },
        track: { select: { name: true } },
      },
      orderBy: { rank: "asc" },
    });

    const rows = [
      ["Rank", "Team", "Track", "Raw Score", "Normalized Score", "Override Reason"].join(","),
      ...results.map((r) =>
        [
          r.rank,
          csvEscape(r.submission?.team?.name ?? "Unknown"),
          csvEscape(r.track?.name ?? "Overall"),
          r.raw,
          r.normalized,
          csvEscape(r.overrideReason ?? ""),
        ].join(",")
      ),
    ];

    return csvResponse(rows.join("\n"), `${event.slug}-results.csv`);
  }

  return NextResponse.json(
    { error: "Invalid type. Use: participants, scores, or results" },
    { status: 400 }
  );
}

function csvEscape(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function csvResponse(content: string, filename: string) {
  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
