"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { safeHref } from "@/components/url-safety";
import { WinnerContactConsent } from "@/components/sponsors/winner-contact-consent";
import { createSubmission, updateSubmission } from "@/lib/actions/submissions";

type TrackOption = { id: string; name: string };

type ExistingSubmission = {
  id: string;
  title: string;
  description: string | null;
  repoUrl: string | null;
  demoUrl: string | null;
  videoUrl: string | null;
  stage: string;
  isLate: boolean;
  submittedAt: Date | null;
  consentFlags?: unknown;
};

export function SubmissionForm({
  eventId,
  tracks,
  submission,
  editable,
}: {
  eventId: string;
  tracks: TrackOption[];
  submission: ExistingSubmission | null;
  editable: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [editing, setEditing] = useState(false);
  const [selectedTracks, setSelectedTracks] = useState<string[]>(
    tracks.length === 1 ? [tracks[0].id] : []
  );
  const router = useRouter();

  if (success) {
    return (
      <Card>
        <CardContent className="py-6 text-center">
          <p className="text-green-600 font-medium">
            {submission ? "Submission updated!" : "Submission received!"}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (submission && !editing) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Your Submission</CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="capitalize">{submission.stage}</Badge>
              {submission.isLate && <Badge variant="destructive">Late</Badge>}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <p className="font-medium">{submission.title}</p>
            {submission.description && (
              <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">
                {submission.description}
              </p>
            )}
          </div>
          {(() => {
            const repoHref = safeHref(submission.repoUrl);
            const demoHref = safeHref(submission.demoUrl);
            const videoHref = safeHref(submission.videoUrl);
            if (!repoHref && !demoHref && !videoHref) return null;
            return (
              <div className="flex flex-wrap gap-4 text-sm">
                {repoHref && (
                  <a href={repoHref} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
                    Repository
                  </a>
                )}
                {demoHref && (
                  <a href={demoHref} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
                    Demo
                  </a>
                )}
                {videoHref && (
                  <a href={videoHref} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
                    Video
                  </a>
                )}
              </div>
            );
          })()}
          {editable && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              Edit Submission
            </Button>
          )}
          <div className="border-t pt-4">
            <WinnerContactConsent
              submissionId={submission.id}
              initialConsentFlags={submission.consentFlags}
            />
          </div>
        </CardContent>
      </Card>
    );
  }

  function handleSubmit(formData: FormData) {
    if (!submission) {
      selectedTracks.forEach((id) => formData.append("trackIds", id));
    }
    setError(null);
    startTransition(async () => {
      const result = submission
        ? await updateSubmission(submission.id, formData)
        : await createSubmission(eventId, formData);
      if (result.error) setError(result.error);
      else {
        setSuccess(true);
        setEditing(false);
        router.refresh();
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{submission ? "Edit Submission" : "Submit Your Project"}</CardTitle>
        <CardDescription>
          {submission ? "Update your project details" : "Fill in your project details"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="subTitle">Project Title</Label>
            <Input
              id="subTitle"
              name="title"
              required
              placeholder="My Awesome Project"
              defaultValue={submission?.title ?? ""}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="subDesc">Description</Label>
            <Textarea
              id="subDesc"
              name="description"
              rows={3}
              placeholder="What does your project do?"
              defaultValue={submission?.description ?? ""}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="repoUrl">Repo URL</Label>
              <Input
                id="repoUrl"
                name="repoUrl"
                type="url"
                placeholder="https://github.com/..."
                defaultValue={submission?.repoUrl ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="demoUrl">Demo URL</Label>
              <Input
                id="demoUrl"
                name="demoUrl"
                type="url"
                placeholder="https://..."
                defaultValue={submission?.demoUrl ?? ""}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="videoUrl">Video URL</Label>
              <Input
                id="videoUrl"
                name="videoUrl"
                type="url"
                placeholder="https://youtube.com/..."
                defaultValue={submission?.videoUrl ?? ""}
              />
            </div>
          </div>

          {!submission && tracks.length > 1 && (
            <div className="space-y-2">
              <Label>Tracks</Label>
              <div className="flex flex-wrap gap-2">
                {tracks.map((track) => (
                  <label
                    key={track.id}
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm cursor-pointer transition-colors ${
                      selectedTracks.includes(track.id)
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-input hover:bg-accent"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={selectedTracks.includes(track.id)}
                      onChange={(e) => {
                        setSelectedTracks((prev) =>
                          e.target.checked
                            ? [...prev, track.id]
                            : prev.filter((id) => id !== track.id)
                        );
                      }}
                    />
                    {track.name}
                  </label>
                ))}
              </div>
            </div>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={isPending || (!submission && selectedTracks.length === 0)}
            >
              {isPending
                ? "Saving..."
                : submission
                  ? "Update Submission"
                  : "Submit Project"}
            </Button>
            {submission && (
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
