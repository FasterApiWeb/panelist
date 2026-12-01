import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@panelist/db";
import { requireUser } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Manage Event",
};

async function ManageEventContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser();

  const event = await prisma.event.findUnique({
    where: { slug },
    include: {
      tracks: { include: { rubric: { include: { criteria: true } } } },
      deadlines: true,
      timers: true,
      eventRoles: {
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      _count: {
        select: {
          submissions: true,
        },
      },
    },
  });

  if (!event) notFound();

  const isOrganizer = event.eventRoles.some(
    (r) =>
      r.userId === user.id &&
      (r.role === "organizer" || r.role === "co_organizer") &&
      r.status === "accepted"
  );

  if (!isOrganizer) redirect(`/events/${slug}`);

  const participants = event.eventRoles.filter(
    (r) => r.role === "participant"
  );
  const judges = event.eventRoles.filter((r) => r.role === "judge");
  const speakers = event.eventRoles.filter((r) => r.role === "speaker");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{event.name}</h1>
            <Badge variant="secondary" className="capitalize">
              {event.status.replace("_", " ")}
            </Badge>
          </div>
          <p className="text-muted-foreground">Manage your event</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Participants</CardDescription>
            <CardTitle className="text-2xl">{participants.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Judges</CardDescription>
            <CardTitle className="text-2xl">{judges.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Submissions</CardDescription>
            <CardTitle className="text-2xl">
              {event._count.submissions}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tracks</CardDescription>
            <CardTitle className="text-2xl">{event.tracks.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="tracks">Tracks &amp; Rubrics</TabsTrigger>
          <TabsTrigger value="people">People</TabsTrigger>
          <TabsTrigger value="submissions">Submissions</TabsTrigger>
          <TabsTrigger value="judging">Judging</TabsTrigger>
          {event.type === "conference" && (
            <TabsTrigger value="talks">Talks</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="overview" className="space-y-4 pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Event Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Type</span>
                <span className="capitalize">{event.type}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Status</span>
                <span className="capitalize">
                  {event.status.replace("_", " ")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Visibility</span>
                <span className="capitalize">{event.visibility}</span>
              </div>
              {event.startsAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Starts</span>
                  <span>
                    {new Date(event.startsAt).toLocaleString()} ({event.timezone}
                    )
                  </span>
                </div>
              )}
              {event.endsAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Ends</span>
                  <span>
                    {new Date(event.endsAt).toLocaleString()} ({event.timezone})
                  </span>
                </div>
              )}
              {event.location && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Location</span>
                  <span>{event.location}</span>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tracks" className="space-y-4 pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Tracks</CardTitle>
              <CardDescription>
                Add tracks with rubrics for judging
              </CardDescription>
            </CardHeader>
            <CardContent>
              {event.tracks.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No tracks yet. Add a track to set up judging.
                </p>
              ) : (
                <div className="space-y-3">
                  {event.tracks.map((track) => (
                    <div key={track.id} className="rounded-md border p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{track.name}</span>
                        {track.prize && (
                          <span className="text-sm text-muted-foreground">
                            Prize: {track.prize}
                          </span>
                        )}
                      </div>
                      {track.rubric && (
                        <div className="mt-2 space-y-1">
                          {track.rubric.criteria.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between text-sm text-muted-foreground"
                            >
                              <span>
                                {c.name}
                                {c.isPrimary && " (Primary)"}
                              </span>
                              <span>
                                Weight: {c.weight}% · {c.min}–{c.max}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="people" className="space-y-4 pt-4">
          <Card>
            <CardHeader>
              <CardTitle>
                Participants ({participants.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {participants.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No participants registered yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {participants.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>{p.user.name || p.user.email}</span>
                      <Badge variant="outline" className="capitalize">
                        {p.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Judges ({judges.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {judges.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No judges yet. Invite judges or accept applications.
                </p>
              ) : (
                <div className="space-y-2">
                  {judges.map((j) => (
                    <div
                      key={j.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>{j.user.name || j.user.email}</span>
                      <Badge variant="outline" className="capitalize">
                        {j.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {speakers.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Speakers ({speakers.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {speakers.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between text-sm"
                    >
                      <span>{s.user.name || s.user.email}</span>
                      <Badge variant="outline" className="capitalize">
                        {s.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="submissions" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Submissions ({event._count.submissions})</CardTitle>
              <CardDescription>
                Projects submitted to this event
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground py-4 text-center">
                No submissions yet.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="judging" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Judging Progress</CardTitle>
              <CardDescription>
                Judge assignments and progress
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground py-4 text-center">
                Set up tracks and rubrics, then assign judges to begin.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        {event.type === "conference" && (
          <TabsContent value="talks" className="pt-4">
            <Card>
              <CardHeader>
                <CardTitle>Call for Papers</CardTitle>
                <CardDescription>
                  Manage talk submissions and schedule
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No talk submissions yet.
                </p>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

export default function ManageEventPage(props: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="py-8 text-center text-muted-foreground">
          Loading event management...
        </div>
      }
    >
      <ManageEventContent params={props.params} />
    </Suspense>
  );
}
