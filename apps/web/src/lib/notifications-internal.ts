import { prisma } from "@panelist/db";

/** Internal only. Not a server action: callers must authorize before notifying. */
export async function sendNotification(params: {
  userId: string;
  eventId?: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
}) {
  return prisma.notification.create({ data: params });
}
