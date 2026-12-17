import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser, ensureDbUser } from "@/lib/auth";
import { prisma } from "@panelist/db";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProfileForm } from "@/components/settings/profile-form";
import { ConnectedAccounts } from "@/components/settings/connected-accounts";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your Panelist profile, account settings, and notification preferences.",
};

async function SettingsContent() {
  const authUser = await requireUser();
  await ensureDbUser(authUser);

  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    include: {
      profile: true,
      authIdentities: {
        select: {
          id: true,
          provider: true,
          providerUid: true,
          email: true,
          verified: true,
          createdAt: true,
        },
      },
    },
  });

  if (!user) {
    return (
      <div className="py-8 text-center text-muted-foreground">
        User not found. Please sign out and sign in again.
      </div>
    );
  }

  const links = (user.profile?.links as Record<string, string>) ?? {};

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Manage your profile and connected accounts
        </p>
      </div>

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="accounts">Connected Accounts</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="pt-4">
          <ProfileForm
            user={{
              name: user.name ?? "",
              displayName: user.displayName ?? "",
              handle: user.handle ?? "",
              email: user.email,
              city: user.city ?? "",
              headline: user.profile?.headline ?? "",
              bio: user.profile?.bio ?? "",
              skills: user.profile?.skills?.join(", ") ?? "",
              links: {
                website: links.website ?? "",
                linkedin: links.linkedin ?? "",
                github: links.github ?? "",
                twitter: links.twitter ?? "",
                orcid: links.orcid ?? "",
              },
            }}
          />
        </TabsContent>

        <TabsContent value="accounts" className="pt-4">
          <ConnectedAccounts
            identities={user.authIdentities.map((i) => ({
              ...i,
              createdAt: i.createdAt.toISOString(),
            }))}
            userEmail={user.email}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-2xl mx-auto py-8 text-center text-muted-foreground">
          Loading settings...
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
