import { Suspense } from "react";
import { Header } from "@/components/layout/header";
import { getUser } from "@/lib/auth";

async function AppHeader() {
  const user = await getUser();

  return (
    <Header
      user={
        user
          ? {
              email: user.email ?? "",
              name: user.user_metadata?.name,
              avatarUrl: user.user_metadata?.avatar_url,
            }
          : null
      }
    />
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Suspense fallback={<div className="h-14 border-b" />}>
        <AppHeader />
      </Suspense>
      <main className="flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6">{children}</div>
      </main>
    </>
  );
}
