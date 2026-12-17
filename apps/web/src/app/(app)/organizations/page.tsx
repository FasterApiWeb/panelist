import type { Metadata } from "next";
import { Suspense } from "react";
import { ensureDbUser, requireUser } from "@/lib/auth";
import { listOrganizationsForActor } from "@/lib/queries/organizations";
import { OrgManager } from "@/components/events/org-manager";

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
