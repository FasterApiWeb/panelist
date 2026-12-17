"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { safeHref } from "@/components/url-safety";
import { scoreSubmission } from "@/lib/actions/judging";

type AssignmentData = {
  id: string;
  status: string;
  submission: {
    id: string;
    title: string;
    description: string | null;
    repoUrl: string | null;
    demoUrl: string | null;
    team: { name: string };
  };
  track: {
    name: string;
    rubric: {
      criteria: {
        id: string;
        name: string;
        weight: number;
        min: number;
        max: number;
        description: string | null;
      }[];
    } | null;
  };
  scores: { criterionId: string; value: number }[];
  feedback: { teamVisibleText: string; privateNote: string } | null;
};

export function ScoringPanel({ assignments }: { assignments: AssignmentData[] }) {
  if (assignments.length === 0) {
    return (
      <Card>
        <CardContent className="py-6 text-center text-sm text-muted-foreground">
          No assignments yet. The organizer will assign projects to you.
        </CardContent>
      </Card>
    );
  }

  const pending = assignments.filter((a) => a.status === "pending");
  const done = assignments.filter((a) => a.status === "done");

  return (
    <div className="space-y-6">
      <div className="flex gap-4 text-sm">
        <span>Pending: <strong>{pending.length}</strong></span>
        <span>Done: <strong>{done.length}</strong></span>
      </div>

      {pending.map((assignment) => (
        <ScoringCard key={assignment.id} assignment={assignment} />
      ))}

      {done.length > 0 && (
        <details className="space-y-4">
          <summary className="text-sm font-medium cursor-pointer text-muted-foreground">
            Completed ({done.length})
          </summary>
          <div className="space-y-4 mt-2">
            {done.map((assignment) => (
              <ScoringCard key={assignment.id} assignment={assignment} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function ScoringCard({ assignment }: { assignment: AssignmentData }) {
  const criteria = assignment.track.rubric?.criteria || [];
  const [scores, setScores] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    assignment.scores.forEach((s) => { initial[s.criterionId] = s.value; });
    return initial;
  });
  const [teamFeedback, setTeamFeedback] = useState(assignment.feedback?.teamVisibleText || "");
  const [privateNote, setPrivateNote] = useState(assignment.feedback?.privateNote || "");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const router = useRouter();

  function handleSave() {
    setError(null);
    setSaved(false);
    const scoreData = criteria.map((c) => ({
      criterionId: c.id,
      value: scores[c.id] || c.min,
    }));
    startTransition(async () => {
      const result = await scoreSubmission(assignment.id, scoreData, {
        teamVisible: teamFeedback,
        privateNote,
      });
      if (result.error) setError(result.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base">{assignment.submission.title}</CardTitle>
            <CardDescription>
              Team: {assignment.submission.team.name} · Track: {assignment.track.name}
            </CardDescription>
          </div>
          <span className={`text-xs px-2 py-0.5 rounded ${
            assignment.status === "done"
              ? "bg-green-100 text-green-700"
              : "bg-amber-100 text-amber-700"
          }`}>
            {assignment.status}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {assignment.submission.description && (
          <p className="text-sm text-muted-foreground">{assignment.submission.description}</p>
        )}

        {(() => {
          const repoHref = safeHref(assignment.submission.repoUrl);
          const demoHref = safeHref(assignment.submission.demoUrl);
          if (!repoHref && !demoHref) return null;
          return (
            <div className="flex gap-3 text-sm">
              {repoHref && (
                <a href={repoHref} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
                  Repo
                </a>
              )}
              {demoHref && (
                <a href={demoHref} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
                  Demo
                </a>
              )}
            </div>
          );
        })()}

        <div className="space-y-3">
          {criteria.map((criterion) => (
            <div key={criterion.id} className="space-y-1">
              <div className="flex items-center justify-between">
                <Label className="text-sm">
                  {criterion.name}
                  <span className="text-muted-foreground ml-1">({criterion.weight}%)</span>
                </Label>
                <span className="text-sm font-medium tabular-nums">
                  {scores[criterion.id] ?? criterion.min} / {criterion.max}
                </span>
              </div>
              {criterion.description && (
                <p className="text-xs text-muted-foreground">{criterion.description}</p>
              )}
              <Input
                type="range"
                min={criterion.min}
                max={criterion.max}
                step={1}
                value={scores[criterion.id] ?? criterion.min}
                onChange={(e) =>
                  setScores((prev) => ({
                    ...prev,
                    [criterion.id]: parseInt(e.target.value, 10),
                  }))
                }
                className="h-2"
              />
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="space-y-1">
            <Label className="text-sm">Feedback for the team</Label>
            <Textarea
              rows={2}
              value={teamFeedback}
              onChange={(e) => setTeamFeedback(e.target.value)}
              placeholder="Visible to the team after results..."
            />
          </div>
          <div className="space-y-1">
            <Label className="text-sm">Private notes (organizer only)</Label>
            <Textarea
              rows={2}
              value={privateNote}
              onChange={(e) => setPrivateNote(e.target.value)}
              placeholder="Only visible to organizers..."
            />
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {saved && <p className="text-sm text-green-600">Saved!</p>}

        <Button onClick={handleSave} disabled={isPending} size="sm">
          {isPending ? "Saving..." : "Save Scores"}
        </Button>
      </CardContent>
    </Card>
  );
}
