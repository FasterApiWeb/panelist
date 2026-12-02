import { Suspense } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { getUser } from "@/lib/auth";

async function HomeHeader() {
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

function HeroIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" className="text-primary">
      <rect x="4" y="6" width="40" height="36" rx="4" stroke="currentColor" strokeWidth="2.5" />
      <path d="M4 16h40" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="10" cy="11" r="1.5" fill="currentColor" />
      <circle cx="15" cy="11" r="1.5" fill="currentColor" />
      <circle cx="20" cy="11" r="1.5" fill="currentColor" />
      <path d="M14 26l5 5 10-10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FeatureIcon({ d }: { d: string }) {
  return (
    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </div>
  );
}

function StepArrow() {
  return (
    <div className="hidden md:flex items-center justify-center absolute -right-4 top-7 z-10">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-primary/40">
        <path d="M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen">
      <Suspense fallback={<div className="h-14 border-b" />}>
        <HomeHeader />
      </Suspense>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-accent/10" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-primary/8 via-transparent to-transparent" />
          <div className="relative mx-auto max-w-5xl px-4 py-20 md:py-32 text-center space-y-8">
            <div className="flex justify-center">
              <Badge variant="secondary" className="px-4 py-1.5 text-sm font-medium">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                Open Platform for Event Organizers
              </Badge>
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight leading-[1.1]">
              Run, Judge &amp; Showcase
              <br />
              <span className="bg-gradient-to-r from-primary via-primary/80 to-primary/60 bg-clip-text text-transparent">
                Hackathons &amp; Conferences
              </span>
            </h1>
            <p className="mx-auto max-w-2xl text-lg md:text-xl text-muted-foreground leading-relaxed">
              The all-in-one platform to organize events, manage submissions,
              run judging, and publish results —{" "}
              <span className="text-foreground font-semibold italic">
                one milestone at a time.
              </span>
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="h-12 px-8 text-base font-semibold shadow-lg shadow-primary/20" render={<Link href="/signup" />}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
                Get Started Free
              </Button>
              <Button size="lg" variant="outline" className="h-12 px-8 text-base" render={<Link href="/events" />}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-2">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                Browse Events
              </Button>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-t bg-card">
          <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
            <div className="text-center space-y-3 mb-14">
              <h2 className="text-3xl font-bold tracking-tight">How It Works</h2>
              <p className="max-w-xl mx-auto text-lg">
                <span className="bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent font-semibold">
                  From setup to certificates
                </span>
                <span className="text-muted-foreground"> in four simple steps</span>
              </p>
            </div>
            <div className="grid gap-8 md:grid-cols-4">
              {[
                {
                  step: "1",
                  title: "Create Your Event",
                  desc: "Set up your hackathon or conference with tracks, judging criteria, timelines, and team rules.",
                  icon: "M12 5v14M5 12h14",
                  isLast: false,
                },
                {
                  step: "2",
                  title: "Accept Submissions",
                  desc: "Participants register, form teams, and submit projects with repos, demos, and videos.",
                  icon: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8",
                  isLast: false,
                },
                {
                  step: "3",
                  title: "Run Judging",
                  desc: "Assign judges, score with rubrics, run comparisons, and handle conflicts of interest.",
                  icon: "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
                  isLast: false,
                },
                {
                  step: "4",
                  title: "Publish Results",
                  desc: "Finalize rankings, issue certificates, and give every participant a verified profile entry.",
                  icon: "M8 21h8M12 17V3M17 8l-5-5-5 5",
                  isLast: true,
                },
              ].map((item) => (
                <div key={item.step} className="relative text-center space-y-4">
                  {!item.isLast && <StepArrow />}
                  <div className="flex justify-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground font-bold text-xl shadow-md">
                      {item.step}
                    </div>
                  </div>
                  <h3 className="font-semibold text-lg">{item.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Roles section — before features */}
        <section className="border-t">
          <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
            <div className="text-center space-y-3 mb-12">
              <h2 className="text-3xl font-bold tracking-tight">
                Built for Every Role
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                One account, every perspective
              </p>
            </div>
            <div className="grid gap-8 md:grid-cols-3">
              <Card className="border-2 hover:border-primary/30 transition-colors">
                <CardContent className="p-8 text-center space-y-4">
                  <div className="flex justify-center">
                    <div className="h-16 w-16 rounded-full bg-blue-500/10 flex items-center justify-center">
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgb(59, 130, 246)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 15a3 3 0 100-6 3 3 0 000 6z" />
                        <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
                      </svg>
                    </div>
                  </div>
                  <h3 className="text-xl font-semibold">For Organizers</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Create events, define tracks and rubrics, manage teams,
                    assign judges, run timers, finalize results, and issue
                    certificates — all from one dashboard.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    <Badge variant="outline" className="text-xs">Event Setup</Badge>
                    <Badge variant="outline" className="text-xs">Team Management</Badge>
                    <Badge variant="outline" className="text-xs">Judging Config</Badge>
                    <Badge variant="outline" className="text-xs">Certificates</Badge>
                  </div>
                </CardContent>
              </Card>
              <Card className="border-2 hover:border-primary/30 transition-colors">
                <CardContent className="p-8 text-center space-y-4">
                  <div className="flex justify-center">
                    <div className="h-16 w-16 rounded-full bg-amber-500/10 flex items-center justify-center">
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgb(245, 158, 11)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                    </div>
                  </div>
                  <h3 className="text-xl font-semibold">For Judges</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Score projects with clear rubrics, run side-by-side
                    comparisons, declare conflicts of interest, and build a
                    portable judging record across events.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    <Badge variant="outline" className="text-xs">Rubric Scoring</Badge>
                    <Badge variant="outline" className="text-xs">Comparisons</Badge>
                    <Badge variant="outline" className="text-xs">Conflict Mgmt</Badge>
                    <Badge variant="outline" className="text-xs">Track Record</Badge>
                  </div>
                </CardContent>
              </Card>
              <Card className="border-2 hover:border-primary/30 transition-colors">
                <CardContent className="p-8 text-center space-y-4">
                  <div className="flex justify-center">
                    <div className="h-16 w-16 rounded-full bg-green-500/10 flex items-center justify-center">
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgb(34, 197, 94)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
                        <circle cx="8.5" cy="7" r="4" />
                        <line x1="20" y1="8" x2="20" y2="14" />
                        <line x1="23" y1="11" x2="17" y2="11" />
                      </svg>
                    </div>
                  </div>
                  <h3 className="text-xl font-semibold">For Participants</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Register for events, form teams, submit projects, track
                    your results, and earn certificates. Every participation
                    becomes a verified, shareable profile entry.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    <Badge variant="outline" className="text-xs">Team Formation</Badge>
                    <Badge variant="outline" className="text-xs">Submissions</Badge>
                    <Badge variant="outline" className="text-xs">Certificates</Badge>
                    <Badge variant="outline" className="text-xs">Public Profile</Badge>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Features grid */}
        <section className="border-t bg-card">
          <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
            <div className="text-center space-y-3 mb-12">
              <h2 className="text-3xl font-bold tracking-tight">
                Everything You Need to Run Events
              </h2>
              <p className="text-muted-foreground max-w-xl mx-auto">
                Built for Organizers, Judges, and Participants alike
              </p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  title: "Event Management",
                  desc: "Create Hackathons, Conferences, or Competitions. Set timelines, locations, tracks, and visibility.",
                  icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
                },
                {
                  title: "Team Formation",
                  desc: "Participants create teams, invite members, and collaborate on submissions together.",
                  icon: "M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 7a4 4 0 100-8 4 4 0 000 8zM23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75",
                },
                {
                  title: "Submission Tracking",
                  desc: "Manage project submissions with links to repositories, live demos, and presentation videos.",
                  icon: "M13 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V9l-7-7zM13 2v7h7",
                },
                {
                  title: "Rubric-Based Judging",
                  desc: "Define weighted criteria, assign judges to tracks, and score with customizable rubrics.",
                  icon: "M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z",
                },
                {
                  title: "Comparison Judging",
                  desc: "Side-by-side project comparisons for judges who prefer pairwise ranking over raw scores.",
                  icon: "M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM21 16c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2z",
                },
                {
                  title: "Results & Certificates",
                  desc: "Publish leaderboards, issue certificates, and let participants appeal their results.",
                  icon: "M4.26 10.147a60.436 60.436 0 00-.491 6.347A48.627 48.627 0 0112 20.904a48.627 48.627 0 018.232-4.41 60.46 60.46 0 00-.491-6.347m-15.482 0a50.57 50.57 0 00-2.658-.813A59.905 59.905 0 0112 3.493a59.902 59.902 0 0110.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.697 50.697 0 0112 13.489a50.702 50.702 0 017.74-3.342",
                },
                {
                  title: "Role Management",
                  desc: "One account holds every role: Organizer, Judge, Participant, Mentor, Volunteer, or Speaker.",
                  icon: "M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z",
                },
                {
                  title: "Event Series",
                  desc: "Group related events into series to track recurring Hackathons or multi-part Conferences.",
                  icon: "M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10",
                },
                {
                  title: "Moderation & Reports",
                  desc: "Community-powered reporting with admin review. Keep events safe and fair for everyone.",
                  icon: "M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z",
                },
              ].map((f) => (
                <Card key={f.title} className="group transition-shadow hover:shadow-md">
                  <CardContent className="p-6 space-y-3">
                    <FeatureIcon d={f.icon} />
                    <h3 className="font-semibold">{f.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {f.desc}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="border-t">
          <div className="mx-auto max-w-4xl px-4 py-16 md:py-24 text-center space-y-8">
            <div className="flex justify-center">
              <HeroIcon />
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
              Ready to Run Your Next Event?
            </h2>
            <p className="mx-auto max-w-xl text-muted-foreground text-lg">
              Sign up for free and create your first event in minutes.
              No credit card required.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="h-12 px-8 text-base font-semibold shadow-lg shadow-primary/20" render={<Link href="/signup" />}>
                Create Your Free Account
              </Button>
              <Button size="lg" variant="outline" className="h-12 px-8 text-base" render={<Link href="/login" />}>
                Sign In
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
