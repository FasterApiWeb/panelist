"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  registerForEvent,
  withdrawRegistration,
  acceptInvitation,
  declineInvitation,
} from "@/lib/actions/registration";

export function RegisterButton({
  eventId,
  role = "participant",
  label,
  capacity,
  acceptedCount,
  waitlistedCount,
}: {
  eventId: string;
  role?: "participant" | "judge" | "mentor" | "speaker";
  label?: string;
  capacity?: number | null;
  acceptedCount?: number;
  waitlistedCount?: number;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ done: boolean; waitlisted: boolean }>({
    done: false,
    waitlisted: false,
  });
  const router = useRouter();

  const defaultLabel =
    role === "participant"
      ? "Register as Participant"
      : role === "judge"
        ? "Apply as Judge"
        : role === "mentor"
          ? "Apply as Mentor"
          : "Submit as Speaker";

  if (result.done) {
    return (
      <div className="space-y-1">
        <p className="text-sm text-green-600">
          {result.waitlisted
            ? "You've been added to the waitlist!"
            : role === "participant"
              ? "Registered!"
              : "Application submitted!"}
        </p>
        {result.waitlisted && (
          <p className="text-xs text-muted-foreground">
            You&apos;ll be promoted automatically when a spot opens up.
          </p>
        )}
      </div>
    );
  }

  const spotsLeft =
    capacity != null && acceptedCount != null ? capacity - acceptedCount : null;
  const isFull = spotsLeft != null && spotsLeft <= 0;

  return (
    <div className="space-y-2">
      {capacity != null && role === "participant" && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          {isFull ? (
            <>
              <Badge variant="secondary">Full</Badge>
              <span>
                {waitlistedCount
                  ? `${waitlistedCount} on waitlist`
                  : "Registering will add you to the waitlist"}
              </span>
            </>
          ) : (
            <span>
              {spotsLeft} {spotsLeft === 1 ? "spot" : "spots"} remaining
              {capacity ? ` of ${capacity}` : ""}
            </span>
          )}
        </div>
      )}
      <Button
        size="lg"
        disabled={isPending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const res = await registerForEvent(eventId, role);
            if (res.error) setError(res.error);
            else {
              setResult({ done: true, waitlisted: !!res.waitlisted });
              router.refresh();
            }
          });
        }}
      >
        {isPending
          ? "..."
          : label || (isFull ? "Join Waitlist" : defaultLabel)}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

export function RegistrationStatus({
  roleId,
  role,
  status,
}: {
  roleId: string;
  role: string;
  status: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function handleWithdraw() {
    setError(null);
    startTransition(async () => {
      const res = await withdrawRegistration(roleId);
      if (res.error) setError(res.error);
      else router.refresh();
    });
  }

  function handleAccept() {
    setError(null);
    startTransition(async () => {
      const res = await acceptInvitation(roleId);
      if (res.error) setError(res.error);
      else router.refresh();
    });
  }

  function handleDecline() {
    setError(null);
    startTransition(async () => {
      const res = await declineInvitation(roleId);
      if (res.error) setError(res.error);
      else router.refresh();
    });
  }

  if (status === "invited") {
    return (
      <div className="space-y-2">
        <p className="text-sm">
          You&apos;ve been invited as{" "}
          <span className="font-medium capitalize">{role.replace("_", " ")}</span>
        </p>
        <div className="flex gap-2">
          <Button size="sm" disabled={isPending} onClick={handleAccept}>
            Accept
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={handleDecline}
          >
            Decline
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm">
        <span>
          Registered as{" "}
          <span className="font-medium capitalize">{role.replace("_", " ")}</span>
        </span>
        <Badge
          variant={
            status === "accepted"
              ? "default"
              : status === "waitlisted"
                ? "secondary"
                : "outline"
          }
          className="capitalize"
        >
          {status}
        </Badge>
      </div>
      {status === "waitlisted" && (
        <p className="text-xs text-muted-foreground">
          You&apos;ll be promoted automatically when a spot opens up.
        </p>
      )}
      {status !== "rejected" && (
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          disabled={isPending}
          onClick={handleWithdraw}
        >
          {isPending ? "..." : "Withdraw Registration"}
        </Button>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
