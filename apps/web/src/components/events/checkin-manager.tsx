"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { bulkIssueTickets, checkIn } from "@/lib/actions/tickets";

type TicketData = {
  id: string;
  qrCode: string;
  checkedInAt: string | null;
  user: { name: string | null };
  role: string;
};

export function CheckinManager({
  eventId,
  tickets,
  totalAccepted,
}: {
  eventId: string;
  tickets: TicketData[];
  totalAccepted: number;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [scanCode, setScanCode] = useState("");
  const router = useRouter();

  const checkedIn = tickets.filter((t) => t.checkedInAt);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tickets Issued</CardDescription>
            <CardTitle className="text-2xl">{tickets.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Checked In</CardDescription>
            <CardTitle className="text-2xl">{checkedIn.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Remaining</CardDescription>
            <CardTitle className="text-2xl">{tickets.length - checkedIn.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Check-in</CardTitle>
          <CardDescription>Scan or enter a ticket code</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input
              placeholder="Enter ticket code (e.g. PNL-A1B2C3D4)"
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              className="flex-1"
              onKeyDown={(e) => {
                if (e.key === "Enter" && scanCode.trim()) {
                  setError(null);
                  setMessage(null);
                  startTransition(async () => {
                    const result = await checkIn(scanCode.trim(), eventId);
                    if (result.error) setError(result.error);
                    else {
                      setMessage(`Checked in: ${result.name ?? "Guest"}`);
                      setScanCode("");
                      router.refresh();
                    }
                  });
                }
              }}
            />
            <Button
              disabled={isPending || !scanCode.trim()}
              onClick={() => {
                setError(null);
                setMessage(null);
                startTransition(async () => {
                  const result = await checkIn(scanCode.trim(), eventId);
                  if (result.error) setError(result.error);
                  else {
                    setMessage(`Checked in: ${result.name ?? "Guest"}`);
                    setScanCode("");
                    router.refresh();
                  }
                });
              }}
            >
              Check In
            </Button>
          </div>
          {message && <p className="text-sm text-primary font-medium">{message}</p>}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Tickets</CardTitle>
              <CardDescription>{tickets.length} of {totalAccepted} accepted attendees have tickets</CardDescription>
            </div>
            {tickets.length < totalAccepted && (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => {
                  setError(null);
                  setMessage(null);
                  startTransition(async () => {
                    const result = await bulkIssueTickets(eventId);
                    if (result.error) setError(result.error);
                    else {
                      setMessage(`Issued ${result.count} tickets`);
                      router.refresh();
                    }
                  });
                }}
              >
                Issue All Tickets
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {tickets.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No tickets issued yet.
            </p>
          ) : (
            <div className="space-y-1">
              {tickets.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded px-3 py-2 text-sm hover:bg-muted/50">
                  <div className="flex items-center gap-2">
                    <span>{t.user.name ?? "Unknown"}</span>
                    <Badge variant="outline" className="capitalize text-xs">{t.role}</Badge>
                    <code className="text-xs text-muted-foreground">{t.qrCode}</code>
                  </div>
                  {t.checkedInAt ? (
                    <Badge variant="default" className="text-xs">
                      Checked in {new Date(t.checkedInAt).toLocaleTimeString()}
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="text-xs">Not checked in</Badge>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
