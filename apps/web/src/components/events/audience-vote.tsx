"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { castVote, removeVote } from "@/lib/actions/audience-vote";

type SubmissionOption = {
  id: string;
  title: string;
  teamName: string;
  voteCount: number;
};

export function AudienceVoting({
  eventId,
  slug,
  submissions,
  userVoteSubmissionId,
  showResults,
}: {
  eventId: string;
  slug: string;
  submissions: SubmissionOption[];
  userVoteSubmissionId: string | null;
  showResults: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const sorted = [...submissions].sort((a, b) => b.voteCount - a.voteCount);
  const maxVotes = Math.max(...sorted.map((s) => s.voteCount), 1);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Audience Choice</CardTitle>
          {userVoteSubmissionId && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-destructive"
              disabled={isPending}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  const result = await removeVote(eventId, slug);
                  if (result.error) setError(result.error);
                  else router.refresh();
                });
              }}
            >
              Remove Vote
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2 text-center">
            No submissions to vote on.
          </p>
        ) : (
          sorted.map((s) => (
            <div
              key={s.id}
              className={`relative rounded border px-4 py-3 ${
                userVoteSubmissionId === s.id
                  ? "border-primary bg-primary/5"
                  : ""
              }`}
            >
              {showResults && (
                <div
                  className="absolute inset-0 rounded bg-primary/10"
                  style={{ width: `${(s.voteCount / maxVotes) * 100}%` }}
                />
              )}
              <div className="relative flex items-center justify-between">
                <div>
                  <span className="font-medium">{s.title}</span>
                  <span className="text-muted-foreground text-sm ml-2">
                    {s.teamName}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {showResults && (
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {s.voteCount}
                    </span>
                  )}
                  {!userVoteSubmissionId && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => {
                        setError(null);
                        startTransition(async () => {
                          const result = await castVote(eventId, s.id, slug);
                          if (result.error) setError(result.error);
                          else router.refresh();
                        });
                      }}
                    >
                      Vote
                    </Button>
                  )}
                  {userVoteSubmissionId === s.id && (
                    <span className="text-xs text-primary font-medium">
                      Your vote
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
        {error && <p className="text-sm text-destructive mt-2">{error}</p>}
      </CardContent>
    </Card>
  );
}
