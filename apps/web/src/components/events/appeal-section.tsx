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
import { submitAppeal, decideAppeal } from "@/lib/actions/appeals";

type AppealData = {
  id: string;
  reason: string;
  decision: string | null;
  at: string;
  team: { name: string };
  result: {
    id: string;
    rank: number | null;
    track: { name: string };
    submission: { title: string };
  };
};

export function AppealForm({
  resultId,
  existingAppeal,
}: {
  resultId: string;
  existingAppeal: AppealData | null;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const router = useRouter();

  if (existingAppeal) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Your Appeal</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>{existingAppeal.reason}</p>
          {existingAppeal.decision ? (
            <div className="rounded border p-3 bg-muted/50">
              <p className="font-medium">Decision:</p>
              <p>{existingAppeal.decision}</p>
            </div>
          ) : (
            <Badge variant="secondary">Pending review</Badge>
          )}
        </CardContent>
      </Card>
    );
  }

  if (submitted) {
    return (
      <Card>
        <CardContent className="py-4">
          <p className="text-sm text-green-700 dark:text-green-400">
            Appeal submitted successfully. You will be notified of the decision.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Appeal Result</CardTitle>
        <CardDescription>
          If you believe your score was incorrect, submit an appeal with a detailed reason.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Textarea
          placeholder="Explain why you believe this result should be reviewed..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={2000}
        />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button
          size="sm"
          disabled={isPending || !reason.trim()}
          onClick={() => {
            setError(null);
            startTransition(async () => {
              const result = await submitAppeal(resultId, reason.trim());
              if (result.error) setError(result.error);
              else {
                setSubmitted(true);
                router.refresh();
              }
            });
          }}
        >
          Submit Appeal
        </Button>
      </CardContent>
    </Card>
  );
}

export function AppealManager({ appeals }: { appeals: AppealData[] }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [decision, setDecision] = useState("");
  const router = useRouter();

  const pending = appeals.filter((a) => !a.decision);
  const decided = appeals.filter((a) => a.decision);

  function handleDecide(id: string) {
    if (!decision.trim()) return;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await decideAppeal(id, decision.trim());
      if (result.error) setError(result.error);
      else {
        setMessage("Decision recorded");
        setDecidingId(null);
        setDecision("");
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
          <CardTitle>Pending Appeals ({pending.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2 text-center">
              No pending appeals.
            </p>
          ) : (
            <div className="space-y-3">
              {pending.map((a) => (
                <div key={a.id} className="rounded border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-sm">
                      <span className="font-medium">{a.team.name}</span>
                      {" — "}
                      <span className="text-muted-foreground">
                        {a.result.submission.title} ({a.result.track.name}
                        {a.result.rank && `, #${a.result.rank}`})
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(a.at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm">{a.reason}</p>
                  {decidingId === a.id ? (
                    <div className="space-y-2">
                      <Textarea
                        placeholder="Enter your decision..."
                        value={decision}
                        onChange={(e) => setDecision(e.target.value)}
                        rows={2}
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          disabled={isPending || !decision.trim()}
                          onClick={() => handleDecide(a.id)}
                        >
                          Submit Decision
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setDecidingId(null);
                            setDecision("");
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
                      onClick={() => setDecidingId(a.id)}
                    >
                      Respond
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {decided.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Decided Appeals ({decided.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {decided.map((a) => (
                <div key={a.id} className="rounded border p-3 space-y-1 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{a.team.name}</span>
                    <Badge variant="outline" className="text-xs">Decided</Badge>
                  </div>
                  <p className="text-muted-foreground">{a.reason}</p>
                  <div className="rounded bg-muted/50 p-2">
                    <p className="font-medium text-xs">Decision:</p>
                    <p>{a.decision}</p>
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
