import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@panelist/db";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { RoleProvider } from "@/components/layout/role-provider";
import { ensureDbUser, getUser } from "@/lib/auth";
import { getActiveRole } from "@/lib/role-server";

async function InfoHeader() {
  await connection();
  const [user, activeRole] = await Promise.all([getUser(), getActiveRole()]);

  let headerUser: {
    email: string;
    name?: string;
    avatarUrl?: string;
    isAdmin?: boolean;
  } | null = null;
  let isAdmin = false;
  let unreadNotifications = 0;

  if (user) {
    const dbUser = await ensureDbUser(user);
    isAdmin = dbUser.isAdmin;
    headerUser = {
      email: user.email,
      name: dbUser.displayName || dbUser.name || user.name,
      avatarUrl: dbUser.avatarUrl || user.image,
      isAdmin,
    };
    unreadNotifications = await prisma.notification.count({
      where: { userId: dbUser.id, readAt: null },
    });
  }

  return (
    <RoleProvider initialRole={activeRole} isAdmin={isAdmin}>
      <Header user={headerUser} unreadNotifications={unreadNotifications} />
    </RoleProvider>
  );
}

export default function InfoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Suspense fallback={<div className="h-14 border-b" />}>
        <InfoHeader />
      </Suspense>
      <main className="flex-1">
        <div className="mx-auto max-w-3xl px-4 py-12 md:py-16">{children}</div>
      </main>
      <Footer />
    </>
  );
}
