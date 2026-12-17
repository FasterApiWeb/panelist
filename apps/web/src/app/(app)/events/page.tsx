import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@panelist/db";
import { getUser, ensureDbUser } from "@/lib/auth";
import { getActiveRole } from "@/lib/role-server";
import {
  EVENT_STATUSES,
  EVENT_TYPES,
  PUBLIC_EVENT_DIRECTORY_WHERE,
  type EventStatus,
  type EventType,
} from "@/lib/visibility";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DeleteEventButton } from "@/components/events/delete-event-button";
import { RoleGate } from "@/components/layout/role-gate";
import { EventFilters } from "@/components/events/event-filters";
import { connection } from "next/server";

export const metadata: Metadata = {
  title: "Events",
  description: "Browse and manage hackathons, conferences, and competitions on Panelist.",
};

const eventSelect = {
  id: true,
  name: true,
  slug: true,
  type: true,
  status: true,
  startsAt: true,
  location: true,
  isOnline: true,
  visibility: true,
  description: true,
  ownerId: true,
  owner: { select: { name: true } },
  _count: {
    select: {
      eventRoles: { where: { role: "participant" as const, status: "accepted" as const } },
    },
  },
} as const;

type EventData = {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: string;
  startsAt: Date | null;
  location: string | null;
  isOnline: boolean;
  visibility: string;
  description: string | null;
  ownerId: string;
  owner: { name: string | null };
  _count: { eventRoles: number };
};

function EventCard({ event, isOwner }: { event: EventData; isOwner: boolean }) {
  const isDraft = event.status === "draft";

  return (
    <div className="relative group">
      <Link href={`/events/${event.slug}`}>
        <Card className="h-full hover:border-foreground/20 transition-colors">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="capitalize text-xs">
                {event.type}
              </Badge>
              <Badge variant="secondary" className="capitalize text-xs">
                {event.status.replace("_", " ")}
              </Badge>
              {event.visibility === "invite_only" && (
                <Badge variant="secondary" className="text-xs">
                  Invite Only
                </Badge>
              )}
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
      {isOwner && isDraft && (
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <DeleteEventButton eventId={event.id} compact isOwner />
        </div>
      )}
    </div>
  );
}

async function EventsList({
  q,
  type,
  status,
}: {
  q?: string;
  type?: string;
  status?: string;
}) {
  await connection();
  const user = await getUser();
  const activeRole = await getActiveRole();
  let myEvents: EventData[] = [];
  let dbUserId: string | null = null;
  let isAdmin = false;

  const searchFilter = q
    ? { name: { contains: q, mode: "insensitive" as const } }
    : {};
  const validType =
    type && (EVENT_TYPES as readonly string[]).includes(type)
      ? (type as EventType)
      : undefined;
  const validStatus =
    status && (EVENT_STATUSES as readonly string[]).includes(status)
      ? (status as EventStatus)
      : undefined;

  const typeFilter = validType ? { type: validType } : {};
  const myStatusFilter = validStatus ? { status: validStatus } : {};
  const publicStatusFilter =
    validStatus && validStatus !== "draft" ? { status: validStatus } : {};

  if (user) {
    const dbUser = await ensureDbUser(user);
    dbUserId = dbUser.id;
    isAdmin = dbUser.isAdmin;
    myEvents = await prisma.event.findMany({
      where: {
        deletedAt: null,
        OR: [
          { ownerId: dbUser.id },
          {
            eventRoles: {
              some: {
                userId: dbUser.id,
                status: { in: ["accepted", "invited"] },
              },
            },
          },
        ],
        ...searchFilter,
        ...typeFilter,
        ...myStatusFilter,
      },
      select: eventSelect,
      orderBy: { createdAt: "desc" },
    });
  }

  const publicEvents =
    validStatus === "draft"
      ? []
      : await prisma.event.findMany({
          where: {
            ...PUBLIC_EVENT_DIRECTORY_WHERE,
            ...searchFilter,
            ...typeFilter,
            ...publicStatusFilter,
            ...(myEvents.length > 0
              ? { id: { notIn: myEvents.map((e) => e.id) } }
              : {}),
          },
          select: eventSelect,
          orderBy: { createdAt: "desc" },
          take: 50,
        });

  const canCreate = activeRole === "organizer" || isAdmin;

  if (myEvents.length === 0 && publicEvents.length === 0) {
    return (
      <div className="rounded-lg border p-12 text-center">
        <p className="text-muted-foreground">
          No events yet.
          {canCreate && (
            <>
              {" "}Be the first to{" "}
              <Link href="/events/new" className="underline">
                create one
              </Link>
              .
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {myEvents.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Your Events</h2>
            <RoleGate allow={["organizer"]} adminOverride>
              <Link
                href="/events/new"
                className="inline-flex items-center justify-center rounded-md border border-input bg-background px-3 py-1 text-sm font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
              >
                Create Event
              </Link>
            </RoleGate>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {myEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                isOwner={event.ownerId === dbUserId}
              />
            ))}
          </div>
        </div>
      )}

      {publicEvents.length > 0 && (
        <div className="space-y-4">
          {myEvents.length > 0 && (
            <h2 className="text-lg font-semibold">Browse Events</h2>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {publicEvents.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                isOwner={event.ownerId === dbUserId}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; status?: string }>;
}) {
  const { q, type, status } = await searchParams;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Events</h1>
        <p className="text-muted-foreground">
          Browse hackathons, conferences, and competitions
        </p>
      </div>
      <Suspense fallback={null}>
        <EventFilters />
      </Suspense>
      <Suspense
        key={`${q}-${type}-${status}`}
        fallback={
          <div className="py-8 text-center text-muted-foreground">
            Loading events...
          </div>
        }
      >
        <EventsList q={q} type={type} status={status} />
      </Suspense>
    </div>
  );
}
