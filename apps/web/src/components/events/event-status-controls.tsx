"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { transitionEventStatus } from "@/lib/actions/event-status";

const STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  open: "Open",
  live: "Live",
  paused: "Paused",
  grace_time: "Grace Time",
  submissions_closed: "Submissions Closed",
  judging: "Judging",
  results: "Results",
  certificates: "Certificates",
  cancelled: "Cancelled",
};

const NEXT_ACTIONS: Record<string, { label: string; target: string; variant?: "default" | "destructive" }[]> = {
  draft: [
    { label: "Publish Event", target: "open" },
    { label: "Cancel", target: "cancelled", variant: "destructive" },
  ],
  open: [
    { label: "Start Event (Go Live)", target: "live" },
    { label: "Cancel", target: "cancelled", variant: "destructive" },
  ],
  live: [
    { label: "Pause", target: "paused" },
    { label: "Add Grace Time", target: "grace_time" },
    { label: "Close Submissions", target: "submissions_closed" },
  ],
  paused: [
    { label: "Resume (Go Live)", target: "live" },
  ],
  grace_time: [
    { label: "Close Submissions", target: "submissions_closed" },
  ],
  submissions_closed: [
    { label: "Start Judging", target: "judging" },
  ],
  judging: [
    { label: "Publish Results", target: "results" },
  ],
  results: [
    { label: "Release Certificates", target: "certificates" },
  ],
};

export function EventStatusControls({
  eventId,
  currentStatus,
}: {
  eventId: string;
  currentStatus: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const actions = NEXT_ACTIONS[currentStatus] || [];

  async function handleTransition(target: string) {
    setError(null);
    startTransition(async () => {
      const result = await transitionEventStatus(eventId, target);
      if (result.error) {
        setError(result.error);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">Status:</span>
        <Badge
          variant={currentStatus === "live" ? "default" : "secondary"}
          className="capitalize"
        >
          {STATUS_LABELS[currentStatus] || currentStatus}
        </Badge>
      </div>

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((action) => (
            <Button
              key={action.target}
              variant={action.variant || "default"}
              size="sm"
              disabled={isPending}
              onClick={() => handleTransition(action.target)}
            >
              {isPending ? "..." : action.label}
            </Button>
          ))}
        </div>
      )}

      {error && (
        <p className="text-sm text-destructive">{error}</p>
      )}
    </div>
  );
}
