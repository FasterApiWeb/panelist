import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@panelist/db";
import { getUser } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DeleteEventButton } from "@/components/events/delete-event-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Event",
};

async function EventDetail({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await prisma.event.findFirst({
    where: { slug, deletedAt: null },
    include: {
      owner: { select: { name: true, handle: true } },
      tracks: true,
      _count: {
        select: {
          eventRoles: { where: { role: "participant", status: "accepted" } },
        },
      },
    },
  });

  if (!event) notFound();

  const user = await getUser();
  const isOwner = user?.id === event.ownerId;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">{event.name}</h1>
            <Badge variant="outline" className="capitalize">
              {event.type}
            </Badge>
            <Badge variant="secondary" className="capitalize">
              {event.status.replace("_", " ")}
            </Badge>
          </div>
          <p className="text-muted-foreground">
            by {event.owner.name || event.owner.handle || "Organizer"}
            {event.location && ` · ${event.location}`}
            {event.isOnline && " · Online"}
          </p>
        </div>
        {isOwner && (
          <div className="flex items-center gap-2">
            {event.status === "draft" && (
              <DeleteEventButton eventId={event.id} isOwner />
            )}
            <Button render={<Link href={`/events/${slug}/manage`} />}>
              Manage
            </Button>
          </div>
        )}
      </div>

      {event.description && (
        <Card>
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap">{event.description}</p>
          </CardContent>
        </Card>
      )}

      {(event.startsAt || event.endsAt || event.zoomLink || event.parkingInfo) && (
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {event.startsAt && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Starts</span>
                <span>{new Date(event.startsAt).toLocaleString()} ({event.timezone})</span>
              </div>
            )}
            {event.endsAt && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Ends</span>
                <span>{new Date(event.endsAt).toLocaleString()} ({event.timezone})</span>
              </div>
            )}
            {event.zoomLink && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Meeting Link</span>
                <a href={event.zoomLink} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
                  Join Meeting
                </a>
              </div>
            )}
            {event.parkingInfo && (
              <div>
                <span className="text-muted-foreground">Parking</span>
                <p className="mt-1 whitespace-pre-wrap">{event.parkingInfo}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Participants</CardDescription>
            <CardTitle className="text-2xl">
              {event._count.eventRoles}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tracks</CardDescription>
            <CardTitle className="text-2xl">{event.tracks.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Status</CardDescription>
            <CardTitle className="text-2xl capitalize">
              {event.status.replace("_", " ")}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {event.tracks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Tracks</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {event.tracks.map((track) => (
                <div
                  key={track.id}
                  className="flex items-center justify-between rounded-md border p-3"
                >
                  <span className="font-medium">{track.name}</span>
                  {track.prize && (
                    <span className="text-sm text-muted-foreground">
                      {track.prize}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {user && !isOwner && (
        <Card>
          <CardContent className="py-6 text-center">
            <Button size="lg">Register as Participant</Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function EventPage(props: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto py-8 text-center text-muted-foreground">
          Loading event...
        </div>
      }
    >
      <EventDetail params={props.params} />
    </Suspense>
  );
}
