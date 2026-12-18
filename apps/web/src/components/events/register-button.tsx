"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  registerForEvent,
  withdrawRegistration,
  acceptInvitation,
  declineInvitation,
} from "@/lib/actions/registration";
import {
  SELF_REGISTRATION_ROLES,
  type SelfRegistrationRole,
} from "@/lib/auth-rbac";

type RegisterWithAttestation = (
  eventId: string,
  role: SelfRegistrationRole,
  options?: { attested18Plus?: boolean },
) => ReturnType<typeof registerForEvent>;

const ROLE_LABELS: Record<SelfRegistrationRole, string> = {
  participant: "Participant",
  judge: "Judge",
  mentor: "Mentor",
  speaker: "Speaker",
};

const REGISTRATION_ATTESTATION_ERROR =
  "You must confirm that you are at least 18 years old to register for this event.";

export function RegisterButton({
  eventId,
  role = "participant",
  availableRoles = SELF_REGISTRATION_ROLES,
  allowRoleSelection = false,
  isAdditionalRole = false,
  label,
  capacity,
  acceptedCount,
  waitlistedCount,
}: {
  eventId: string;
  role?: SelfRegistrationRole;
  availableRoles?: readonly SelfRegistrationRole[];
  allowRoleSelection?: boolean;
  isAdditionalRole?: boolean;
  label?: string;
  capacity?: number | null;
  acceptedCount?: number;
  waitlistedCount?: number;
}) {
  const selectableRoles =
    availableRoles.length > 0 ? availableRoles : SELF_REGISTRATION_ROLES;
  const initialRole = selectableRoles.includes(role)
    ? role
    : selectableRoles[0];
  const [selectedRole, setSelectedRole] =
    useState<SelfRegistrationRole>(initialRole);
  const [isPending, startTransition] = useTransition();
  const [attested18Plus, setAttested18Plus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ done: boolean; waitlisted: boolean }>({
    done: false,
    waitlisted: false,
  });
  const attestationId = useId();
  const roleSelectId = useId();
  const router = useRouter();

  const effectiveRole = allowRoleSelection ? selectedRole : role;

  const defaultLabel =
    effectiveRole === "participant"
      ? "Register as Participant"
      : effectiveRole === "judge"
        ? "Apply as Judge"
        : effectiveRole === "mentor"
          ? "Apply as Mentor"
          : "Submit as Speaker";

  if (result.done) {
    return (
      <div className="space-y-1">
        <p className="text-sm text-green-600">
          {result.waitlisted
            ? "You've been added to the waitlist!"
            : effectiveRole === "participant"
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
    <div className="space-y-3">
      {allowRoleSelection && (
        <div className="flex flex-col items-center gap-1.5">
          <Label htmlFor={roleSelectId} className="text-xs text-muted-foreground">
            {isAdditionalRole ? "Add another role" : "Choose your role"}
          </Label>
          <Select
            value={selectedRole}
            onValueChange={(value) => {
              if (
                value &&
                selectableRoles.includes(value as SelfRegistrationRole)
              ) {
                setSelectedRole(value as SelfRegistrationRole);
                setError(null);
              }
            }}
          >
            <SelectTrigger
              id={roleSelectId}
              aria-label="Choose your role"
              className="w-56"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {selectableRoles.map((r) => (
                <SelectItem key={r} value={r} label={ROLE_LABELS[r]}>
                  {ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {capacity != null && effectiveRole === "participant" && (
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
      <div className="flex items-start justify-center gap-2 text-left">
        <Checkbox
          id={attestationId}
          aria-label="I confirm that I am at least 18 years old."
          checked={attested18Plus}
          onCheckedChange={(checked) => {
            const isChecked = checked === true;
            setAttested18Plus(isChecked);
            if (isChecked && error === REGISTRATION_ATTESTATION_ERROR) {
              setError(null);
            }
          }}
        />
        <Label
          htmlFor={attestationId}
          className="text-xs leading-snug text-muted-foreground font-normal cursor-pointer"
        >
          I confirm that I am at least 18 years old.
        </Label>
      </div>
      <Button
        size="lg"
        disabled={isPending}
        onClick={() => {
          if (!attested18Plus) {
            setError(REGISTRATION_ATTESTATION_ERROR);
            return;
          }
          setError(null);
          startTransition(async () => {
            const submitRegistration: RegisterWithAttestation = registerForEvent;
            const res = await submitRegistration(eventId, effectiveRole, {
              attested18Plus: true,
            });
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
          : label || (effectiveRole === "participant" && isFull ? "Join Waitlist" : defaultLabel)}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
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
  const [attested18Plus, setAttested18Plus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inviteAttestationId = useId();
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
      const res = await acceptInvitation(
        roleId,
        attested18Plus ? { attested18Plus: true } : undefined,
      );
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
        <div className="flex items-start gap-2 text-left">
          <Checkbox
            id={inviteAttestationId}
            aria-label="I confirm that I am at least 18 years old."
            checked={attested18Plus}
            onCheckedChange={(checked) => setAttested18Plus(checked === true)}
          />
          <Label
            htmlFor={inviteAttestationId}
            className="text-xs leading-snug text-muted-foreground font-normal cursor-pointer"
          >
            I confirm that I am at least 18 years old.
          </Label>
        </div>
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
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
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
