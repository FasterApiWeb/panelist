import { Suspense } from "react";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { getUser } from "@/lib/auth";

async function InfoHeader() {
  const user = await getUser();
  return (
    <Header
      user={
        user
          ? { email: user.email ?? "", name: user.user_metadata?.name }
          : null
      }
    />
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
