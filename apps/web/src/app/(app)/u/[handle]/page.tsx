import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@panelist/db";
import { PUBLIC_EVENT_DIRECTORY_WHERE, safeHref } from "@/lib/visibility";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export const metadata: Metadata = {
  title: "Profile",
};

async function ProfileContent({ params }: { params: Promise<{ handle: string }> }) {
  await connection();
  const { handle } = await params;

  const user = await prisma.user.findUnique({
    where: { handle },
    include: {
      profile: true,
      certificates: {
        where: { revokedAt: null, event: PUBLIC_EVENT_DIRECTORY_WHERE },
        include: { event: { select: { name: true, slug: true } } },
        orderBy: { issuedAt: "desc" },
        take: 10,
      },
      eventRoles: {
        where: { status: "accepted", event: PUBLIC_EVENT_DIRECTORY_WHERE },
        include: { event: { select: { name: true, slug: true, type: true } } },
        orderBy: { appliedAt: "desc" },
        take: 20,
      },
    },
  });

  if (!user) notFound();
  if (user.profile?.visibility === "private") notFound();

  const rawLinks = (user.profile?.links as Record<string, string>) ?? {};
  const safeLinks = Object.entries(rawLinks)
    .map(([label, url]) => [label, safeHref(url)] as const)
    .filter((entry): entry is readonly [string, string] => entry[1] !== null);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-start gap-4">
        <Avatar className="h-16 w-16">
          <AvatarFallback className="text-xl">
            {(user.displayName || user.name || user.handle || "?").charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {user.displayName || user.name || user.handle}
          </h1>
          {user.handle && (
            <p className="text-muted-foreground">@{user.handle}</p>
          )}
          {user.profile?.headline && (
            <p className="text-sm">{user.profile.headline}</p>
          )}
          {user.city && (
            <p className="text-sm text-muted-foreground">{user.city}</p>
          )}
        </div>
      </div>

      {user.profile?.bio && (
        <Card>
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap text-sm">{user.profile.bio}</p>
          </CardContent>
        </Card>
      )}

      {user.profile?.skills && user.profile.skills.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Skills</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {user.profile.skills.map((skill) => (
                <Badge key={skill} variant="secondary">{skill}</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {safeLinks.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Links</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {safeLinks.map(([label, url]) => (
              <div key={label}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-primary underline underline-offset-4"
                >
                  {label}
                </a>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {user.eventRoles.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Events</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {user.eventRoles.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
                  <span>{r.event.name}</span>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize text-xs">
                      {r.role.replace("_", " ")}
                    </Badge>
                    <Badge variant="secondary" className="capitalize text-xs">
                      {r.event.type}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {user.certificates.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Certificates</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {user.certificates.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded border px-3 py-2 text-sm">
                  <span>{c.event.name}</span>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="capitalize text-xs">{c.kind}</Badge>
                    {c.place && <Badge variant="default" className="text-xs">#{c.place}</Badge>}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function ProfilePage(props: {
  params: Promise<{ handle: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto py-8 text-center text-muted-foreground">
          Loading profile...
        </div>
      }
    >
      <ProfileContent params={props.params} />
    </Suspense>
  );
}
