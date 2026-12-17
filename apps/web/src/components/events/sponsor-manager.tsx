"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  confirmSponsor,
  deleteSponsorshipRequest,
  removeSponsor,
  submitSponsorshipRequest,
  toggleEventSeekingSponsors,
  updateSponsorshipRequestStatus,
} from "@/lib/actions/sponsors";
import { SPONSOR_TIERS, type PublicSponsorOrgDTO } from "@/lib/sponsors";

type SponsorRequestData = {
  id: string;
  orgName: string;
  contact: string;
  tier: string;
  message: string | null;
  status: string;
  direction?: string;
  organizationId?: string | null;
};

type SponsorData = {
  id: string;
  organizationId?: string;
  tier: string;
  status?: string;
  confirmedAt?: string | null;
  organization: { name: string };
  tracks?: Array<{ id: string; name: string }>;
};

const TIER_LABELS: Record<(typeof SPONSOR_TIERS)[number], string> = {
  title: "Title",
  platinum: "Platinum",
  gold: "Gold",
  silver: "Silver",
  bronze: "Bronze",
  community: "Community",
  track: "Track",
};

export function SponsorManager({
  eventId,
  eventStatus = "open",
  eventVisibility = "public",
  seekingSponsors = false,
  sponsors,
  requests,
  discoverableOrgs = [],
  defaultContact = "",
}: {
  eventId: string;
  eventStatus?: string;
  eventVisibility?: string;
  seekingSponsors?: boolean;
  sponsors: SponsorData[];
  requests: SponsorRequestData[];
  discoverableOrgs?: PublicSponsorOrgDTO[];
  defaultContact?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [seeking, setSeeking] = useState<boolean>(seekingSponsors);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [inviteTier, setInviteTier] = useState<string>("gold");
  const [inviteContact, setInviteContact] = useState<string>(defaultContact);
  const [inviteMessage, setInviteMessage] = useState<string>("");
  const router = useRouter();

  const existingOrgIds = new Set(
    sponsors
      .map((s) => s.organizationId)
      .filter((id): id is string => Boolean(id)),
  );
  const pendingOrgIds = new Set(
    requests
      .filter((r) => r.status === "pending" && r.organizationId)
      .map((r) => r.organizationId as string),
  );
  const eligibleOrgs = discoverableOrgs.filter(
    (org) => !existingOrgIds.has(org.id) && !pendingOrgIds.has(org.id),
  );

  const effectiveSelectedOrgId = eligibleOrgs.some((o) => o.id === selectedOrgId)
    ? selectedOrgId
    : (eligibleOrgs[0]?.id ?? "");

  const canSendOutboundInvite =
    eventVisibility === "public" && ["open", "live"].includes(eventStatus);

  function handleToggleSeeking(checked: boolean) {
    setError(null);
    const previous = seeking;
    setSeeking(checked);
    startTransition(async () => {
      const result = await toggleEventSeekingSponsors(eventId, checked);
      if (result.error) {
        setSeeking(previous);
        setError(result.error);
        return;
      }
      toast.success(
        checked
          ? "Event is now listed as seeking sponsors."
          : "Event removed from seeking-sponsors discovery.",
      );
      router.refresh();
    });
  }

  function handleInviteSponsor(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!effectiveSelectedOrgId) {
      setError("Select an organization to invite.");
      return;
    }
    if (!inviteContact.trim()) {
      setError("Contact info is required.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const result = await submitSponsorshipRequest({
        eventId,
        direction: "organizer_to_sponsor",
        organizationId: effectiveSelectedOrgId,
        contact: inviteContact.trim(),
        tier: inviteTier,
        message: inviteMessage.trim() || undefined,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      setInviteMessage("");
      toast.success("Sponsorship invitation sent.");
      router.refresh();
    });
  }

  function handleStatus(id: string, status: "approved" | "rejected") {
    setError(null);
    startTransition(async () => {
      const result = await updateSponsorshipRequestStatus(id, status);
      if (result.error) {
        setError(result.error);
        return;
      }
      toast.success(
        status === "approved"
          ? "Request approved — Draft Sponsor created for your confirmation."
          : "Sponsorship request rejected.",
      );
      router.refresh();
    });
  }

  function handleConfirmSponsor(sponsorId: string) {
    setError(null);
    startTransition(async () => {
      const result = await confirmSponsor(sponsorId);
      if (result.error) {
        setError(result.error);
        return;
      }
      toast.success("Sponsor confirmed and now visible on the event page.");
      router.refresh();
    });
  }

  function handleRemoveSponsor(sponsorId: string) {
    setError(null);
    startTransition(async () => {
      const result = await removeSponsor(sponsorId);
      if (result.error) {
        setError(result.error);
        return;
      }
      toast.success("Sponsor removed from event.");
      router.refresh();
    });
  }

  function handleDeleteRequest(requestId: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteSponsorshipRequest(requestId);
      if (result.error) {
        setError(result.error);
        return;
      }
      toast.success("Sponsorship request deleted.");
      router.refresh();
    });
  }

  const draftSponsors = sponsors.filter((s) => s.status === "draft");
  const confirmedSponsors = sponsors.filter((s) => s.status !== "draft");
  const pending = requests.filter((r) => r.status === "pending");
  const approved = requests.filter((r) => r.status === "approved");
  const rejected = requests.filter((r) => r.status === "rejected");

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Sponsor Discovery</CardTitle>
          <CardDescription>
            Control whether organizations can discover this event on /sponsors and
            submit sponsorship inquiries.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center justify-between gap-4 rounded-md border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="seeking-sponsors-switch">Seeking Sponsors</Label>
              <p className="text-xs text-muted-foreground">
                Default off. Publicly lists this event as seeking sponsors while open or live.
              </p>
            </div>
            <Switch
              id="seeking-sponsors-switch"
              checked={seeking}
              onCheckedChange={(checked) => handleToggleSeeking(Boolean(checked))}
              disabled={isPending}
              aria-label="Seeking sponsors"
            />
          </div>
          {!canSendOutboundInvite && (
            <p className="text-xs text-muted-foreground">
              Sponsorship discovery and invitations are only active when the event is{" "}
              <span className="font-medium">public</span> and in{" "}
              <span className="font-medium">open</span> or{" "}
              <span className="font-medium">live</span> status.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Invite Public Sponsors</CardTitle>
          <CardDescription>
            Send a sponsorship invitation to organizations that opted into the public sponsor
            directory.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {eligibleOrgs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No additional public sponsor organizations are available to invite right now.
            </p>
          ) : (
            <form onSubmit={handleInviteSponsor} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="invite-org-select">Organization</Label>
                  <Select
                    value={effectiveSelectedOrgId}
                    onValueChange={(value) => {
                      if (value) setSelectedOrgId(value);
                    }}
                    disabled={!canSendOutboundInvite || isPending}
                  >
                    <SelectTrigger id="invite-org-select" className="w-full">
                      <SelectValue placeholder="Select organization" />
                    </SelectTrigger>
                    <SelectContent>
                      {eligibleOrgs.map((org) => (
                        <SelectItem
                          key={org.id}
                          value={org.id}
                          label={org.domain ? `${org.name} (${org.domain})` : org.name}
                        >
                          {org.domain ? `${org.name} (${org.domain})` : org.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="invite-tier-select">Proposed Tier</Label>
                  <Select
                    value={inviteTier}
                    onValueChange={(value) => {
                      if (value) setInviteTier(value);
                    }}
                    disabled={!canSendOutboundInvite || isPending}
                  >
                    <SelectTrigger id="invite-tier-select" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SPONSOR_TIERS.map((t) => (
                        <SelectItem key={t} value={t} label={TIER_LABELS[t]}>
                          {TIER_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="invite-contact-input">Organizer Contact</Label>
                <Input
                  id="invite-contact-input"
                  value={inviteContact}
                  onChange={(e) => setInviteContact(e.target.value)}
                  placeholder="organizer@event.org"
                  required
                  maxLength={300}
                  disabled={!canSendOutboundInvite || isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="invite-message-input">Message (optional)</Label>
                <Textarea
                  id="invite-message-input"
                  value={inviteMessage}
                  onChange={(e) => setInviteMessage(e.target.value)}
                  placeholder="Introduce your event audience, dates, and track ideas."
                  rows={2}
                  maxLength={2000}
                  disabled={!canSendOutboundInvite || isPending}
                />
              </div>

              <Button
                type="submit"
                size="sm"
                disabled={!canSendOutboundInvite || isPending || !effectiveSelectedOrgId}
              >
                {isPending ? "Sending..." : "Send Sponsorship Invite"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {draftSponsors.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Draft Sponsors ({draftSponsors.length})</CardTitle>
            <CardDescription>
              Created from approved sponsorship requests. Draft sponsors stay hidden from
              the public event page until you confirm them.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {draftSponsors.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded border border-dashed px-4 py-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{s.organization.name}</span>
                  <Badge variant="outline" className="capitalize">
                    {s.tier}
                  </Badge>
                  <Badge variant="secondary">Draft Sponsor</Badge>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isPending}
                    onClick={() => handleConfirmSponsor(s.id)}
                  >
                    Confirm Sponsor
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={isPending}
                    onClick={() => handleRemoveSponsor(s.id)}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Confirmed Sponsors ({confirmedSponsors.length})</CardTitle>
          <CardDescription>
            Visible publicly on the event page and available for sponsor-linked tracks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {confirmedSponsors.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No confirmed sponsors yet.
            </p>
          ) : (
            <div className="space-y-2">
              {confirmedSponsors.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded border px-4 py-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{s.organization.name}</span>
                      <Badge variant="outline" className="capitalize">
                        {s.tier}
                      </Badge>
                      <Badge variant="default" className="text-xs">
                        Confirmed
                      </Badge>
                    </div>
                    {s.tracks && s.tracks.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Tracks: {s.tracks.map((t) => t.name).join(", ")}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={isPending}
                    onClick={() => handleRemoveSponsor(s.id)}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sponsorship Requests ({requests.length})</CardTitle>
          <CardDescription>
            Approving an inbound request creates a Draft Sponsor requiring confirmation
            before public display.
          </CardDescription>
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
                  <h3 className="text-sm font-medium text-muted-foreground">
                    Pending ({pending.length})
                  </h3>
                  {pending.map((r) => (
                    <RequestRow
                      key={r.id}
                      request={r}
                      onApprove={(id) => handleStatus(id, "approved")}
                      onReject={(id) => handleStatus(id, "rejected")}
                      onDelete={handleDeleteRequest}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}
              {approved.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    Approved ({approved.length})
                  </h3>
                  {approved.map((r) => (
                    <RequestRow
                      key={r.id}
                      request={r}
                      onApprove={() => {}}
                      onReject={() => {}}
                      onDelete={handleDeleteRequest}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}
              {rejected.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    Rejected ({rejected.length})
                  </h3>
                  {rejected.map((r) => (
                    <RequestRow
                      key={r.id}
                      request={r}
                      onApprove={(id) => handleStatus(id, "approved")}
                      onReject={() => {}}
                      onDelete={handleDeleteRequest}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}
            </>
          )}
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
  const isOutboundInvite = request.direction === "organizer_to_sponsor";

  return (
    <div className="rounded border p-4 space-y-1">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{request.orgName}</span>
            <Badge variant="outline" className="capitalize text-xs">
              {request.tier}
            </Badge>
            <Badge
              variant={
                request.status === "approved"
                  ? "default"
                  : request.status === "rejected"
                    ? "destructive"
                    : "secondary"
              }
              className="capitalize text-xs"
            >
              {request.status}
            </Badge>
            <Badge variant="outline" className="text-xs">
              {isOutboundInvite ? "Organizer Invite" : "Inbound Request"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Contact: {request.contact}
          </p>
          {request.message && (
            <p className="text-sm text-muted-foreground mt-1">{request.message}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {request.status === "pending" && !isOutboundInvite && (
            <>
              <Button
                type="button"
                size="sm"
                disabled={isPending}
                onClick={() => onApprove(request.id)}
              >
                Approve
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive"
                disabled={isPending}
                onClick={() => onReject(request.id)}
              >
                Reject
              </Button>
            </>
          )}
          {request.status === "pending" && isOutboundInvite && (
            <span className="text-xs text-muted-foreground px-2">
              Awaiting org response
            </span>
          )}
          {request.status === "rejected" && !isOutboundInvite && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isPending}
              onClick={() => onApprove(request.id)}
            >
              Approve
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-xs text-destructive"
            disabled={isPending}
            onClick={() => onDelete(request.id)}
          >
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}
