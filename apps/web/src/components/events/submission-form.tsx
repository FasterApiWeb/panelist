"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { createSubmission } from "@/lib/actions/submissions";

type TrackOption = { id: string; name: string };

export function SubmissionForm({
  eventId,
  tracks,
  hasSubmission,
}: {
  eventId: string;
  tracks: TrackOption[];
  hasSubmission: boolean;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [selectedTracks, setSelectedTracks] = useState<string[]>(
    tracks.length === 1 ? [tracks[0].id] : []
  );
  const router = useRouter();

  if (hasSubmission) {
    return (
      <Card>
        <CardContent className="py-6 text-center text-sm text-muted-foreground">
          Your team has already submitted a project.
        </CardContent>
      </Card>
    );
  }

  if (success) {
    return (
      <Card>
        <CardContent className="py-6 text-center">
          <p className="text-green-600 font-medium">Submission received!</p>
        </CardContent>
      </Card>
    );
  }

  function handleSubmit(formData: FormData) {
    selectedTracks.forEach((id) => formData.append("trackIds", id));
    setError(null);
    startTransition(async () => {
      const result = await createSubmission(eventId, formData);
      if (result.error) setError(result.error);
      else {
        setSuccess(true);
        router.refresh();
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Submit Your Project</CardTitle>
        <CardDescription>Fill in your project details</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="subTitle">Project Title</Label>
            <Input id="subTitle" name="title" required placeholder="My Awesome Project" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="subDesc">Description</Label>
            <Textarea id="subDesc" name="description" rows={3} placeholder="What does your project do?" />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="repoUrl">Repo URL</Label>
              <Input id="repoUrl" name="repoUrl" type="url" placeholder="https://github.com/..." />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="demoUrl">Demo URL</Label>
              <Input id="demoUrl" name="demoUrl" type="url" placeholder="https://..." />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="videoUrl">Video URL</Label>
              <Input id="videoUrl" name="videoUrl" type="url" placeholder="https://youtube.com/..." />
            </div>
          </div>

          {tracks.length > 1 && (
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

          <Button type="submit" disabled={isPending || selectedTracks.length === 0}>
            {isPending ? "Submitting..." : "Submit Project"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
