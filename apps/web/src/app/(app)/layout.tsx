import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Header } from "@/components/layout/header";
import { RoleProvider } from "@/components/layout/role-provider";
import { getUser, ensureDbUser } from "@/lib/auth";
import { getActiveRole } from "@/lib/role-server";
import { prisma } from "@panelist/db";

async function AppShell({ children }: { children: React.ReactNode }) {
  await connection();
  const user = await getUser();
  const activeRole = await getActiveRole();

  let headerUser = null;
  let isAdmin = false;
  let unreadNotifications = 0;
  if (user) {
    const dbUser = await ensureDbUser(user);
    isAdmin = dbUser.isAdmin;
    headerUser = {
      email: user.email ?? "",
      name: dbUser.displayName || dbUser.name || user.user_metadata?.name,
      avatarUrl: dbUser.avatarUrl || user.user_metadata?.avatar_url,
      isAdmin,
    };
    unreadNotifications = await prisma.notification.count({
      where: { userId: dbUser.id, readAt: null },
    });
  }

  return (
    <RoleProvider initialRole={activeRole} isAdmin={isAdmin}>
      <Header user={headerUser} unreadNotifications={unreadNotifications} />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6">{children}</div>
      </main>
      <footer className="border-t bg-muted/40 mt-auto">
        <div className="mx-auto max-w-7xl px-4 py-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">Panelist</span>
              <span>&copy; {new Date().getFullYear()}</span>
            </div>
            <p className="text-center text-xs">
              The all-in-one platform for hackathons, conferences, and competitions.
            </p>
            <div className="flex items-center gap-4 text-xs">
              <Link href="/about" className="hover:text-foreground transition-colors">About</Link>
              <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
              <Link href="/terms" className="hover:text-foreground transition-colors">Terms</Link>
              <Link href="/contact" className="hover:text-foreground transition-colors">Contact</Link>
            </div>
          </div>
        </div>
      </footer>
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
