import type { Metadata } from "next";
import { Suspense } from "react";
import { ensureDbUser, requireUser } from "@/lib/auth";
import { listOrganizationsForActor } from "@/lib/queries/organizations";
import { OrgManager } from "@/components/events/org-manager";
import { OrgSponsorManager } from "@/components/sponsors/org-sponsor-manager";

export const metadata: Metadata = {
  title: "Organizations",
  description: "Manage your organizations and sponsorship activities on Panelist.",
};

async function OrganizationsContent() {
  const user = await requireUser();
  const dbUser = await ensureDbUser(user);

  const organizations = await listOrganizationsForActor({
    id: dbUser.id,
    isAdmin: dbUser.isAdmin,
  });

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Organizations</h1>
        <p className="text-muted-foreground">
          Manage companies and institutions for sponsorships
        </p>
      </div>
      <OrgManager organizations={organizations} />
      <OrgSponsorManager
        organizations={organizations.map((org) => ({
          id: org.id,
          ownerId: org.ownerId ?? null,
          name: org.name,
          domain: org.domain,
          verified: org.verified,
          publicSponsorProfileEnabled: org.publicSponsorProfileEnabled,
          sponsorSummary: org.sponsorSummary,
          members: org.members.map((m) => ({
            id: m.id,
            userId: m.userId,
            role: m.role,
            createdAt: m.createdAt.toISOString(),
            user: m.user,
          })),
          sponsorshipRequests: org.sponsorshipRequests.map((r) => ({
            id: r.id,
            eventId: r.eventId,
            direction: r.direction,
            tier: r.tier,
            status: r.status,
            message: r.message,
            createdAt: r.createdAt.toISOString(),
            event: r.event,
          })),
        }))}
        currentUser={{ id: dbUser.id, isAdmin: dbUser.isAdmin }}
      />
    </div>
  );
}

export default function OrganizationsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto py-8 text-center text-muted-foreground">
          Loading organizations...
        </div>
      }
    >
      <OrganizationsContent />
    </Suspense>
  );
}
