"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  createAnnouncement,
  deleteAnnouncement,
  togglePin,
} from "@/lib/actions/announcements";

type AnnouncementData = {
  id: string;
  body: string;
  urgent: boolean;
  pinned: boolean;
  createdAt: string;
  author: { name: string | null };
};

export function AnnouncementManager({
  eventId,
  announcements,
}: {
  eventId: string;
  announcements: AnnouncementData[];
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [body, setBody] = useState("");
  const [urgent, setUrgent] = useState(false);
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

  const pinned = announcements.filter((a) => a.pinned);
  const unpinned = announcements.filter((a) => !a.pinned);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Announcements ({announcements.length})</CardTitle>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            New Announcement
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {showCreate && (
          <div className="rounded border p-4 space-y-3">
            <Textarea
              placeholder="Write your announcement..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={3}
            />
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={urgent}
                  onChange={(e) => setUrgent(e.target.checked)}
                />
                Mark as urgent
              </label>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={isPending || !body.trim()}
                onClick={() => {
                  handleAction(() => createAnnouncement(eventId, { body, urgent }));
                  setBody("");
                  setUrgent(false);
                  setShowCreate(false);
                }}
              >
                Post
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {announcements.length === 0 && !showCreate ? (
          <p className="text-sm text-muted-foreground py-2 text-center">
            No announcements yet.
          </p>
        ) : (
          <>
            {[...pinned, ...unpinned].map((a) => (
              <div
                key={a.id}
                className={`rounded border px-4 py-3 space-y-1 ${a.urgent ? "border-destructive bg-destructive/5" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      {a.pinned && <Badge variant="secondary" className="text-xs">Pinned</Badge>}
                      {a.urgent && <Badge variant="destructive" className="text-xs">Urgent</Badge>}
                      <span className="text-xs text-muted-foreground">
                        {a.author.name} · {new Date(a.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap">{a.body}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      disabled={isPending}
                      onClick={() => handleAction(() => togglePin(a.id))}
                    >
                      {a.pinned ? "Unpin" : "Pin"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-destructive"
                      disabled={isPending}
                      onClick={() => handleAction(() => deleteAnnouncement(a.id))}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
