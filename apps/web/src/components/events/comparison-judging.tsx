"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { submitComparison } from "@/lib/actions/comparisons";

type PairData = {
  submissionA: { id: string; title: string; team: string };
  submissionB: { id: string; title: string; team: string };
} | null;

export function ComparisonJudging({
  trackId,
  trackName,
  pair,
  completedCount,
}: {
  trackId: string;
  trackName: string;
  pair: PairData;
  completedCount: number;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  function handlePick(winnerId: string, loserId: string) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await submitComparison({ trackId, winnerId, loserId });
      if (result.error) setError(result.error);
      else {
        setMessage("Vote recorded!");
        router.refresh();
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Comparison: {trackName}</CardTitle>
        <CardDescription>
          {completedCount} comparison{completedCount !== 1 ? "s" : ""} completed
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <p className="text-sm text-destructive mb-3">{error}</p>
        )}
        {message && !pair && (
          <p className="text-sm text-green-700 dark:text-green-400 mb-3">{message}</p>
        )}

        {!pair ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            All pairs compared for this track. Great work!
          </p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Which submission is better? Pick one.
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <button
                type="button"
                disabled={isPending}
                className="rounded-lg border p-4 text-left transition-colors hover:bg-primary/5 hover:border-primary disabled:opacity-50"
                onClick={() => handlePick(pair.submissionA.id, pair.submissionB.id)}
              >
                <p className="font-medium">{pair.submissionA.title}</p>
                <p className="text-sm text-muted-foreground">
                  by {pair.submissionA.team}
                </p>
              </button>
              <button
                type="button"
                disabled={isPending}
                className="rounded-lg border p-4 text-left transition-colors hover:bg-primary/5 hover:border-primary disabled:opacity-50"
                onClick={() => handlePick(pair.submissionB.id, pair.submissionA.id)}
              >
                <p className="font-medium">{pair.submissionB.title}</p>
                <p className="text-sm text-muted-foreground">
                  by {pair.submissionB.team}
                </p>
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
