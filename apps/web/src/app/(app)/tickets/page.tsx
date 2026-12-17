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

  const tickets = await prisma.ticket.findMany({
    where: {
      eventRole: {
        userId: dbUser.id,
        status: "accepted",
        event: { deletedAt: null },
      },
    },
    include: {
      eventRole: {
        select: {
          role: true,
          event: {
            select: {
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
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Tickets</h1>
        <p className="text-muted-foreground">
          Present your QR ticket at event check-in. Keep your ticket code private.
        </p>
      </div>
      <MyTicketsList
        tickets={tickets.map((t) => ({
          id: t.id,
          qrCode: t.qrCode,
          checkedInAt: t.checkedInAt?.toISOString() ?? null,
          role: t.eventRole.role,
          event: {
            name: t.eventRole.event.name,
            slug: t.eventRole.event.slug,
            startsAt: t.eventRole.event.startsAt?.toISOString() ?? null,
            location: t.eventRole.event.location,
            isOnline: t.eventRole.event.isOnline,
          },
        }))}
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
