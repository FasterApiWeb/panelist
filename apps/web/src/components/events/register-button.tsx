"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { registerForEvent } from "@/lib/actions/registration";

export function RegisterButton({
  eventId,
  role = "participant",
  label,
}: {
  eventId: string;
  role?: "participant" | "judge" | "mentor" | "speaker";
  label?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const router = useRouter();

  const defaultLabel =
    role === "participant"
      ? "Register as Participant"
      : role === "judge"
        ? "Apply as Judge"
        : role === "mentor"
          ? "Apply as Mentor"
          : "Submit as Speaker";

  if (done) {
    return (
      <p className="text-sm text-green-600">
        {role === "participant" ? "Registered!" : "Application submitted!"}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Button
        size="lg"
        disabled={isPending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await registerForEvent(eventId, role);
            if (result.error) setError(result.error);
            else {
              setDone(true);
              router.refresh();
            }
          });
        }}
      >
        {isPending ? "..." : label || defaultLabel}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
