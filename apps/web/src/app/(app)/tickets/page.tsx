import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@panelist/db";
import { ensureDbUser, requireUser } from "@/lib/auth";
import { MyTicketsList } from "@/components/tickets/my-tickets-list";

export const metadata: Metadata = {
  title: "My Tickets",
  description: "View your event check-in tickets and scannable QR codes.",
};

async function MyTicketsContent() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const [tickets, acceptedRoles] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        eventRole: {
          userId: dbUser.id,
          event: { deletedAt: null },
        },
      },
      include: {
        eventRole: {
          select: {
            eventId: true,
            role: true,
            event: {
              select: {
                id: true,
                name: true,
                slug: true,
                startsAt: true,
                location: true,
                isOnline: true,
              },
            },
          },
        },
      },
      orderBy: { eventRole: { appliedAt: "desc" } },
    }),
    prisma.eventRole.findMany({
      where: {
        userId: dbUser.id,
        status: "accepted",
        event: { deletedAt: null },
      },
      select: { eventId: true, role: true },
      orderBy: { appliedAt: "asc" },
    }),
  ]);

  const rolesByEventId = new Map<string, string[]>();
  for (const r of acceptedRoles) {
    const existing = rolesByEventId.get(r.eventId) ?? [];
    if (!existing.includes(r.role)) existing.push(r.role);
    rolesByEventId.set(r.eventId, existing);
  }

  // Deduplicate to one canonical QR ticket per event where the user holds an accepted role
  const canonicalByEvent = new Map<string, (typeof tickets)[number]>();
  for (const t of tickets) {
    const eventId = t.eventRole.eventId;
    if (!rolesByEventId.has(eventId)) continue;
    const prev = canonicalByEvent.get(eventId);
    if (!prev || (!prev.checkedInAt && t.checkedInAt)) {
      canonicalByEvent.set(eventId, t);
    }
  }
  const deduplicatedTickets = Array.from(canonicalByEvent.values());

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Tickets</h1>
        <p className="text-muted-foreground">
          Present your QR ticket at event check-in. Keep your ticket code private.
        </p>
      </div>
      <MyTicketsList
        tickets={deduplicatedTickets.map((t) => {
          const roles = rolesByEventId.get(t.eventRole.eventId) ?? [t.eventRole.role];
          return {
            id: t.id,
            qrCode: t.qrCode,
            checkedInAt: t.checkedInAt?.toISOString() ?? null,
            role: roles[0] ?? t.eventRole.role,
            roles,
            event: {
              name: t.eventRole.event.name,
              slug: t.eventRole.event.slug,
              startsAt: t.eventRole.event.startsAt?.toISOString() ?? null,
              location: t.eventRole.event.location,
              isOnline: t.eventRole.event.isOnline,
            },
          };
        })}
      />
    </div>
  );
}

export default function TicketsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto py-8 text-center text-muted-foreground">
          Loading tickets...
        </div>
      }
    >
      <MyTicketsContent />
    </Suspense>
  );
}
