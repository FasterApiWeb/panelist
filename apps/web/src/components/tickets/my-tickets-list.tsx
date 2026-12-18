"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QrCodeSvg } from "@/components/events/qr-code-svg";

export type OwnerTicketItem = {
  id: string;
  qrCode: string;
  checkedInAt: string | null;
  role: string;
  roles?: string[];
  event: {
    name: string;
    slug: string;
    startsAt: string | null;
    location: string | null;
    isOnline: boolean;
  };
};

export function MyTicketsList({ tickets }: { tickets: OwnerTicketItem[] }) {
  if (tickets.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center space-y-2">
          <p className="text-sm text-muted-foreground">
            You do not have any issued event tickets yet.
          </p>
          <Link href="/events" className="text-sm text-primary underline underline-offset-4">
            Browse upcoming events
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {tickets.map((ticket) => (
        <Card key={ticket.id}>
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <CardTitle className="text-lg truncate">
                  <Link href={`/events/${ticket.event.slug}`} className="hover:underline">
                    {ticket.event.name}
                  </Link>
                </CardTitle>
                <CardDescription>
                  {ticket.event.isOnline ? "Online" : ticket.event.location || "Venue TBD"}
                  {ticket.event.startsAt &&
                    ` · ${new Date(ticket.event.startsAt).toLocaleDateString()}`}
                </CardDescription>
              </div>
              <div className="flex flex-wrap justify-end gap-1 shrink-0">
                {(ticket.roles && ticket.roles.length > 0 ? ticket.roles : [ticket.role]).map((r) => (
                  <Badge key={r} variant="outline" className="capitalize">
                    {r.replace(/_/g, " ")}
                  </Badge>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-3 pt-2">
            <QrCodeSvg
              value={ticket.qrCode}
              size={176}
              label={`Ticket QR code for ${ticket.event.name}`}
            />
            <code className="text-xs text-muted-foreground break-all text-center">
              {ticket.qrCode}
            </code>
            {ticket.checkedInAt ? (
              <Badge variant="default" className="text-xs">
                Checked in {new Date(ticket.checkedInAt).toLocaleString()}
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-xs">
                Ready for check-in
              </Badge>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
