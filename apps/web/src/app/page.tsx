import { Suspense } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Header } from "@/components/layout/header";
import { getUser } from "@/lib/auth";

async function HomeHeader() {
  const user = await getUser();

  return (
    <Header
      user={
        user
          ? {
              email: user.email ?? "",
              name: user.user_metadata?.name,
            }
          : null
      }
    />
  );
}

export default function HomePage() {
  return (
    <>
      <Suspense fallback={<div className="h-14 border-b" />}>
        <HomeHeader />
      </Suspense>
      <main className="flex-1">
        <section className="mx-auto max-w-4xl px-4 py-24 text-center space-y-8">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight">
            The judging platform for
            <br />
            <span className="text-primary">hackathons &amp; conferences</span>
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-muted-foreground">
            Run events end to end: setup, timer, submissions, judging, results,
            certificates. One account holds every role. Every participation
            becomes a verified, shareable profile entry.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Button size="lg" render={<Link href="/signup" />}>
              Get started free
            </Button>
            <Button size="lg" variant="outline" render={<Link href="/events" />}>
              Browse events
            </Button>
          </div>
        </section>

        <section className="border-t bg-muted/40">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <div className="grid gap-8 md:grid-cols-3">
              <div className="space-y-2">
                <h3 className="font-semibold">For Organizers</h3>
                <p className="text-sm text-muted-foreground">
                  Create events, set rubrics, manage teams, run timers, assign
                  judges, finalize results and issue certificates — all in one
                  place.
                </p>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold">For Judges</h3>
                <p className="text-sm text-muted-foreground">
                  Score projects with clear rubrics, declare conflicts, give
                  feedback. Build a portable judging record across events.
                </p>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold">For Participants</h3>
                <p className="text-sm text-muted-foreground">
                  Register, form teams, submit projects, track results. Every
                  win and participation becomes a verified profile entry.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
