import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@panelist/db";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NotificationList } from "@/components/notifications/notification-list";

export const metadata: Metadata = {
  title: "Notifications",
  description: "View your notifications for event updates, announcements, and activity.",
};

async function NotificationsContent() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const notifications = await prisma.notification.findMany({
    where: { userId: dbUser.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
      <NotificationList
        notifications={notifications.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          link: n.link,
          readAt: n.readAt?.toISOString() ?? null,
          createdAt: n.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto py-8 text-center text-muted-foreground">
          Loading notifications...
        </div>
      }
    >
      <NotificationsContent />
    </Suspense>
  );
}
