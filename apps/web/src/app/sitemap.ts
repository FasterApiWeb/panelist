import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { prisma } from "@panelist/db";
import { PUBLIC_EVENT_DIRECTORY_WHERE } from "@/lib/visibility";
import { appUrl } from "@/lib/site-url";

const STATIC_PATHS = ["/", "/events", "/sponsors", "/about", "/contact", "/privacy", "/terms"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Built per request so `next build` needs no database.
  await connection();
  const base = appUrl();
  const events = await prisma.event.findMany({
    where: PUBLIC_EVENT_DIRECTORY_WHERE,
    select: { slug: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
  return [
    ...STATIC_PATHS.map((path) => ({ url: `${base}${path}` })),
    ...events.map((event) => ({
      url: `${base}/events/${event.slug}`,
      lastModified: event.updatedAt,
    })),
  ];
}
