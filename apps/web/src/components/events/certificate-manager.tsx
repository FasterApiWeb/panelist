"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  bulkIssueCertificates,
  issueCertificate,
  revokeCertificate,
} from "@/lib/actions/certificates";

type CertificateData = {
  id: string;
  kind: string;
  place: number | null;
  issuedAt: string;
  revokedAt: string | null;
  user: { name: string | null };
};

type RecipientOption = {
  userId: string;
  name: string | null;
  roles: string[];
};

type TrackOption = {
  id: string;
  name: string;
};

const certKinds = [
  { value: "participation", label: "Participation" },
  { value: "judging", label: "Judging" },
  { value: "mentoring", label: "Mentoring" },
  { value: "organizing", label: "Organizing" },
  { value: "volunteering", label: "Volunteering" },
  { value: "speaking", label: "Speaking" },
];

const individualCertKinds = [
  { value: "winner", label: "Winner" },
  ...certKinds,
];

export function CertificateManager({
  eventId,
  certificates,
  recipients = [],
  tracks = [],
}: {
  eventId: string;
  certificates: CertificateData[];
  recipients?: RecipientOption[];
  tracks?: TrackOption[];
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string>(
    recipients[0]?.userId ?? "",
  );
  const [selectedKind, setSelectedKind] = useState<string>("winner");
  const [selectedTrackId, setSelectedTrackId] = useState<string>("none");
  const [place, setPlace] = useState<string>("1");
  const router = useRouter();

  const effectiveUserId = recipients.some((r) => r.userId === selectedUserId)
    ? selectedUserId
    : (recipients[0]?.userId ?? "");

  function handleBulkIssue(kind: string) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await bulkIssueCertificates(eventId, kind);
      if (result.error) setError(result.error);
      else {
        setMessage(`Issued ${result.count} ${kind} certificates`);
        router.refresh();
      }
    });
  }

  function handleIndividualIssue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!effectiveUserId) {
      setError("Select an attendee to issue a certificate to");
      return;
    }
    setError(null);
    setMessage(null);
    const parsedPlace =
      selectedKind === "winner" && place.trim()
        ? Number.parseInt(place, 10)
        : undefined;
    startTransition(async () => {
      const result = await issueCertificate(eventId, {
        userId: effectiveUserId,
        kind: selectedKind,
        trackId: selectedTrackId !== "none" ? selectedTrackId : undefined,
        place: Number.isFinite(parsedPlace) ? parsedPlace : undefined,
      });
      if (result.error) setError(result.error);
      else {
        setMessage(`Issued ${selectedKind} certificate`);
        router.refresh();
      }
    });
  }

  const active = certificates.filter((c) => !c.revokedAt);
  const revoked = certificates.filter((c) => c.revokedAt);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Issue Certificates</CardTitle>
          <CardDescription>Bulk issue certificates by role</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {certKinds.map((k) => (
              <Button
                key={k.value}
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => handleBulkIssue(k.value)}
              >
                Issue {k.label}
              </Button>
            ))}
          </div>
          {message && <p role="status" className="text-sm text-primary">{message}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

      {recipients.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Issue Individual Certificate</CardTitle>
            <CardDescription>
              Award a winner or role certificate to a specific accepted attendee
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleIndividualIssue} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cert-recipient">Recipient</Label>
                  <Select
                    value={effectiveUserId}
                    onValueChange={(value) => {
                      if (value) setSelectedUserId(value);
                    }}
                  >
                    <SelectTrigger id="cert-recipient" className="w-full">
                      <SelectValue placeholder="Select attendee" />
                    </SelectTrigger>
                    <SelectContent>
                      {recipients.map((r) => {
                        const label = `${r.name ?? "Attendee"} (${r.roles
                          .map((role) => role.replace(/_/g, " "))
                          .join(", ")})`;
                        return (
                          <SelectItem key={r.userId} value={r.userId} label={label}>
                            {label}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cert-kind">Certificate Kind</Label>
                  <Select
                    value={selectedKind}
                    onValueChange={(value) => {
                      if (value) setSelectedKind(value);
                    }}
                  >
                    <SelectTrigger id="cert-kind" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {individualCertKinds.map((k) => (
                        <SelectItem key={k.value} value={k.value} label={k.label}>
                          {k.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {selectedKind === "winner" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {tracks.length > 0 && (
                    <div className="space-y-1.5">
                      <Label htmlFor="cert-track">Track (optional)</Label>
                      <Select
                        value={selectedTrackId}
                        onValueChange={(value) => {
                          if (value) setSelectedTrackId(value);
                        }}
                      >
                        <SelectTrigger id="cert-track" className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none" label="Overall / All Tracks">
                            Overall / All Tracks
                          </SelectItem>
                          {tracks.map((t) => (
                            <SelectItem key={t.id} value={t.id} label={t.name}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="cert-place">Place (optional)</Label>
                    <Input
                      id="cert-place"
                      type="number"
                      min={1}
                      max={100}
                      value={place}
                      onChange={(e) => setPlace(e.target.value)}
                      placeholder="1"
                    />
                  </div>
                </div>
              )}

              <Button type="submit" size="sm" disabled={isPending || !effectiveUserId}>
                {isPending ? "Issuing..." : "Issue Certificate"}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Issued Certificates ({active.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {active.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No certificates issued yet.
            </p>
          ) : (
            <div className="space-y-2">
              {active.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded border px-4 py-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span>{c.user.name ?? "Unknown"}</span>
                    <Badge variant="outline" className="capitalize text-xs">{c.kind}</Badge>
                    {c.place && (
                      <Badge variant="default" className="text-xs">#{c.place}</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {new Date(c.issuedAt).toLocaleDateString()}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-destructive"
                      disabled={isPending}
                      onClick={() => {
                        startTransition(async () => {
                          await revokeCertificate(c.id, "Revoked by organizer");
                          router.refresh();
                        });
                      }}
                    >
                      Revoke
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {revoked.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Revoked ({revoked.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {revoked.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded border px-4 py-2 text-sm opacity-60">
                  <div className="flex items-center gap-2">
                    <span>{c.user.name ?? "Unknown"}</span>
                    <Badge variant="destructive" className="capitalize text-xs">{c.kind} - Revoked</Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
