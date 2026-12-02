"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { submitReport } from "@/lib/actions/reports";

export function ReportButton({
  targetType,
  targetId,
}: {
  targetType: string;
  targetId: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    return (
      <p className="text-xs text-green-700 dark:text-green-400">Report submitted</p>
    );
  }

  if (!open) {
    return (
      <Button
        size="sm"
        variant="ghost"
        className="text-xs text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        Report
      </Button>
    );
  }

  return (
    <div className="space-y-2 rounded border p-3">
      <Textarea
        placeholder="Describe the issue..."
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        maxLength={2000}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={isPending || !reason.trim()}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await submitReport({ targetType, targetId, reason: reason.trim() });
              if (result.error) setError(result.error);
              else {
                setSubmitted(true);
                setOpen(false);
              }
            });
          }}
        >
          Submit Report
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
