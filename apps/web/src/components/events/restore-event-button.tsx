"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { restoreEvent } from "@/lib/actions/events";
import { toast } from "sonner";

export function RestoreEventButton({ eventId }: { eventId: string }) {
  const [restoring, setRestoring] = useState(false);

  async function handleRestore() {
    setRestoring(true);
    const result = await restoreEvent(eventId);
    if (result?.error) {
      toast.error(result.error);
      setRestoring(false);
    } else {
      toast.success("Event restored");
    }
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={(e) => { e.preventDefault(); handleRestore(); }}
      disabled={restoring}
      className="text-xs"
    >
      {restoring ? "Restoring..." : "Restore"}
    </Button>
  );
}
