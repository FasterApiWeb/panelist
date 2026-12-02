"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { markAsRead, markAllAsRead } from "@/lib/actions/notifications";

type NotificationData = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export function NotificationList({
  notifications,
}: {
  notifications: NotificationData[];
}) {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="space-y-3">
      {unreadCount > 0 && (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => {
              startTransition(async () => {
                await markAllAsRead();
                router.refresh();
              });
            }}
          >
            Mark all read
          </Button>
        </div>
      )}

      {notifications.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            No notifications yet.
          </CardContent>
        </Card>
      ) : (
        notifications.map((n) => (
          <div
            key={n.id}
            className={`rounded border px-4 py-3 ${!n.readAt ? "bg-primary/5 border-primary/20" : ""}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  {!n.readAt && (
                    <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                  )}
                  <span className="font-medium text-sm">{n.title}</span>
                </div>
                {n.body && (
                  <p className="text-sm text-muted-foreground">{n.body}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {new Date(n.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {n.link && (
                  <Button variant="ghost" size="sm" className="text-xs" render={<Link href={n.link} />}>
                    View
                  </Button>
                )}
                {!n.readAt && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs"
                    disabled={isPending}
                    onClick={() => {
                      startTransition(async () => {
                        await markAsRead(n.id);
                        router.refresh();
                      });
                    }}
                  >
                    Read
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
