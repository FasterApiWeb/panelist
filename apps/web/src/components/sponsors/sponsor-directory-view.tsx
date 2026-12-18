"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Calendar, CheckCircle2, Globe, Handshake, Search } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { submitSponsorshipRequest } from "@/lib/actions/sponsors";
import { SPONSOR_TIERS, type PublicSponsorOrgDTO } from "@/lib/sponsors";

export interface SeekingSponsorEventItem {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  location: string | null;
  isOnline: boolean;
  topics: string[];
  confirmedSponsorCount: number;
}

export interface UserSponsorOrgOption {
  id: string;
  name: string;
  domain: string | null;
}

const TIER_LABELS: Record<(typeof SPONSOR_TIERS)[number], string> = {
  title: "Title",
  platinum: "Platinum",
  gold: "Gold",
  silver: "Silver",
  bronze: "Bronze",
  community: "Community",
  track: "Track",
};

export function SponsorDirectoryView({
  publicSponsors,
  seekingEvents,
  userOrganizations,
  isAuthenticated,
  defaultContact,
  initialQuery,
}: {
  publicSponsors: PublicSponsorOrgDTO[];
  seekingEvents: SeekingSponsorEventItem[];
  userOrganizations: UserSponsorOrgOption[];
  isAuthenticated: boolean;
  defaultContact: string;
  initialQuery: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const [selectedEvent, setSelectedEvent] = useState<SeekingSponsorEventItem | null>(null);
  const [organizationId, setOrganizationId] = useState<string>(
    userOrganizations[0]?.id ?? "",
  );
  const [tier, setTier] = useState<string>("gold");
  const [contact, setContact] = useState<string>(defaultContact);
  const [message, setMessage] = useState<string>("");
  const [formError, setFormError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSearchChange(value: string) {
    setQuery(value);
    const params = new URLSearchParams(searchParams.toString());
    if (value.trim()) {
      params.set("q", value.trim());
    } else {
      params.delete("q");
    }
    const qs = params.toString();
    startTransition(() => {
      router.replace(qs ? `/sponsors?${qs}` : "/sponsors");
    });
  }

  function openRequestDialog(event: SeekingSponsorEventItem) {
    setFormError(null);
    setBannerMessage(null);
    setOrganizationId(userOrganizations[0]?.id ?? "");
    setTier("gold");
    setContact(defaultContact);
    setMessage("");
    setSelectedEvent(event);
  }

  function handleSubmitRequest(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedEvent) return;
    if (!organizationId) {
      setFormError("Please select an organization.");
      return;
    }
    if (!contact.trim()) {
      setFormError("Contact info is required.");
      return;
    }

    setFormError(null);
    startTransition(async () => {
      const result = await submitSponsorshipRequest({
        eventId: selectedEvent.id,
        direction: "sponsor_to_event",
        organizationId,
        contact: contact.trim(),
        tier,
        message: message.trim() || undefined,
      });

      if (result.error) {
        setFormError(result.error);
        return;
      }

      const eventName = selectedEvent.name;
      setSelectedEvent(null);
      const confirmation = `Sponsorship request sent to ${eventName}.`;
      setBannerMessage(confirmation);
      toast.success(confirmation);
      router.refresh();
    });
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search sponsors or events..."
            aria-label="Search sponsors or events"
            className="h-10 sm:h-9 pl-8"
          />
        </div>
        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <Button variant="outline" size="sm" className="h-10 sm:h-8" render={<Link href="/organizations" />}>
              Manage Organizations
            </Button>
          ) : (
            <Button variant="outline" size="sm" className="h-10 sm:h-8" render={<Link href="/login?next=/sponsors" />}>
              Sign in as Sponsor
            </Button>
          )}
        </div>
      </div>

      {bannerMessage && (
        <div
          role="status"
          className="rounded-md border border-green-500/40 bg-green-500/10 p-3 text-sm text-green-700 dark:text-green-400"
        >
          {bannerMessage}
        </div>
      )}

      <section className="space-y-4" aria-labelledby="seeking-events-heading">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 id="seeking-events-heading" className="text-lg font-semibold">
              Events Seeking Sponsors ({seekingEvents.length})
            </h2>
            <p className="text-sm text-muted-foreground">
              Public open and live events currently accepting sponsorship inquiries.
            </p>
          </div>
        </div>

        {seekingEvents.length === 0 ? (
          <div className="rounded-lg border p-12 text-center text-muted-foreground space-y-3">
            <p>
              {query.trim()
                ? "No public events are currently seeking sponsors matching your filter."
                : "No public events are currently seeking sponsors."}
            </p>
            <Button variant="outline" size="sm" className="h-10 sm:h-8" render={<Link href="/events" />}>
              Browse All Events
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {seekingEvents.map((event) => (
              <Card key={event.id} className="flex flex-col justify-between">
                <CardHeader className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="capitalize text-xs">
                      {event.type}
                    </Badge>
                    <Badge variant="secondary" className="capitalize text-xs">
                      {event.status.replace("_", " ")}
                    </Badge>
                    <Badge variant="secondary" className="text-xs">
                      {event.confirmedSponsorCount} sponsor
                      {event.confirmedSponsorCount === 1 ? "" : "s"}
                    </Badge>
                  </div>
                  <CardTitle className="text-base">
                    <Link href={`/events/${event.slug}`} className="hover:underline">
                      {event.name}
                    </Link>
                  </CardTitle>
                  <CardDescription className="space-y-1">
                    <span className="flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{event.isOnline ? "Online" : event.location || "Location TBD"}</span>
                    </span>
                    {event.startsAt && (
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {new Date(event.startsAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </span>
                      </span>
                    )}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {event.topics.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {event.topics.slice(0, 3).map((topic) => (
                        <Badge key={topic} variant="outline" className="text-xs">
                          {topic}
                        </Badge>
                      ))}
                    </div>
                  )}
                  <div className="pt-1">
                    {!isAuthenticated ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 sm:h-8 w-full"
                        render={<Link href="/login?next=/sponsors" />}
                      >
                        Sign in to Request Sponsorship
                      </Button>
                    ) : userOrganizations.length === 0 ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 sm:h-8 w-full"
                        render={<Link href="/organizations" />}
                      >
                        Create Organization to Sponsor
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="h-10 sm:h-8 w-full"
                        onClick={() => openRequestDialog(event)}
                      >
                        <Handshake className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        Request to Sponsor
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="public-sponsors-heading">
        <div>
          <h2 id="public-sponsors-heading" className="text-lg font-semibold">
            Public Sponsor Directory ({publicSponsors.length})
          </h2>
          <p className="text-sm text-muted-foreground">
            Organizations that have opted in to public sponsor discovery for event organizers.
          </p>
        </div>

        {publicSponsors.length === 0 ? (
          <div className="rounded-lg border p-12 text-center text-muted-foreground space-y-3">
            <p>
              {query.trim()
                ? "No public sponsor organizations match your filter."
                : "No organizations have enabled a public sponsor profile yet."}
            </p>
            <Button variant="outline" size="sm" className="h-10 sm:h-8" render={<Link href="/organizations" />}>
              Set Up Organization Profile
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {publicSponsors.map((org) => (
              <Card key={org.id}>
                <CardHeader className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Building2 className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
                      <span>{org.name}</span>
                    </CardTitle>
                    {org.verified && (
                      <Badge variant="default" className="text-xs shrink-0">
                        <CheckCircle2 className="mr-1 h-3 w-3" aria-hidden="true" />
                        Verified
                      </Badge>
                    )}
                  </div>
                  {org.domain && (
                    <CardDescription>{org.domain}</CardDescription>
                  )}
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    {org.sponsorSummary || "Interested in supporting community events and hackathons."}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Dialog
        open={selectedEvent !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedEvent(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request to Sponsor</DialogTitle>
            <DialogDescription>
              {selectedEvent
                ? `Send a sponsorship inquiry to ${selectedEvent.name}. Agreements and prize fulfillment are coordinated outside Panelist.`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitRequest} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sponsor-request-org">Organization</Label>
              <Select
                value={organizationId}
                onValueChange={(value) => {
                  if (value) setOrganizationId(value);
                }}
              >
                <SelectTrigger id="sponsor-request-org" className="w-full">
                  <SelectValue placeholder="Select an organization" />
                </SelectTrigger>
                <SelectContent>
                  {userOrganizations.map((org) => (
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
              <Label htmlFor="sponsor-request-tier">Proposed Tier</Label>
              <Select
                value={tier}
                onValueChange={(value) => {
                  if (value) setTier(value);
                }}
              >
                <SelectTrigger id="sponsor-request-tier" className="w-full">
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

            <div className="space-y-1.5">
              <Label htmlFor="sponsor-request-contact">Contact Info</Label>
              <Input
                id="sponsor-request-contact"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="devrel@company.com"
                required
                maxLength={300}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sponsor-request-message">Collaboration Note (optional)</Label>
              <Textarea
                id="sponsor-request-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share how your organization would like to support tracks, API credits, or mentorship."
                rows={3}
                maxLength={2000}
              />
            </div>

            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedEvent(null)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Sending..." : "Send Request"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
