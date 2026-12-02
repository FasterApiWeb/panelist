"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createTimer,
  pauseTimer,
  resumeTimer,
  deleteTimer,
} from "@/lib/actions/timers";

type TimerData = {
  id: string;
  name: string;
  endsAt: string;
  pausedAt: string | null;
  graceMinutes: number;
};

export function TimerManager({
  eventId,
  timers,
}: {
  eventId: string;
  timers: TimerData[];
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function handleAction(action: () => Promise<{ error?: string; success?: boolean }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Timers ({timers.length})</CardTitle>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            Add Timer
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {showCreate && (
          <CreateTimerForm
            eventId={eventId}
            isPending={isPending}
            onSubmit={(data) => {
              handleAction(() => createTimer(eventId, data));
              setShowCreate(false);
            }}
            onCancel={() => setShowCreate(false)}
          />
        )}

        {timers.length === 0 && !showCreate ? (
          <p className="text-sm text-muted-foreground py-2 text-center">
            No timers set.
          </p>
        ) : (
          timers.map((timer) => (
            <TimerRow
              key={timer.id}
              timer={timer}
              isPending={isPending}
              onPause={() => handleAction(() => pauseTimer(timer.id))}
              onResume={() => handleAction(() => resumeTimer(timer.id))}
              onDelete={() => handleAction(() => deleteTimer(timer.id))}
            />
          ))
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

function CreateTimerForm({
  eventId,
  isPending,
  onSubmit,
  onCancel,
}: {
  eventId: string;
  isPending: boolean;
  onSubmit: (data: { name: string; durationMinutes: number; graceMinutes: number }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("Main");
  const [hours, setHours] = useState(1);
  const [minutes, setMinutes] = useState(0);
  const [grace, setGrace] = useState(15);

  return (
    <div className="rounded border p-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="timerName">Name</Label>
          <Input
            id="timerName"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Hacking Time"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Duration</Label>
          <div className="flex gap-2">
            <Input
              type="number"
              min={0}
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              placeholder="hrs"
              className="w-20"
            />
            <span className="self-center text-sm text-muted-foreground">h</span>
            <Input
              type="number"
              min={0}
              max={59}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              placeholder="min"
              className="w-20"
            />
            <span className="self-center text-sm text-muted-foreground">m</span>
          </div>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="graceMin">Grace period (minutes)</Label>
        <Input
          id="graceMin"
          type="number"
          min={0}
          value={grace}
          onChange={(e) => setGrace(Number(e.target.value))}
          className="w-32"
        />
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={isPending || (hours === 0 && minutes === 0)}
          onClick={() =>
            onSubmit({
              name,
              durationMinutes: hours * 60 + minutes,
              graceMinutes: grace,
            })
          }
        >
          Start Timer
        </Button>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function TimerRow({
  timer,
  isPending,
  onPause,
  onResume,
  onDelete,
}: {
  timer: TimerData;
  isPending: boolean;
  onPause: () => void;
  onResume: () => void;
  onDelete: () => void;
}) {
  const [remaining, setRemaining] = useState("");
  const endsAt = new Date(timer.endsAt).getTime();
  const isPaused = !!timer.pausedAt;
  const isExpired = !isPaused && Date.now() > endsAt;

  useEffect(() => {
    function update() {
      if (isPaused) {
        const pausedTime = new Date(timer.pausedAt!).getTime();
        const diff = endsAt - pausedTime;
        setRemaining(formatDuration(diff));
        return;
      }
      const diff = endsAt - Date.now();
      if (diff <= 0) {
        setRemaining("Expired");
        return;
      }
      setRemaining(formatDuration(diff));
    }
    update();
    if (!isPaused && !isExpired) {
      const interval = setInterval(update, 1000);
      return () => clearInterval(interval);
    }
  }, [endsAt, isPaused, isExpired, timer.pausedAt]);

  return (
    <div className="flex items-center justify-between rounded border px-4 py-3">
      <div className="space-y-0.5">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">{timer.name}</span>
          {isPaused && <Badge variant="secondary">Paused</Badge>}
          {isExpired && <Badge variant="destructive">Expired</Badge>}
        </div>
        <p className="text-lg font-mono tabular-nums">{remaining}</p>
        {timer.graceMinutes > 0 && (
          <p className="text-xs text-muted-foreground">
            +{timer.graceMinutes}m grace
          </p>
        )}
      </div>
      <div className="flex gap-1">
        {!isExpired && (
          isPaused ? (
            <Button size="sm" disabled={isPending} onClick={onResume}>
              Resume
            </Button>
          ) : (
            <Button size="sm" variant="outline" disabled={isPending} onClick={onPause}>
              Pause
            </Button>
          )
        )}
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          disabled={isPending}
          onClick={onDelete}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

function formatDuration(ms: number): string {
  if (ms <= 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
