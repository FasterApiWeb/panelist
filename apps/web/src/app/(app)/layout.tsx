import { Suspense } from "react";
import { connection } from "next/server";
import { Header } from "@/components/layout/header";
import { RoleProvider } from "@/components/layout/role-provider";
import { getUser, ensureDbUser } from "@/lib/auth";
import { getActiveRole } from "@/lib/role-server";

async function AppShell({ children }: { children: React.ReactNode }) {
  await connection();
  const user = await getUser();
  const activeRole = await getActiveRole();

  let headerUser = null;
  let isAdmin = false;
  if (user) {
    const dbUser = await ensureDbUser(user);
    isAdmin = dbUser.isAdmin;
    headerUser = {
      email: user.email ?? "",
      name: dbUser.name || user.user_metadata?.name,
      avatarUrl: dbUser.avatarUrl || user.user_metadata?.avatar_url,
      isAdmin,
    };
  }

  return (
    <RoleProvider initialRole={activeRole} isAdmin={isAdmin}>
      <Header user={headerUser} />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6">{children}</div>
      </main>
    </RoleProvider>
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="h-14 border-b" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
