"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { bulkIssueCertificates, revokeCertificate } from "@/lib/actions/certificates";

type CertificateData = {
  id: string;
  kind: string;
  place: number | null;
  issuedAt: string;
  revokedAt: string | null;
  user: { name: string | null };
};

const certKinds = [
  { value: "participation", label: "Participation" },
  { value: "judging", label: "Judging" },
  { value: "mentoring", label: "Mentoring" },
  { value: "organizing", label: "Organizing" },
  { value: "volunteering", label: "Volunteering" },
  { value: "speaking", label: "Speaking" },
];

export function CertificateManager({
  eventId,
  certificates,
}: {
  eventId: string;
  certificates: CertificateData[];
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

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
          {message && <p className="text-sm text-primary">{message}</p>}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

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
