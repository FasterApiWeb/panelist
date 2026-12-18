import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { Badge } from "@/components/ui/badge";
import { RoleGate } from "@/components/layout/role-gate";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Your Panelist dashboard — upcoming events, recent activity, and quick actions.",
};

async function DashboardContent() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);
  const displayName = dbUser.displayName || dbUser.name || user.name || user.email;

  const [organized, judged, participated, myEvents, myCertificates] = await Promise.all([
    prisma.eventRole.count({
      where: { userId: dbUser.id, role: "organizer", status: "accepted" },
    }),
    prisma.eventRole.count({
      where: { userId: dbUser.id, role: "judge", status: "accepted" },
    }),
    prisma.eventRole.count({
      where: { userId: dbUser.id, role: "participant", status: "accepted" },
    }),
    prisma.event.findMany({
      where: {
        deletedAt: null,
        eventRoles: { some: { userId: dbUser.id, status: "accepted" } },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        type: true,
        status: true,
        startsAt: true,
        location: true,
        isOnline: true,
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.certificate.findMany({
      where: {
        userId: dbUser.id,
        revokedAt: null,
        event: { deletedAt: null },
      },
      include: {
        event: { select: { name: true, slug: true } },
      },
      orderBy: { issuedAt: "desc" },
      take: 20,
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back, {displayName}
          </p>
        </div>
        <RoleGate allow={["organizer"]} adminOverride>
          <Link
            href="/events/new"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Create Event
          </Link>
        </RoleGate>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Events Organized</CardDescription>
            <CardTitle className="text-3xl">{organized}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {organized === 0 ? "Create your first event to get started" : `${organized} event${organized !== 1 ? "s" : ""} you organize`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Events Judged</CardDescription>
            <CardTitle className="text-3xl">{judged}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {judged === 0 ? "Accept a judging invite to begin" : `${judged} event${judged !== 1 ? "s" : ""} as judge`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Events Participated</CardDescription>
            <CardTitle className="text-3xl">{participated}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {participated === 0 ? "Register for events to build your profile" : `${participated} event${participated !== 1 ? "s" : ""} as participant`}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Your Events</CardTitle>
            <CardDescription>Events you&apos;re involved in</CardDescription>
          </CardHeader>
          <CardContent>
            {myEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No events yet. Create one or browse events to get started.
              </p>
            ) : (
              <div className="space-y-3">
                {myEvents.map((event) => (
                  <Link
                    key={event.id}
                    href={`/events/${event.slug}`}
                    className="flex items-center justify-between rounded-md border p-3 hover:bg-muted/50 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">{event.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {event.isOnline ? "Online" : event.location || "TBD"}
                        {event.startsAt && ` · ${new Date(event.startsAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="capitalize text-xs">
                        {event.type}
                      </Badge>
                      <Badge variant="secondary" className="capitalize text-xs">
                        {event.status.replace("_", " ")}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your Certificates</CardTitle>
            <CardDescription>Verified certificates issued across events</CardDescription>
          </CardHeader>
          <CardContent>
            {myCertificates.length === 0 ? (
              <p className="text-sm text-muted-foreground py-8 text-center">
                No certificates issued yet.
              </p>
            ) : (
              <div className="space-y-3">
                {myCertificates.map((cert) => (
                  <Link
                    key={cert.id}
                    href={`/events/${cert.event.slug}`}
                    className="flex items-center justify-between rounded-md border p-3 hover:bg-muted/50 transition-colors"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">{cert.event.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Issued {new Date(cert.issuedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="capitalize text-xs">
                        {cert.kind}
                      </Badge>
                      {cert.place && (
                        <Badge variant="default" className="text-xs">
                          #{cert.place}
                        </Badge>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="py-8 text-center text-muted-foreground">
          Loading dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
