import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@panelist/db";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Events",
};

async function EventsList() {
  const events = await prisma.event.findMany({
    where: { visibility: "public" },
    select: {
      id: true,
      name: true,
      slug: true,
      type: true,
      status: true,
      startsAt: true,
      location: true,
      isOnline: true,
      topics: true,
      description: true,
      owner: { select: { name: true } },
      _count: {
        select: {
          eventRoles: { where: { role: "participant", status: "accepted" } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  if (events.length === 0) {
    return (
      <div className="rounded-lg border p-12 text-center">
        <p className="text-muted-foreground">
          No public events yet. Be the first to{" "}
          <Link href="/events/new" className="underline">
            create one
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => (
        <Link key={event.id} href={`/events/${event.slug}`}>
          <Card className="h-full hover:border-foreground/20 transition-colors">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="capitalize text-xs">
                  {event.type}
                </Badge>
                <Badge variant="secondary" className="capitalize text-xs">
                  {event.status.replace("_", " ")}
                </Badge>
              </div>
              <CardTitle className="line-clamp-1">{event.name}</CardTitle>
              <CardDescription className="line-clamp-2">
                {event.description || "No description"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>
                  {event.isOnline ? "Online" : event.location || "TBD"}
                </span>
                <span>
                  {event._count.eventRoles} participant
                  {event._count.eventRoles !== 1 ? "s" : ""}
                </span>
              </div>
              {event.startsAt && (
                <p className="text-xs text-muted-foreground mt-1">
                  {new Date(event.startsAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              )}
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

export default function EventsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Events</h1>
        <p className="text-muted-foreground">
          Browse hackathons, conferences, and competitions
        </p>
      </div>
      <Suspense
        fallback={
          <div className="py-8 text-center text-muted-foreground">
            Loading events...
          </div>
        }
      >
        <EventsList />
      </Suspense>
    </div>
  );
}
