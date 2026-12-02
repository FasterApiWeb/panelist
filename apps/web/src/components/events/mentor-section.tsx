"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  requestMentor,
  claimMentorRequest,
  completeMentorRequest,
  cancelMentorRequest,
} from "@/lib/actions/mentors";

type MentorRequestData = {
  id: string;
  topic: string;
  status: string;
  team: { name: string };
  mentor: { name: string | null } | null;
};

export function MentorRequestForm({
  eventId,
  teamId,
  requests,
}: {
  eventId: string;
  teamId: string;
  requests: MentorRequestData[];
}) {
  const [topic, setTopic] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const myRequests = requests;
  const hasPending = myRequests.some((r) => r.status === "pending");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mentor Help</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!hasPending && (
          <div className="flex gap-2">
            <Input
              placeholder="What do you need help with?"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="flex-1"
            />
            <Button
              size="sm"
              disabled={isPending || !topic.trim()}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  const result = await requestMentor(eventId, teamId, topic);
                  if (result.error) setError(result.error);
                  else {
                    setTopic("");
                    router.refresh();
                  }
                });
              }}
            >
              Request
            </Button>
          </div>
        )}

        {myRequests.map((r) => (
          <div key={r.id} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
            <div>
              <span>{r.topic}</span>
              <Badge
                variant={r.status === "pending" ? "outline" : r.status === "in_progress" ? "default" : "secondary"}
                className="ml-2 capitalize text-xs"
              >
                {r.status.replace("_", " ")}
              </Badge>
              {r.mentor && (
                <span className="text-muted-foreground ml-2">
                  Mentor: {r.mentor.name}
                </span>
              )}
            </div>
            {r.status !== "completed" && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-destructive"
                disabled={isPending}
                onClick={() => {
                  startTransition(async () => {
                    await cancelMentorRequest(r.id);
                    router.refresh();
                  });
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        ))}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

export function MentorQueue({
  requests,
}: {
  requests: MentorRequestData[];
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const pending = requests.filter((r) => r.status === "pending");
  const inProgress = requests.filter((r) => r.status === "in_progress");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Mentor Queue</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {pending.length === 0 && inProgress.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2 text-center">
            No requests.
          </p>
        ) : (
          <>
            {pending.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
                <div>
                  <span className="font-medium">{r.team.name}</span>
                  <span className="text-muted-foreground ml-2">{r.topic}</span>
                </div>
                <Button
                  size="sm"
                  disabled={isPending}
                  onClick={() => {
                    startTransition(async () => {
                      await claimMentorRequest(r.id);
                      router.refresh();
                    });
                  }}
                >
                  Claim
                </Button>
              </div>
            ))}
            {inProgress.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
                <div>
                  <span className="font-medium">{r.team.name}</span>
                  <span className="text-muted-foreground ml-2">{r.topic}</span>
                  <Badge variant="default" className="ml-2 text-xs">In Progress</Badge>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => {
                    startTransition(async () => {
                      await completeMentorRequest(r.id);
                      router.refresh();
                    });
                  }}
                >
                  Done
                </Button>
              </div>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
