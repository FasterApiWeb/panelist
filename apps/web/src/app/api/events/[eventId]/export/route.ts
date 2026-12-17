import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@panelist/db";
import { getUser, ensureDbUser } from "@/lib/auth";
import { isValidUuid, neutralizeCsvCell } from "@/lib/auth-rbac";
import { requireOrganizer } from "@/lib/actions/shared";
import {
  buildRateLimitHeaders,
  checkRateLimit,
  rateLimitResponse,
  type RateLimitHeaders,
} from "@/lib/rate-limit";
import { exportTypeSchema } from "@/lib/validation";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await params;

  const authUser = await getUser();
  if (!authUser) {
    return NextResponse.json(
      { error: "Unauthorized", code: "UNAUTHORIZED" },
      { status: 401 },
    );
  }

  if (!isValidUuid(eventId)) {
    return NextResponse.json(
      { error: "Invalid event ID", code: "VALIDATION_ERROR" },
      { status: 400 },
    );
  }

  const dbUser = await ensureDbUser(authUser);

  const rl = await checkRateLimit("export_csv", `${dbUser.id}:${eventId}`);
  if (!rl.allowed) {
    return rateLimitResponse(rl);
  }
  const rlHeaders = buildRateLimitHeaders(rl);

  const event = await prisma.event.findUnique({
    where: { id: eventId, deletedAt: null },
    select: { id: true, name: true, slug: true, ownerId: true },
  });

  if (!event) {
    return NextResponse.json(
      { error: "Event not found", code: "NOT_FOUND" },
      { status: 404, headers: { ...rlHeaders } },
    );
  }

  const isOrganizer = await requireOrganizer(event.id, dbUser.id);
  if (!isOrganizer && event.ownerId !== dbUser.id && !dbUser.isAdmin) {
    return NextResponse.json(
      { error: "Not authorized", code: "FORBIDDEN" },
      { status: 403, headers: { ...rlHeaders } },
    );
  }

  const rawType = request.nextUrl.searchParams.get("type") ?? "participants";
  const parsedType = exportTypeSchema.safeParse(rawType);
  if (!parsedType.success) {
    return NextResponse.json(
      {
        error: "Invalid type. Use: participants, scores, or results",
        code: "VALIDATION_ERROR",
      },
      { status: 400, headers: { ...rlHeaders } },
    );
  }

  const type = parsedType.data;
  const safeSlug = event.slug.replace(/[^a-z0-9-]/gi, "-") || "event";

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
          neutralizeCsvCell(r.user.name ?? ""),
          neutralizeCsvCell(r.user.email),
          neutralizeCsvCell(r.user.handle ?? ""),
          neutralizeCsvCell(r.role),
          neutralizeCsvCell(r.status),
          neutralizeCsvCell(r.appliedAt.toISOString()),
        ].join(","),
      ),
    ];

    return csvResponse(rows.join("\n"), `${safeSlug}-participants.csv`, rlHeaders);
  }

  if (type === "scores") {
    const assignments = await prisma.assignment.findMany({
      where: { track: { eventId: event.id } },
      include: {
        judge: { select: { name: true } },
        submission: { include: { team: { select: { name: true } } } },
        feedback: { select: { teamVisibleText: true } },
        scores: {
          include: { criterion: { select: { name: true } } },
        },
      },
    });

    const scoreRows: string[][] = [];
    for (const a of assignments) {
      const feedbackText = a.feedback?.teamVisibleText ?? "";
      for (const s of a.scores) {
        scoreRows.push([
          neutralizeCsvCell(a.submission?.team?.name ?? "Unknown"),
          neutralizeCsvCell(a.judge.name ?? ""),
          neutralizeCsvCell(s.criterion.name),
          neutralizeCsvCell(s.value),
          neutralizeCsvCell(feedbackText),
          neutralizeCsvCell(s.updatedAt.toISOString()),
        ]);
      }
    }

    const rows = [
      ["Team", "Judge", "Criterion", "Score", "Feedback", "Updated At"].join(","),
      ...scoreRows.map((r) => r.join(",")),
    ];

    return csvResponse(rows.join("\n"), `${safeSlug}-scores.csv`, rlHeaders);
  }

  const results = await prisma.result.findMany({
    where: { eventId: event.id },
    include: {
      submission: { include: { team: { select: { name: true } } } },
      track: { select: { name: true } },
    },
    orderBy: { rank: "asc" },
  });

  const rows = [
    ["Rank", "Team", "Track", "Raw Score", "Normalized Score", "Override Reason"].join(
      ",",
    ),
    ...results.map((r) =>
      [
        neutralizeCsvCell(r.rank),
        neutralizeCsvCell(r.submission?.team?.name ?? "Unknown"),
        neutralizeCsvCell(r.track?.name ?? "Overall"),
        neutralizeCsvCell(r.raw),
        neutralizeCsvCell(r.normalized),
        neutralizeCsvCell(r.overrideReason ?? ""),
      ].join(","),
    ),
  ];

  return csvResponse(rows.join("\n"), `${safeSlug}-results.csv`, rlHeaders);
}

function csvResponse(
  content: string,
  filename: string,
  rateLimitHeaders: RateLimitHeaders,
) {
  return new NextResponse(content, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      ...rateLimitHeaders,
    },
  });
}
