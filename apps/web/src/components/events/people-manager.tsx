"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateRoleStatus, inviteToEvent } from "@/lib/actions/registration";
import type { InvitableRole } from "@/lib/auth-rbac";

type RoleData = {
  id: string;
  role: string;
  status: string;
  user: { id: string; name: string | null; email: string };
};

export function PeopleManager({
  eventId,
  roles,
}: {
  eventId: string;
  roles: RoleData[];
}) {
  const participants = roles.filter((r) => r.role === "participant");
  const judges = roles.filter((r) => r.role === "judge");
  const mentors = roles.filter((r) => r.role === "mentor");
  const speakers = roles.filter((r) => r.role === "speaker");
  const coOrgs = roles.filter((r) => r.role === "co_organizer");
  const sponsorReps = roles.filter((r) => r.role === "sponsor_rep");

  return (
    <div className="space-y-6">
      <InviteForm eventId={eventId} />

      {coOrgs.length > 0 && (
        <RoleGroup title="Co-organizers" roles={coOrgs} />
      )}
      <RoleGroup title="Judges" roles={judges} showActions />
      <RoleGroup title="Mentors" roles={mentors} showActions />
      {sponsorReps.length > 0 && (
        <RoleGroup title="Sponsor Representatives" roles={sponsorReps} showActions />
      )}
      <RoleGroup title="Participants" roles={participants} showActions />
      {speakers.length > 0 && (
        <RoleGroup title="Speakers" roles={speakers} showActions />
      )}
    </div>
  );
}

function RoleGroup({
  title,
  roles,
  showActions,
}: {
  title: string;
  roles: RoleData[];
  showActions?: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const applied = roles.filter((r) => r.status === "applied" || r.status === "invited");
  const accepted = roles.filter((r) => r.status === "accepted");
  const waitlisted = roles.filter((r) => r.status === "waitlisted");

  function handleStatusChange(roleId: string, newStatus: "accepted" | "rejected") {
    startTransition(async () => {
      await updateRoleStatus(roleId, newStatus);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {title} ({accepted.length} accepted
          {applied.length > 0 ? `, ${applied.length} pending` : ""}
          {waitlisted.length > 0 ? `, ${waitlisted.length} waitlisted` : ""})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {applied.length > 0 && showActions && (
          <div className="space-y-2 mb-4">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Pending
            </p>
            {applied.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-sm rounded border px-3 py-2">
                <div>
                  <span>{r.user.name || r.user.email}</span>
                  <Badge variant="outline" className="ml-2 capitalize text-xs">
                    {r.status}
                  </Badge>
                </div>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="default"
                    className="h-7 px-2 text-xs"
                    disabled={isPending}
                    onClick={() => handleStatusChange(r.id, "accepted")}
                  >
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-destructive"
                    disabled={isPending}
                    onClick={() => handleStatusChange(r.id, "rejected")}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {waitlisted.length > 0 && showActions && (
          <div className="space-y-2 mb-4">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Waitlisted
            </p>
            {waitlisted.map((r) => (
              <div key={r.id} className="flex items-center justify-between text-sm rounded border px-3 py-2">
                <div>
                  <span>{r.user.name || r.user.email}</span>
                  <Badge variant="outline" className="ml-2 text-xs">waitlisted</Badge>
                </div>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="default"
                    className="h-7 px-2 text-xs"
                    disabled={isPending}
                    onClick={() => handleStatusChange(r.id, "accepted")}
                  >
                    Promote
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-destructive"
                    disabled={isPending}
                    onClick={() => handleStatusChange(r.id, "rejected")}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {accepted.length === 0 && applied.length === 0 && waitlisted.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2 text-center">
            None yet.
          </p>
        ) : (
          accepted.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm">
              <span>{r.user.name || r.user.email}</span>
              <Badge variant="secondary" className="text-xs">accepted</Badge>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function InviteForm({ eventId }: { eventId: string }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("judge");
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const router = useRouter();

  function handleInvite() {
    if (!email.trim()) return;
    setMessage(null);
    startTransition(async () => {
      const result = await inviteToEvent(
        eventId,
        email.trim(),
        role as InvitableRole
      );
      if (result.error) {
        setMessage({ type: "error", text: result.error });
      } else {
        setMessage({ type: "success", text: "Invitation sent" });
        setEmail("");
        router.refresh();
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Invite People</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input
            placeholder="Email address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="flex-1"
          />
          <Select value={role} onValueChange={(v) => { if (v) setRole(v); }}>
            <SelectTrigger className="w-[160px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="judge" label="Judge">Judge</SelectItem>
              <SelectItem value="mentor" label="Mentor">Mentor</SelectItem>
              <SelectItem value="sponsor_rep" label="Sponsor Rep">Sponsor Rep</SelectItem>
              <SelectItem value="co_organizer" label="Co-organizer">Co-organizer</SelectItem>
              <SelectItem value="speaker" label="Speaker">Speaker</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={handleInvite} disabled={isPending || !email.trim()}>
            Invite
          </Button>
        </div>
        {message && (
          <p className={`text-sm mt-2 ${message.type === "error" ? "text-destructive" : "text-green-600"}`}>
            {message.text}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
