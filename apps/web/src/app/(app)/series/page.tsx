import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { SeriesManager } from "@/components/events/series-manager";

export const metadata: Metadata = {
  title: "Event Series",
  description: "Create and manage recurring event series that group related hackathons and competitions.",
};

async function SeriesContent() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const series = await prisma.eventSeries.findMany({
    where: { ownerId: dbUser.id },
    include: {
      events: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          startsAt: true,
        },
        orderBy: { startsAt: "desc" },
      },
    },
    orderBy: { name: "asc" },
  });

  const unlinkedEvents = await prisma.event.findMany({
    where: { ownerId: dbUser.id, seriesId: null },
    select: { id: true, name: true, slug: true },
    orderBy: { name: "asc" },
  });

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Event Series</h1>
        <p className="text-muted-foreground">
          Group related events together
        </p>
      </div>
      <SeriesManager
        series={series.map((s) => ({
          id: s.id,
          name: s.name,
          events: s.events.map((e) => ({
            id: e.id,
            name: e.name,
            slug: e.slug,
            status: e.status,
            startsAt: e.startsAt?.toISOString() ?? null,
          })),
        }))}
        unlinkedEvents={unlinkedEvents}
      />
    </div>
  );
}

export default function SeriesPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto py-8 text-center text-muted-foreground">
          Loading series...
        </div>
      }
    >
      <SeriesContent />
    </Suspense>
  );
}
