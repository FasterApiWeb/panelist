"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateTalkStatus, scheduleTalk, deleteTalk } from "@/lib/actions/talks";

type TalkData = {
  id: string;
  title: string;
  abstract: string | null;
  format: string;
  status: string;
  room: string | null;
  startsAt: string | null;
  speakers: { name: string | null }[];
};

const statusColors: Record<string, string> = {
  submitted: "outline",
  accepted: "default",
  rejected: "destructive",
  waitlisted: "secondary",
  confirmed: "default",
};

export function TalkManager({
  eventId,
  talks,
}: {
  eventId: string;
  talks: TalkData[];
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scheduleRoom, setScheduleRoom] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const router = useRouter();

  function handleStatusChange(talkId: string, status: string) {
    setError(null);
    startTransition(async () => {
      const result = await updateTalkStatus(talkId, status);
      if (result.error) setError(result.error);
      else router.refresh();
    });
  }

  function handleSchedule(talkId: string) {
    setError(null);
    startTransition(async () => {
      const result = await scheduleTalk(talkId, {
        room: scheduleRoom || undefined,
        startsAt: scheduleTime || undefined,
      });
      if (result.error) setError(result.error);
      else {
        setEditingId(null);
        setScheduleRoom("");
        setScheduleTime("");
        router.refresh();
      }
    });
  }

  const submitted = talks.filter((t) => t.status === "submitted");
  const accepted = talks.filter((t) => ["accepted", "confirmed"].includes(t.status));
  const rejected = talks.filter((t) => t.status === "rejected");
  const waitlisted = talks.filter((t) => t.status === "waitlisted");

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Call for Papers ({talks.length})</CardTitle>
          <CardDescription>Manage talk submissions and schedule</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {talks.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No talk submissions yet.
            </p>
          ) : (
            <>
              {submitted.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    Pending Review ({submitted.length})
                  </h3>
                  {submitted.map((talk) => (
                    <TalkRow
                      key={talk.id}
                      talk={talk}
                      onStatusChange={handleStatusChange}
                      onEdit={(id) => {
                        setEditingId(id);
                        setScheduleRoom(talk.room ?? "");
                        setScheduleTime(talk.startsAt ?? "");
                      }}
                      onDelete={(id) => {
                        startTransition(async () => {
                          await deleteTalk(id);
                          router.refresh();
                        });
                      }}
                      isEditing={editingId === talk.id}
                      scheduleRoom={scheduleRoom}
                      scheduleTime={scheduleTime}
                      onScheduleRoomChange={setScheduleRoom}
                      onScheduleTimeChange={setScheduleTime}
                      onScheduleSave={() => handleSchedule(talk.id)}
                      onScheduleCancel={() => setEditingId(null)}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}

              {accepted.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    Accepted ({accepted.length})
                  </h3>
                  {accepted.map((talk) => (
                    <TalkRow
                      key={talk.id}
                      talk={talk}
                      onStatusChange={handleStatusChange}
                      onEdit={(id) => {
                        setEditingId(id);
                        setScheduleRoom(talk.room ?? "");
                        setScheduleTime(talk.startsAt ?? "");
                      }}
                      onDelete={(id) => {
                        startTransition(async () => {
                          await deleteTalk(id);
                          router.refresh();
                        });
                      }}
                      isEditing={editingId === talk.id}
                      scheduleRoom={scheduleRoom}
                      scheduleTime={scheduleTime}
                      onScheduleRoomChange={setScheduleRoom}
                      onScheduleTimeChange={setScheduleTime}
                      onScheduleSave={() => handleSchedule(talk.id)}
                      onScheduleCancel={() => setEditingId(null)}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}

              {waitlisted.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    Waitlisted ({waitlisted.length})
                  </h3>
                  {waitlisted.map((talk) => (
                    <TalkRow
                      key={talk.id}
                      talk={talk}
                      onStatusChange={handleStatusChange}
                      onEdit={() => {}}
                      onDelete={(id) => {
                        startTransition(async () => {
                          await deleteTalk(id);
                          router.refresh();
                        });
                      }}
                      isEditing={false}
                      scheduleRoom=""
                      scheduleTime=""
                      onScheduleRoomChange={() => {}}
                      onScheduleTimeChange={() => {}}
                      onScheduleSave={() => {}}
                      onScheduleCancel={() => {}}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}

              {rejected.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-medium text-muted-foreground">
                    Rejected ({rejected.length})
                  </h3>
                  {rejected.map((talk) => (
                    <TalkRow
                      key={talk.id}
                      talk={talk}
                      onStatusChange={handleStatusChange}
                      onEdit={() => {}}
                      onDelete={(id) => {
                        startTransition(async () => {
                          await deleteTalk(id);
                          router.refresh();
                        });
                      }}
                      isEditing={false}
                      scheduleRoom=""
                      scheduleTime=""
                      onScheduleRoomChange={() => {}}
                      onScheduleTimeChange={() => {}}
                      onScheduleSave={() => {}}
                      onScheduleCancel={() => {}}
                      isPending={isPending}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function TalkRow({
  talk,
  onStatusChange,
  onEdit,
  onDelete,
  isEditing,
  scheduleRoom,
  scheduleTime,
  onScheduleRoomChange,
  onScheduleTimeChange,
  onScheduleSave,
  onScheduleCancel,
  isPending,
}: {
  talk: TalkData;
  onStatusChange: (id: string, status: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  isEditing: boolean;
  scheduleRoom: string;
  scheduleTime: string;
  onScheduleRoomChange: (v: string) => void;
  onScheduleTimeChange: (v: string) => void;
  onScheduleSave: () => void;
  onScheduleCancel: () => void;
  isPending: boolean;
}) {
  return (
    <div className="rounded border p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-medium">{talk.title}</span>
            <Badge variant={statusColors[talk.status] as "outline" | "default" | "destructive" | "secondary"} className="capitalize text-xs">
              {talk.status}
            </Badge>
            <Badge variant="outline" className="capitalize text-xs">
              {talk.format}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {talk.speakers.map((s) => s.name ?? "Unknown").join(", ")}
            {talk.room && ` · Room: ${talk.room}`}
            {talk.startsAt && ` · ${new Date(talk.startsAt).toLocaleString()}`}
          </p>
          {talk.abstract && (
            <p className="text-sm text-muted-foreground line-clamp-2">{talk.abstract}</p>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {talk.status === "submitted" && (
            <>
              <Button size="sm" disabled={isPending} onClick={() => onStatusChange(talk.id, "accepted")}>
                Accept
              </Button>
              <Button size="sm" variant="outline" disabled={isPending} onClick={() => onStatusChange(talk.id, "waitlisted")}>
                Waitlist
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive" disabled={isPending} onClick={() => onStatusChange(talk.id, "rejected")}>
                Reject
              </Button>
            </>
          )}
          {["accepted", "confirmed"].includes(talk.status) && (
            <Button size="sm" variant="outline" disabled={isPending} onClick={() => onEdit(talk.id)}>
              Schedule
            </Button>
          )}
          <Button size="sm" variant="ghost" className="text-destructive text-xs" disabled={isPending} onClick={() => onDelete(talk.id)}>
            Delete
          </Button>
        </div>
      </div>

      {isEditing && (
        <div className="flex items-end gap-2 pt-2 border-t">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Room</label>
            <Input
              value={scheduleRoom}
              onChange={(e) => onScheduleRoomChange(e.target.value)}
              placeholder="Room name"
              className="h-8"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Start Time</label>
            <Input
              type="datetime-local"
              value={scheduleTime}
              onChange={(e) => onScheduleTimeChange(e.target.value)}
              className="h-8"
            />
          </div>
          <Button size="sm" disabled={isPending} onClick={onScheduleSave}>
            Save
          </Button>
          <Button size="sm" variant="ghost" onClick={onScheduleCancel}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
