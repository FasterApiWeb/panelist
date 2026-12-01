"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { autoAssignJudges, finalizeResults } from "@/lib/actions/judging";

type JudgingTabProps = {
  eventId: string;
  eventStatus: string;
  submissions: {
    id: string;
    title: string;
    team: { name: string };
    assignments: { id: string; judgeId: string; status: string }[];
  }[];
  judges: { id: string; userId: string; user: { name: string | null; email: string } }[];
  resultCount: number;
};

export function JudgingTab({
  eventId,
  eventStatus,
  submissions,
  judges,
  resultCount,
}: JudgingTabProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const totalAssignments = submissions.reduce((acc, s) => acc + s.assignments.length, 0);
  const doneAssignments = submissions.reduce(
    (acc, s) => acc + s.assignments.filter((a) => a.status === "done").length,
    0
  );
  const progress = totalAssignments > 0 ? Math.round((doneAssignments / totalAssignments) * 100) : 0;

  function handleAutoAssign() {
    setError(null);
    startTransition(async () => {
      const result = await autoAssignJudges(eventId);
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  function handleFinalize() {
    setError(null);
    startTransition(async () => {
      const result = await finalizeResults(eventId);
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Judging Progress</CardTitle>
          <CardDescription>
            {doneAssignments} of {totalAssignments} assignments completed
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Progress value={progress} />

          <div className="grid gap-4 sm:grid-cols-3 text-center text-sm">
            <div>
              <p className="text-2xl font-bold">{submissions.length}</p>
              <p className="text-muted-foreground">Submissions</p>
            </div>
            <div>
              <p className="text-2xl font-bold">{judges.length}</p>
              <p className="text-muted-foreground">Judges</p>
            </div>
            <div>
              <p className="text-2xl font-bold">{resultCount}</p>
              <p className="text-muted-foreground">Results</p>
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex flex-wrap gap-2">
            {["submissions_closed", "judging"].includes(eventStatus) && (
              <Button onClick={handleAutoAssign} disabled={isPending} variant="outline">
                {isPending ? "..." : "Auto-Assign Judges"}
              </Button>
            )}
            {eventStatus === "judging" && (
              <Button onClick={handleFinalize} disabled={isPending}>
                {isPending ? "..." : "Finalize Results"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {submissions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Assignment Details</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {submissions.map((sub) => {
                const done = sub.assignments.filter((a) => a.status === "done").length;
                const total = sub.assignments.length;
                return (
                  <div key={sub.id} className="flex items-center justify-between text-sm rounded border px-3 py-2">
                    <div>
                      <span className="font-medium">{sub.title}</span>
                      <span className="text-muted-foreground ml-2">({sub.team.name})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {total > 0 ? (
                        <Badge variant={done === total ? "default" : "outline"}>
                          {done}/{total} scored
                        </Badge>
                      ) : (
                        <Badge variant="secondary">No judges assigned</Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
