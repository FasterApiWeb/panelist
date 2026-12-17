"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createTrack, deleteTrack, addCriterion, deleteCriterion } from "@/lib/actions/tracks";

type Criterion = {
  id: string;
  name: string;
  weight: number;
  min: number;
  max: number;
  description: string | null;
  isPrimary: boolean;
};

type Track = {
  id: string;
  name: string;
  prize: string | null;
  sponsorId?: string | null;
  rubricId: string | null;
  rubric: { id: string; lockedAt: Date | null; criteria: Criterion[] } | null;
};

export type ConfirmedTrackSponsorOption = {
  id: string;
  name: string;
  tier: string;
};

export function TrackManager({
  eventId,
  tracks,
  editable,
  confirmedSponsors = [],
}: {
  eventId: string;
  tracks: Track[];
  editable: boolean;
  confirmedSponsors?: ConfirmedTrackSponsorOption[];
}) {
  const [showAddTrack, setShowAddTrack] = useState(false);
  const [selectedSponsorId, setSelectedSponsorId] = useState<string>("none");
  const [expandedTrack, setExpandedTrack] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const sponsorMap = new Map(confirmedSponsors.map((s) => [s.id, s]));

  function handleCreateTrack(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createTrack(eventId, formData);
      if (result.error) setError(result.error);
      else {
        setShowAddTrack(false);
        setSelectedSponsorId("none");
        router.refresh();
      }
    });
  }

  function handleDeleteTrack(trackId: string) {
    startTransition(async () => {
      await deleteTrack(trackId);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {tracks.map((track) => {
        const linkedSponsor = track.sponsorId ? sponsorMap.get(track.sponsorId) : undefined;
        return (
        <Card key={track.id}>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-base">{track.name}</CardTitle>
                {linkedSponsor && (
                  <Badge variant="outline" className="text-xs">
                    Sponsor: {linkedSponsor.name}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                {track.prize && (
                  <span className="text-sm text-muted-foreground">
                    Prize: {track.prize}
                  </span>
                )}
                {editable && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setExpandedTrack(
                          expandedTrack === track.id ? null : track.id
                        )
                      }
                    >
                      {expandedTrack === track.id ? "Collapse" : "Rubric"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() => handleDeleteTrack(track.id)}
                      disabled={isPending}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </div>
            </div>
          </CardHeader>

          {(expandedTrack === track.id || !editable) && track.rubric && (
            <CardContent className="space-y-3">
              {track.rubric.criteria.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No criteria defined yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {track.rubric.criteria.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                    >
                      <div>
                        <span className="font-medium">{c.name}</span>
                        {c.isPrimary && (
                          <span className="ml-2 text-xs text-primary">
                            (Primary)
                          </span>
                        )}
                        {c.description && (
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {c.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-muted-foreground">
                          {c.weight}% · {c.min}–{c.max}
                        </span>
                        {editable && !track.rubric!.lockedAt && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive h-7 px-2"
                            aria-label={`Delete criterion ${c.name}`}
                            onClick={() => {
                              startTransition(async () => {
                                await deleteCriterion(c.id);
                                router.refresh();
                              });
                            }}
                            disabled={isPending}
                          >
                            <span aria-hidden="true">×</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {editable && track.rubric && !track.rubric.lockedAt && (
                <AddCriterionForm
                  rubricId={track.rubric.id}
                  disabled={isPending}
                />
              )}
            </CardContent>
          )}
        </Card>
        );
      })}

      {editable && (
        <>
          {showAddTrack ? (
            <Card>
              <CardContent className="pt-6">
                <form action={handleCreateTrack} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="trackName">Track Name</Label>
                      <Input id="trackName" name="name" required placeholder="Main Track" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="trackPrize">Prize (optional)</Label>
                      <Input id="trackPrize" name="prize" placeholder="Award recognition or credits" />
                    </div>
                  </div>
                  {confirmedSponsors.length > 0 && (
                    <div className="space-y-1.5">
                      <Label htmlFor="trackSponsor">Linked Sponsor (optional)</Label>
                      <input
                        type="hidden"
                        name="sponsorId"
                        value={selectedSponsorId === "none" ? "" : selectedSponsorId}
                      />
                      <Select
                        value={selectedSponsorId}
                        onValueChange={(value) => {
                          if (value) setSelectedSponsorId(value);
                        }}
                      >
                        <SelectTrigger id="trackSponsor" className="w-full sm:w-72">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none" label="None (General track)">
                            None (General track)
                          </SelectItem>
                          {confirmedSponsors.map((s) => (
                            <SelectItem
                              key={s.id}
                              value={s.id}
                              label={`${s.name} (${s.tier})`}
                            >
                              {s.name} ({s.tier})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        Sponsor reps assigned as judges can only score tracks linked to their confirmed sponsor.
                      </p>
                    </div>
                  )}
                  {error && <p className="text-sm text-destructive">{error}</p>}
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={isPending}>
                      Add Track
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShowAddTrack(false);
                        setSelectedSponsorId("none");
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : (
            <Button variant="outline" onClick={() => setShowAddTrack(true)}>
              + Add Track
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function AddCriterionForm({
  rubricId,
  disabled,
}: {
  rubricId: string;
  disabled: boolean;
}) {
  const [show, setShow] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  if (!show) {
    return (
      <Button variant="outline" size="sm" onClick={() => setShow(true)}>
        + Add Criterion
      </Button>
    );
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setError(null);
    startTransition(async () => {
      const result = await addCriterion(rubricId, {
        name: fd.get("name") as string,
        weight: parseInt(fd.get("weight") as string, 10),
        min: parseInt(fd.get("min") as string, 10) || 1,
        max: parseInt(fd.get("max") as string, 10) || 10,
        description: (fd.get("description") as string) || undefined,
        isPrimary: fd.get("isPrimary") === "on",
      });
      if (result.error) setError(result.error);
      else {
        form.reset();
        setShow(false);
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2 rounded border p-3 bg-muted/30">
      <div className="grid gap-2 sm:grid-cols-4">
        <Input name="name" placeholder="Criterion name" required />
        <Input name="weight" type="number" placeholder="Weight %" min={1} max={100} required />
        <Input name="min" type="number" placeholder="Min (1)" defaultValue={1} />
        <Input name="max" type="number" placeholder="Max (10)" defaultValue={10} />
      </div>
      <Input name="description" placeholder="Description (optional)" />
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isPrimary" />
          Primary (tie-break)
        </label>
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={isPending || disabled}>
            Add
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setShow(false)}>
            Cancel
          </Button>
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
