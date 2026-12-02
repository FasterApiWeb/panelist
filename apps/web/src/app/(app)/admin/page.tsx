import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { Badge } from "@/components/ui/badge";
import { RestoreEventButton } from "@/components/events/restore-event-button";
import { ReportManager } from "@/components/admin/report-manager";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Admin",
};

async function AdminContent() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  if (!dbUser.isAdmin) redirect("/dashboard");

  const eventsQuery = prisma.event.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        type: true,
        status: true,
        visibility: true,
        startsAt: true,
        deletedAt: true,
        createdAt: true,
        owner: { select: { name: true, email: true } },
        _count: {
          select: {
            eventRoles: true,
            submissions: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    } as const);

  const usersQuery = prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        handle: true,
        isAdmin: true,
        createdAt: true,
        _count: {
          select: {
            eventRoles: true,
            ownedEvents: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    } as const);

  const reportsQuery = prisma.report.findMany({
      include: {
        reporter: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    } as const);

  const [userCount, eventCount, events, users, reports] = await Promise.all([
    prisma.user.count(),
    prisma.event.count(),
    eventsQuery,
    usersQuery,
    reportsQuery,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Admin</h1>
        <p className="text-muted-foreground">
          Platform overview and management
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Users</CardDescription>
            <CardTitle className="text-3xl">{userCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Events</CardDescription>
            <CardTitle className="text-3xl">{eventCount}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Events</CardTitle>
          <CardDescription>Every event on the platform</CardDescription>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No events yet.
            </p>
          ) : (
            <div className="space-y-2">
              {events.map((event) => (
                <Link
                  key={event.id}
                  href={`/events/${event.slug}/manage`}
                  className="flex items-center justify-between rounded-md border p-3 hover:bg-muted/50 transition-colors"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{event.name}</p>
                    <p className="text-xs text-muted-foreground">
                      by {event.owner.name || event.owner.email} · {new Date(event.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-4">
                    <span className="text-xs text-muted-foreground">
                      {event._count.eventRoles} roles · {event._count.submissions} subs
                    </span>
                    <Badge variant="outline" className="capitalize text-xs">
                      {event.type}
                    </Badge>
                    <Badge variant="secondary" className="capitalize text-xs">
                      {event.status.replace("_", " ")}
                    </Badge>
                    <Badge variant={event.visibility === "public" ? "outline" : "secondary"} className="text-xs">
                      {event.visibility === "public" ? "Public" : "Invite"}
                    </Badge>
                    {event.deletedAt && (
                      <>
                        <Badge variant="destructive" className="text-xs">
                          Deleted
                        </Badge>
                        <RestoreEventButton eventId={event.id} />
                      </>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ReportManager
        reports={reports.map((r) => ({
          id: r.id,
          targetType: r.targetType,
          targetId: r.targetId,
          reason: r.reason,
          status: r.status,
          action: r.action,
          createdAt: r.createdAt.toISOString(),
          reporter: r.reporter,
        }))}
      />

      <Card>
        <CardHeader>
          <CardTitle>All Users</CardTitle>
          <CardDescription>Registered users</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-md border p-3"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium truncate">
                      {u.name || "No name"}
                    </p>
                    {u.isAdmin && (
                      <Badge variant="destructive" className="text-xs">Admin</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {u.email}
                    {u.handle && ` · @${u.handle}`}
                  </p>
                </div>
                <div className="text-xs text-muted-foreground shrink-0 ml-4">
                  {u._count.ownedEvents} events · {u._count.eventRoles} roles · joined {new Date(u.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="py-8 text-center text-muted-foreground">
          Loading admin...
        </div>
      }
    >
      <AdminContent />
    </Suspense>
  );
}
