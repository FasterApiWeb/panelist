"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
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
  addOrganizationMember,
  removeOrganizationMember,
  togglePublicSponsorProfile,
} from "@/lib/actions/organizations";
import { updateSponsorshipRequestStatus } from "@/lib/actions/sponsors";
import {
  canManageOrgSponsorProfile,
  type OrganizationMemberRole,
} from "@/lib/sponsors";

export interface OrgSponsorMemberItem {
  id: string;
  userId: string;
  role: string;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    displayName: string | null;
    handle: string | null;
  };
}

export interface OrgSponsorshipRequestItem {
  id: string;
  eventId: string;
  direction: string;
  tier: string;
  status: string;
  message: string | null;
  createdAt: string;
  event: {
    id: string;
    name: string;
    slug: string;
  };
}

export interface OrgSponsorProfileItem {
  id: string;
  ownerId: string | null;
  name: string;
  domain: string | null;
  verified: boolean;
  publicSponsorProfileEnabled: boolean;
  sponsorSummary: string | null;
  members: OrgSponsorMemberItem[];
  sponsorshipRequests: OrgSponsorshipRequestItem[];
}

export function OrgSponsorManager({
  organizations,
  currentUser,
}: {
  organizations: OrgSponsorProfileItem[];
  currentUser: { id: string; isAdmin: boolean };
}) {
  if (organizations.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4" aria-labelledby="org-sponsor-profiles-heading">
      <div>
        <h2 id="org-sponsor-profiles-heading" className="text-lg font-semibold">
          Sponsor Profiles &amp; Representatives
        </h2>
        <p className="text-sm text-muted-foreground">
          Opt in to the public sponsor directory, manage organization representatives,
          and respond to event sponsorship invitations.
        </p>
      </div>
      <div className="space-y-4">
        {organizations.map((org) => (
          <OrgSponsorCard key={org.id} org={org} currentUser={currentUser} />
        ))}
      </div>
    </section>
  );
}

function OrgSponsorCard({
  org,
  currentUser,
}: {
  org: OrgSponsorProfileItem;
  currentUser: { id: string; isAdmin: boolean };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [enabled, setEnabled] = useState(org.publicSponsorProfileEnabled);
  const [summary, setSummary] = useState(org.sponsorSummary ?? "");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<OrganizationMemberRole>("rep");
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const canManage = canManageOrgSponsorProfile({
    org: { ownerId: org.ownerId },
    actor: currentUser,
    memberships: org.members.map((m) => ({
      organizationId: org.id,
      userId: m.userId,
      role: m.role,
    })),
  });

  function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await togglePublicSponsorProfile(org.id, {
        enabled,
        sponsorSummary: summary.trim() || null,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      const msg = enabled
        ? "Public sponsor profile enabled."
        : "Public sponsor profile updated (hidden from directory).";
      setSuccessMsg(msg);
      toast.success(msg);
      router.refresh();
    });
  }

  function handleAddMember(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!memberEmail.trim()) return;
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await addOrganizationMember(
        org.id,
        memberEmail.trim(),
        memberRole,
      );
      if (result.error) {
        setError(result.error);
        return;
      }
      setMemberEmail("");
      setMemberRole("rep");
      const msg = "Organization representative added.";
      setSuccessMsg(msg);
      toast.success(msg);
      router.refresh();
    });
  }

  function handleRemoveMember(userId: string) {
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await removeOrganizationMember(org.id, userId);
      if (result.error) {
        setError(result.error);
        return;
      }
      const msg = "Organization representative removed.";
      setSuccessMsg(msg);
      toast.success(msg);
      router.refresh();
    });
  }

  function handleRespondToInvite(requestId: string, status: "approved" | "rejected") {
    setError(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const result = await updateSponsorshipRequestStatus(requestId, status);
      if (result.error) {
        setError(result.error);
        return;
      }
      const msg =
        status === "approved"
          ? "Sponsorship invite accepted. Event organizer will confirm placement."
          : "Sponsorship invite declined.";
      setSuccessMsg(msg);
      toast.success(msg);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <span>{org.name}</span>
              {org.verified && (
                <Badge variant="default" className="text-xs">
                  Verified
                </Badge>
              )}
              <Badge
                variant={enabled ? "secondary" : "outline"}
                className="text-xs"
              >
                {enabled ? "Discoverable" : "Private"}
              </Badge>
            </CardTitle>
            {org.domain && <CardDescription>{org.domain}</CardDescription>}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}
        {successMsg && (
          <div
            role="status"
            className="rounded-md border border-green-500/40 bg-green-500/10 p-3 text-sm text-green-700 dark:text-green-400"
          >
            {successMsg}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-md border p-3">
            <div className="space-y-0.5">
              <Label htmlFor={`public-profile-${org.id}`}>
                Public Sponsor Directory Profile
              </Label>
              <p className="text-xs text-muted-foreground">
                Default off. When enabled, event organizers can discover {org.name} on{" "}
                <Link href="/sponsors" className="underline underline-offset-2">
                  /sponsors
                </Link>{" "}
                and send sponsorship invitations.
              </p>
            </div>
            <Switch
              id={`public-profile-${org.id}`}
              checked={enabled}
              onCheckedChange={(checked) => setEnabled(Boolean(checked))}
              disabled={!canManage || isPending}
              aria-label={`Enable public sponsor profile for ${org.name}`}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`sponsor-summary-${org.id}`}>
              Sponsor Summary (optional)
            </Label>
            <Textarea
              id={`sponsor-summary-${org.id}`}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Describe the events, tracks, or developer communities your organization supports."
              rows={3}
              maxLength={500}
              disabled={!canManage || isPending}
            />
            <p className="text-xs text-muted-foreground">
              {summary.length}/500 characters. No pricing or recruiting listings.
            </p>
          </div>

          {canManage ? (
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Saving..." : "Save Sponsor Profile"}
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">
              Only organization owners or admins can update the public sponsor profile.
            </p>
          )}
        </form>

        <div className="space-y-3 border-t pt-4">
          <div>
            <h3 className="text-sm font-medium">
              Representatives ({org.members.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              Representatives can submit sponsorship requests and represent {org.name} at events.
            </p>
          </div>

          {org.members.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No additional representatives added yet.
            </p>
          ) : (
            <div className="space-y-2">
              {org.members.map((member) => {
                const displayName =
                  member.user.displayName ||
                  member.user.name ||
                  member.user.handle ||
                  "Member";
                const isOrgOwnerRecord = org.ownerId === member.userId;
                return (
                  <div
                    key={member.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{displayName}</span>
                      {member.user.handle && (
                        <span className="text-xs text-muted-foreground">
                          @{member.user.handle}
                        </span>
                      )}
                      <Badge variant="outline" className="capitalize text-xs">
                        {member.role}
                      </Badge>
                    </div>
                    {canManage && !isOrgOwnerRecord && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive h-7 px-2 text-xs"
                        disabled={isPending}
                        onClick={() => handleRemoveMember(member.userId)}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canManage && (
            <form
              onSubmit={handleAddMember}
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1">
                <Label htmlFor={`member-email-${org.id}`} className="text-xs">
                  Add Representative by Email
                </Label>
                <Input
                  id={`member-email-${org.id}`}
                  type="email"
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="rep@company.com"
                  disabled={isPending}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`member-role-${org.id}`} className="text-xs">
                  Role
                </Label>
                <Select
                  value={memberRole}
                  onValueChange={(value) => {
                    if (value === "owner" || value === "rep") {
                      setMemberRole(value);
                    }
                  }}
                >
                  <SelectTrigger id={`member-role-${org.id}`} className="w-full sm:w-[120px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rep" label="Rep">
                      Rep
                    </SelectItem>
                    <SelectItem value="owner" label="Owner">
                      Owner
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={isPending || !memberEmail.trim()}
              >
                Add Member
              </Button>
            </form>
          )}
        </div>

        {org.sponsorshipRequests.length > 0 && (
          <div className="space-y-2 border-t pt-4">
            <h3 className="text-sm font-medium">
              Sponsorship Activity ({org.sponsorshipRequests.length})
            </h3>
            <div className="space-y-2">
              {org.sponsorshipRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col gap-2 rounded border p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/events/${req.event.slug}`}
                        className="font-medium hover:underline"
                      >
                        {req.event.name}
                      </Link>
                      <Badge variant="outline" className="capitalize text-xs">
                        {req.tier}
                      </Badge>
                      <Badge
                        variant={
                          req.status === "approved"
                            ? "default"
                            : req.status === "rejected"
                              ? "destructive"
                              : "secondary"
                        }
                        className="capitalize text-xs"
                      >
                        {req.status}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {req.direction === "organizer_to_sponsor"
                          ? "Organizer invite"
                          : "Your request"}
                      </span>
                    </div>
                    {req.message && (
                      <p className="text-xs text-muted-foreground">{req.message}</p>
                    )}
                  </div>
                  {req.direction === "organizer_to_sponsor" &&
                    req.status === "pending" && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleRespondToInvite(req.id, "approved")}
                        >
                          Accept Invite
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          disabled={isPending}
                          onClick={() => handleRespondToInvite(req.id, "rejected")}
                        >
                          Decline
                        </Button>
                      </div>
                    )}
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
