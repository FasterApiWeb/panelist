"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { deleteEvent } from "@/lib/actions/events";
import { useRole } from "@/components/layout/role-provider";
import { toast } from "sonner";

export function DeleteEventButton({ eventId, compact, isOwner }: { eventId: string; compact?: boolean; isOwner?: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { role, adminEnabled } = useRole();

  if (!isOwner && role !== "organizer" && !adminEnabled) return null;

  async function handleDelete() {
    setDeleting(true);
    const result = await deleteEvent(eventId);
    if (result?.error) {
      toast.error(result.error);
      setDeleting(false);
      setConfirming(false);
    }
  }

  if (confirming) {
    return (
      <div className="flex items-center gap-2" onClick={(e) => e.preventDefault()}>
        <Button
          variant="destructive"
          size="sm"
          onClick={(e) => { e.preventDefault(); handleDelete(); }}
          disabled={deleting}
        >
          {deleting ? "Deleting..." : "Confirm"}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => { e.preventDefault(); setConfirming(false); }}
          disabled={deleting}
        >
          Cancel
        </Button>
      </div>
    );
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); setConfirming(true); }}
        className="rounded-md bg-background/80 backdrop-blur p-1.5 text-destructive hover:bg-destructive/10 border transition-colors"
        aria-label="Delete draft"
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
          <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
        </svg>
      </button>
    );
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="text-destructive hover:bg-destructive/10"
      onClick={() => setConfirming(true)}
    >
      Delete Draft
    </Button>
  );
}
