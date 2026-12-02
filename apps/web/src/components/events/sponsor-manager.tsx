"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  updateSponsorshipRequestStatus,
  deleteSponsorshipRequest,
} from "@/lib/actions/sponsors";

type SponsorRequestData = {
  id: string;
  orgName: string;
  contact: string;
  tier: string;
  message: string | null;
  status: string;
};

type SponsorData = {
  id: string;
  tier: string;
  organization: { name: string };
};

export function SponsorManager({
  eventId,
  sponsors,
  requests,
}: {
  eventId: string;
  sponsors: SponsorData[];
  requests: SponsorRequestData[];
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function handleStatus(id: string, status: string) {
    setError(null);
    startTransition(async () => {
      const result = await updateSponsorshipRequestStatus(id, status);
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  const pending = requests.filter((r) => r.status === "pending");
  const approved = requests.filter((r) => r.status === "approved");
  const rejected = requests.filter((r) => r.status === "rejected");

  return (
    <div className="space-y-4">
      {sponsors.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Current Sponsors ({sponsors.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {sponsors.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded border px-4 py-3">
                  <span className="font-medium">{s.organization.name}</span>
                  <Badge variant="outline" className="capitalize">{s.tier}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Sponsorship Requests ({requests.length})</CardTitle>
          <CardDescription>Review incoming sponsorship inquiries</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {requests.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No sponsorship requests yet.
            </p>
          ) : (
            <>
              {pending.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">Pending ({pending.length})</h3>
                  {pending.map((r) => (
                    <RequestRow
                      key={r.id}
                      request={r}
                      onApprove={(id) => handleStatus(id, "approved")}
                      onReject={(id) => handleStatus(id, "rejected")}
                      onDelete={(id) => {
                        startTransition(async () => {
                          await deleteSponsorshipRequest(id);
                          router.refresh();
                        });
                      }}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}
              {approved.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">Approved ({approved.length})</h3>
                  {approved.map((r) => (
                    <RequestRow
                      key={r.id}
                      request={r}
                      onApprove={() => {}}
                      onReject={() => {}}
                      onDelete={(id) => {
                        startTransition(async () => {
                          await deleteSponsorshipRequest(id);
                          router.refresh();
                        });
                      }}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}
              {rejected.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">Rejected ({rejected.length})</h3>
                  {rejected.map((r) => (
                    <RequestRow
                      key={r.id}
                      request={r}
                      onApprove={(id) => handleStatus(id, "approved")}
                      onReject={() => {}}
                      onDelete={(id) => {
                        startTransition(async () => {
                          await deleteSponsorshipRequest(id);
                          router.refresh();
                        });
                      }}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}
            </>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function RequestRow({
  request,
  onApprove,
  onReject,
  onDelete,
  isPending,
}: {
  request: SponsorRequestData;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onDelete: (id: string) => void;
  isPending: boolean;
}) {
  return (
    <div className="rounded border p-4 space-y-1">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium">{request.orgName}</span>
            <Badge variant="outline" className="capitalize text-xs">{request.tier}</Badge>
            <Badge
              variant={request.status === "approved" ? "default" : request.status === "rejected" ? "destructive" : "secondary"}
              className="capitalize text-xs"
            >
              {request.status}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">Contact: {request.contact}</p>
          {request.message && (
            <p className="text-sm text-muted-foreground mt-1">{request.message}</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {request.status === "pending" && (
            <>
              <Button size="sm" disabled={isPending} onClick={() => onApprove(request.id)}>
                Approve
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive" disabled={isPending} onClick={() => onReject(request.id)}>
                Reject
              </Button>
            </>
          )}
          {request.status === "rejected" && (
            <Button size="sm" variant="outline" disabled={isPending} onClick={() => onApprove(request.id)}>
              Approve
            </Button>
          )}
          <Button size="sm" variant="ghost" className="text-xs text-destructive" disabled={isPending} onClick={() => onDelete(request.id)}>
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}
