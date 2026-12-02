"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { resolveReport } from "@/lib/actions/reports";

type ReportData = {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: string;
  action: string | null;
  createdAt: string;
  reporter: { name: string | null; email: string };
};

export function ReportManager({ reports }: { reports: ReportData[] }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState("");
  const router = useRouter();

  const pending = reports.filter((r) => r.status === "pending");
  const resolved = reports.filter((r) => r.status !== "pending");

  function handleResolve(id: string, status: "reviewed" | "dismissed") {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await resolveReport(id, {
        status,
        action: actionNote.trim() || undefined,
      });
      if (result.error) setError(result.error);
      else {
        setMessage(`Report ${status}`);
        setResolvingId(null);
        setActionNote("");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-md border border-green-500/50 bg-green-500/10 p-3 text-sm text-green-700 dark:text-green-400">
          {message}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Pending Reports ({pending.length})</CardTitle>
          <CardDescription>Reports awaiting review</CardDescription>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2 text-center">
              No pending reports.
            </p>
          ) : (
            <div className="space-y-3">
              {pending.map((r) => (
                <div key={r.id} className="rounded border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm">
                      <Badge variant="outline" className="capitalize text-xs">
                        {r.targetType}
                      </Badge>
                      <span className="text-muted-foreground">
                        reported by {r.reporter.name || r.reporter.email}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm">{r.reason}</p>
                  <p className="text-xs text-muted-foreground font-mono">
                    Target: {r.targetId}
                  </p>
                  {resolvingId === r.id ? (
                    <div className="space-y-2">
                      <Textarea
                        placeholder="Action taken (optional)..."
                        value={actionNote}
                        onChange={(e) => setActionNote(e.target.value)}
                        rows={2}
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={isPending}
                          onClick={() => handleResolve(r.id, "reviewed")}
                        >
                          Mark Reviewed
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleResolve(r.id, "dismissed")}
                        >
                          Dismiss
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setResolvingId(null);
                            setActionNote("");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setResolvingId(r.id)}
                    >
                      Review
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {resolved.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Resolved Reports ({resolved.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {resolved.map((r) => (
                <div key={r.id} className="rounded border p-3 space-y-1 text-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="capitalize text-xs">
                        {r.targetType}
                      </Badge>
                      <Badge
                        variant={r.status === "reviewed" ? "default" : "secondary"}
                        className="capitalize text-xs"
                      >
                        {r.status}
                      </Badge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{r.reason}</p>
                  {r.action && (
                    <div className="rounded bg-muted/50 p-2">
                      <p className="text-xs font-medium">Action: {r.action}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
