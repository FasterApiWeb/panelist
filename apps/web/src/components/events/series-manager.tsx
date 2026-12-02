"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  createSeries,
  updateSeries,
  deleteSeries,
  addEventToSeries,
  removeEventFromSeries,
} from "@/lib/actions/series";

type SeriesData = {
  id: string;
  name: string;
  events: {
    id: string;
    name: string;
    slug: string;
    status: string;
    startsAt: string | null;
  }[];
};

type UnlinkedEvent = {
  id: string;
  name: string;
  slug: string;
};

export function SeriesManager({
  series,
  unlinkedEvents,
}: {
  series: SeriesData[];
  unlinkedEvents: UnlinkedEvent[];
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [addingToId, setAddingToId] = useState<string | null>(null);
  const router = useRouter();

  function handleCreate() {
    if (!newName.trim()) return;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await createSeries(newName.trim());
      if (result.error) setError(result.error);
      else {
        setMessage("Series created");
        setNewName("");
        router.refresh();
      }
    });
  }

  function handleUpdate(id: string) {
    if (!editName.trim()) return;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await updateSeries(id, editName.trim());
      if (result.error) setError(result.error);
      else {
        setMessage("Series updated");
        setEditingId(null);
        router.refresh();
      }
    });
  }

  function handleDelete(id: string) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await deleteSeries(id);
      if (result.error) setError(result.error);
      else {
        setMessage("Series deleted");
        router.refresh();
      }
    });
  }

  function handleAddEvent(eventId: string, seriesId: string) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await addEventToSeries(eventId, seriesId);
      if (result.error) setError(result.error);
      else {
        setMessage("Event added to series");
        setAddingToId(null);
        router.refresh();
      }
    });
  }

  function handleRemoveEvent(eventId: string) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await removeEventFromSeries(eventId);
      if (result.error) setError(result.error);
      else {
        setMessage("Event removed from series");
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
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
          <CardTitle>Create Series</CardTitle>
          <CardDescription>Group related events into a series</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Input
              placeholder="Series name (e.g. HackFest 2026)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreate();
              }}
            />
            <Button disabled={isPending || !newName.trim()} onClick={handleCreate}>
              Create
            </Button>
          </div>
        </CardContent>
      </Card>

      {series.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">
          No event series yet. Create one above to group related events.
        </p>
      ) : (
        series.map((s) => (
          <Card key={s.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                {editingId === s.id ? (
                  <div className="flex items-center gap-2 flex-1">
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleUpdate(s.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                    />
                    <Button size="sm" disabled={isPending} onClick={() => handleUpdate(s.id)}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <>
                    <div>
                      <CardTitle>{s.name}</CardTitle>
                      <CardDescription>{s.events.length} event{s.events.length !== 1 ? "s" : ""}</CardDescription>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingId(s.id);
                          setEditName(s.name);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        disabled={isPending}
                        onClick={() => handleDelete(s.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {s.events.length > 0 && (
                <div className="space-y-2">
                  {s.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <a href={`/events/${ev.slug}`} className="font-medium hover:underline">
                          {ev.name}
                        </a>
                        <Badge variant="outline" className="capitalize text-xs">
                          {ev.status.replace("_", " ")}
                        </Badge>
                        {ev.startsAt && (
                          <span className="text-xs text-muted-foreground">
                            {new Date(ev.startsAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive text-xs"
                        disabled={isPending}
                        onClick={() => handleRemoveEvent(ev.id)}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {addingToId === s.id ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium">Select an event to add:</p>
                  {unlinkedEvents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      All your events are already in a series.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {unlinkedEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-center justify-between rounded border px-3 py-2 text-sm"
                        >
                          <span>{ev.name}</span>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => handleAddEvent(ev.id, s.id)}
                          >
                            Add
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setAddingToId(null)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAddingToId(s.id)}
                >
                  Add Event
                </Button>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
