import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { ensureDbUser, getUser } from "@/lib/auth";
import { listOrganizationsForActor } from "@/lib/queries/organizations";
import {
  listPublicSponsorDirectory,
  listSeekingSponsorEvents,
} from "@/lib/queries/sponsors";
import { SponsorDirectoryView } from "@/components/sponsors/sponsor-directory-view";

export const metadata: Metadata = {
  title: "Sponsors",
  description:
    "Discover opt-in sponsor organizations and public events seeking sponsors on Panelist.",
};

async function SponsorsContent({ q }: { q?: string }) {
  await connection();
  const [user, publicSponsors, seekingEvents] = await Promise.all([
    getUser(),
    listPublicSponsorDirectory(q),
    listSeekingSponsorEvents(q),
  ]);

  let userOrganizations: Array<{ id: string; name: string; domain: string | null }> = [];
  let defaultContact = "";

  if (user) {
    const dbUser = await ensureDbUser(user);
    defaultContact = dbUser.email;
    const orgs = await listOrganizationsForActor({
      id: dbUser.id,
      isAdmin: dbUser.isAdmin,
    });
    userOrganizations = orgs.map((org) => ({
      id: org.id,
      name: org.name,
      domain: org.domain,
    }));
  }

  return (
    <SponsorDirectoryView
      publicSponsors={publicSponsors}
      seekingEvents={seekingEvents.map((event) => ({
        id: event.id,
        name: event.name,
        slug: event.slug,
        type: event.type,
        status: event.status,
        startsAt: event.startsAt?.toISOString() ?? null,
        endsAt: event.endsAt?.toISOString() ?? null,
        location: event.location,
        isOnline: event.isOnline,
        topics: event.topics,
        confirmedSponsorCount: event._count.sponsors,
      }))}
      userOrganizations={userOrganizations}
      isAuthenticated={Boolean(user)}
      defaultContact={defaultContact}
      initialQuery={q ?? ""}
    />
  );
}

export default async function SponsorsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Sponsors</h1>
        <p className="text-muted-foreground">
          Connect event organizers with opt-in sponsor organizations. All sponsorship
          agreements and prize fulfillment stay outside Panelist.
        </p>
      </div>
      <Suspense
        key={q ?? ""}
        fallback={
          <div className="py-8 text-center text-muted-foreground">
            Loading sponsors directory...
          </div>
        }
      >
        <SponsorsContent q={q} />
      </Suspense>
    </div>
  );
}
