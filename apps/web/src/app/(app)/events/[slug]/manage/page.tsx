import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@panelist/db";
import { ensureDbUser, requireUser } from "@/lib/auth";
import { listPublicSponsorDirectory } from "@/lib/queries/sponsors";
import { resolveUserEventRoles } from "@/lib/visibility";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EventStatusControls } from "@/components/events/event-status-controls";
import { TrackManager } from "@/components/events/track-manager";
import { PeopleManager } from "@/components/events/people-manager";
import { TimerManager } from "@/components/events/timer-manager";
import { AnnouncementManager } from "@/components/events/announcement-manager";
import { TalkManager } from "@/components/events/talk-manager";
import { SponsorManager } from "@/components/events/sponsor-manager";
import { CertificateManager } from "@/components/events/certificate-manager";
import { CheckinManager } from "@/components/events/checkin-manager";
import { JudgingTab } from "./judging-tab";
import { AppealManager } from "@/components/events/appeal-section";

export const metadata: Metadata = {
  title: "Manage Event",
};

async function ManageEventContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const event = await prisma.event.findFirst({
    where: { slug, deletedAt: null },
    include: {
      tracks: {
        include: {
          rubric: { include: { criteria: true } },
        },
      },
      deadlines: true,
      timers: true,
      announcements: {
        include: { author: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      },
      talks: {
        include: {
          speakers: {
            include: { user: { select: { name: true } } },
          },
        },
        orderBy: { title: "asc" },
      },
      sponsors: {
        include: {
          organization: {
            select: { id: true, name: true, domain: true, verified: true },
          },
          tracks: { select: { id: true, name: true } },
        },
      },
      sponsorshipRequests: {
        orderBy: { createdAt: "desc" },
      },
      certificates: {
        include: { user: { select: { name: true } } },
        orderBy: { issuedAt: "desc" },
      },
      eventRoles: {
        include: {
          user: { select: { id: true, name: true, email: true } },
          tickets: true,
        },
      },
      submissions: {
        include: {
          team: { select: { name: true } },
          submissionTracks: { select: { trackId: true } },
          assignments: {
            select: { id: true, judgeId: true, status: true },
          },
        },
      },
      _count: {
        select: {
          submissions: true,
          results: true,
        },
      },
    },
  });

  if (!event) notFound();

  const resolved = resolveUserEventRoles(
    event.ownerId,
    { id: dbUser.id, isAdmin: dbUser.isAdmin },
    event.eventRoles.filter((r) => r.userId === dbUser.id),
  );

  if (!resolved.isOrganizer && !resolved.isAdmin) redirect(`/events/${slug}`);

  const participants = event.eventRoles.filter((r) => r.role === "participant");
  const judges = event.eventRoles.filter((r) => r.role === "judge");

  const editable = ["draft", "open"].includes(event.status);

  const [appeals, discoverableOrgs] = await Promise.all([
    prisma.appeal.findMany({
      where: { result: { eventId: event.id } },
      include: {
        team: { select: { name: true } },
        result: {
          include: {
            track: { select: { name: true } },
            submission: { select: { title: true } },
          },
        },
      },
      orderBy: { at: "desc" },
    }),
    listPublicSponsorDirectory(),
  ]);

  const confirmedSponsors = event.sponsors
    .filter((s) => s.status === "confirmed")
    .map((s) => ({
      id: s.id,
      name: s.organization.name,
      tier: s.tier,
    }));

  const acceptedRolesByUserId = new Map<
    string,
    { userId: string; name: string | null; roles: string[] }
  >();
  for (const r of event.eventRoles) {
    if (r.status !== "accepted") continue;
    const entry = acceptedRolesByUserId.get(r.userId) ?? {
      userId: r.userId,
      name: r.user.name,
      roles: [],
    };
    if (!entry.roles.includes(r.role)) {
      entry.roles.push(r.role);
    }
    acceptedRolesByUserId.set(r.userId, entry);
  }

  const canonicalTicketsByUserId = new Map<
    string,
    {
      id: string;
      qrCode: string;
      checkedInAt: string | null;
      user: { name: string | null };
      role: string;
      roles: string[];
    }
  >();
  for (const r of event.eventRoles) {
    for (const t of r.tickets) {
      const existing = canonicalTicketsByUserId.get(r.userId);
      const userRoles = acceptedRolesByUserId.get(r.userId)?.roles ?? [r.role];
      const next = {
        id: t.id,
        qrCode: t.qrCode,
        checkedInAt: t.checkedInAt?.toISOString() ?? null,
        user: { name: r.user.name },
        role: userRoles[0] ?? r.role,
        roles: userRoles,
      };
      if (!existing || (!existing.checkedInAt && next.checkedInAt)) {
        canonicalTicketsByUserId.set(r.userId, next);
      }
    }
  }
  const canonicalTickets = Array.from(canonicalTicketsByUserId.values());
  const acceptedRecipients = Array.from(acceptedRolesByUserId.values());

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{event.name}</h1>
          </div>
          <p className="text-muted-foreground">Manage your event</p>
        </div>
        <EventStatusControls eventId={event.id} currentStatus={event.status} />
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Participants</CardDescription>
            <CardTitle className="text-2xl">
              {participants.filter((p) => p.status === "accepted").length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Judges</CardDescription>
            <CardTitle className="text-2xl">
              {judges.filter((j) => j.status === "accepted").length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Submissions</CardDescription>
            <CardTitle className="text-2xl">{event._count.submissions}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tracks</CardDescription>
            <CardTitle className="text-2xl">{event.tracks.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="min-w-0 w-full">
        <div className="w-full max-w-full overflow-x-auto pb-1 [-webkit-overflow-scrolling:touch]">
          <TabsList className="w-max min-w-full justify-start sm:min-w-0 sm:w-fit">
            <TabsTrigger value="overview" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Overview</TabsTrigger>
            <TabsTrigger value="tracks" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Tracks &amp; Rubrics</TabsTrigger>
            <TabsTrigger value="people" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">People</TabsTrigger>
            <TabsTrigger value="submissions" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Submissions</TabsTrigger>
            <TabsTrigger value="announcements" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Announcements</TabsTrigger>
            <TabsTrigger value="timers" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Timers</TabsTrigger>
            <TabsTrigger value="sponsors" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Sponsors</TabsTrigger>
            <TabsTrigger value="checkin" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Check-in</TabsTrigger>
            <TabsTrigger value="certificates" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Certificates</TabsTrigger>
            <TabsTrigger value="judging" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Judging</TabsTrigger>
            <TabsTrigger value="appeals" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Appeals</TabsTrigger>
            {event.type === "conference" && (
              <TabsTrigger value="talks" className="flex-none px-2.5 text-xs sm:px-3 sm:text-sm">Talks</TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent value="overview" className="space-y-4 pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Event Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted-foreground">Type</span>
                <span className="capitalize">{event.type}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted-foreground">Status</span>
                <span className="capitalize">{event.status.replace("_", " ")}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted-foreground">Visibility</span>
                <span className="capitalize">{event.visibility}</span>
              </div>
              {event.startsAt && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-muted-foreground">Starts</span>
                  <span className="text-right">
                    {new Date(event.startsAt).toLocaleString()} ({event.timezone})
                  </span>
                </div>
              )}
              {event.endsAt && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-muted-foreground">Ends</span>
                  <span className="text-right">
                    {new Date(event.endsAt).toLocaleString()} ({event.timezone})
                  </span>
                </div>
              )}
              {event.location && (
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="text-muted-foreground">Location</span>
                  <span className="text-right">{event.location}</span>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tracks" className="pt-4">
          <TrackManager
            eventId={event.id}
            tracks={event.tracks.map((t) => ({
              ...t,
              sponsorId: t.sponsorId,
              rubric: t.rubric
                ? { ...t.rubric, lockedAt: t.rubric.lockedAt }
                : null,
            }))}
            editable={editable}
            confirmedSponsors={confirmedSponsors}
          />
        </TabsContent>

        <TabsContent value="people" className="pt-4">
          <PeopleManager
            eventId={event.id}
            roles={event.eventRoles.map((r) => ({
              id: r.id,
              role: r.role,
              status: r.status,
              user: r.user,
            }))}
          />
        </TabsContent>

        <TabsContent value="submissions" className="pt-4">
          <Card>
            <CardHeader>
              <CardTitle>Submissions ({event._count.submissions})</CardTitle>
              <CardDescription>Projects submitted to this event</CardDescription>
            </CardHeader>
            <CardContent>
              {event.submissions.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No submissions yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {event.submissions.map((sub) => (
                    <div key={sub.id} className="rounded-md border p-4 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{sub.title}</span>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="capitalize text-xs">
                            {sub.stage}
                          </Badge>
                          {sub.isLate && (
                            <Badge variant="destructive" className="text-xs">Late</Badge>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Team: {sub.team.name}
                        {sub.assignments.length > 0 && (
                          <> · {sub.assignments.filter((a) => a.status === "done").length}/{sub.assignments.length} scored</>
                        )}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="announcements" className="pt-4">
          <AnnouncementManager
            eventId={event.id}
            announcements={event.announcements.map((a) => ({
              id: a.id,
              body: a.body,
              urgent: a.urgent,
              pinned: a.pinned,
              createdAt: a.createdAt.toISOString(),
              author: { name: a.author.name },
            }))}
          />
        </TabsContent>

        <TabsContent value="timers" className="pt-4">
          <TimerManager
            eventId={event.id}
            timers={event.timers.map((t) => ({
              id: t.id,
              name: t.name,
              endsAt: t.endsAt.toISOString(),
              pausedAt: t.pausedAt?.toISOString() ?? null,
              graceMinutes: t.graceMinutes,
            }))}
          />
        </TabsContent>

        <TabsContent value="checkin" className="pt-4">
          <CheckinManager
            eventId={event.id}
            tickets={canonicalTickets}
            totalAccepted={acceptedRolesByUserId.size}
          />
        </TabsContent>

        <TabsContent value="sponsors" className="pt-4">
          <SponsorManager
            eventId={event.id}
            eventStatus={event.status}
            eventVisibility={event.visibility}
            seekingSponsors={event.seekingSponsors}
            sponsors={event.sponsors.map((s) => ({
              id: s.id,
              organizationId: s.organizationId,
              tier: s.tier,
              status: s.status,
              confirmedAt: s.confirmedAt?.toISOString() ?? null,
              organization: { name: s.organization.name },
              tracks: s.tracks,
            }))}
            requests={event.sponsorshipRequests.map((r) => ({
              id: r.id,
              orgName: r.orgName,
              contact: r.contact,
              tier: r.tier,
              message: r.message,
              status: r.status,
              direction: r.direction,
              organizationId: r.organizationId,
            }))}
            discoverableOrgs={discoverableOrgs}
            defaultContact={dbUser.email}
          />
        </TabsContent>

        <TabsContent value="certificates" className="pt-4">
          <CertificateManager
            eventId={event.id}
            certificates={event.certificates.map((c) => ({
              id: c.id,
              kind: c.kind,
              place: c.place,
              issuedAt: c.issuedAt.toISOString(),
              revokedAt: c.revokedAt?.toISOString() ?? null,
              user: { name: c.user.name },
            }))}
            recipients={acceptedRecipients}
            tracks={event.tracks.map((t) => ({ id: t.id, name: t.name }))}
          />
        </TabsContent>

        <TabsContent value="judging" className="pt-4">
          <JudgingTab
            eventId={event.id}
            eventStatus={event.status}
            submissions={event.submissions}
            judges={judges.filter((j) => j.status === "accepted")}
            resultCount={event._count.results}
          />
        </TabsContent>

        <TabsContent value="appeals" className="pt-4">
          <AppealManager
            appeals={appeals.map((a) => ({
              id: a.id,
              reason: a.reason,
              decision: a.decision,
              at: a.at.toISOString(),
              team: a.team,
              result: {
                id: a.result.id,
                rank: a.result.rank,
                track: a.result.track,
                submission: a.result.submission,
              },
            }))}
          />
        </TabsContent>

        {event.type === "conference" && (
          <TabsContent value="talks" className="pt-4">
            <TalkManager
              eventId={event.id}
              talks={event.talks.map((t) => ({
                id: t.id,
                title: t.title,
                abstract: t.abstract,
                format: t.format,
                status: t.status,
                room: t.room,
                startsAt: t.startsAt?.toISOString() ?? null,
                speakers: t.speakers.map((s) => ({ name: s.user.name })),
              }))}
            />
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
