import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "About",
  description: "Learn about Panelist — the all-in-one platform for hackathons, conferences, and competitions.",
};

export default function AboutPage() {
  return (
    <article className="prose prose-neutral dark:prose-invert max-w-none">
      <div className="not-prose mb-8">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-primary">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold tracking-tight">About Panelist</h1>
        </div>
      </div>

      <p className="text-lg text-muted-foreground leading-relaxed">
        Panelist is the all-in-one platform for running hackathons, conferences,
        and competitions. We provide the tools organizers, judges, and
        participants need to make events successful — from setup to certificates.
      </p>

      <h2>Our Mission</h2>
      <p>
        We believe every hackathon participant deserves a verified, shareable
        record of their work. Every judge should have clear rubrics and fair
        processes. Every organizer should focus on the event, not the tooling.
      </p>
      <p>
        Panelist brings all of this together in a single platform where one
        account holds every role and every participation becomes a permanent
        profile entry.
      </p>

      <h2>What we offer</h2>
      <ul>
        <li><strong>Event management</strong> — Create and configure events with tracks, timelines, team rules, and visibility settings.</li>
        <li><strong>Submissions</strong> — Participants register, form teams, and submit projects with repos, demos, and videos.</li>
        <li><strong>Judging</strong> — Rubric-based scoring, pairwise comparisons, conflict of interest management, and fair assignment.</li>
        <li><strong>Results &amp; certificates</strong> — Leaderboards, appeals, and downloadable certificates for every participant.</li>
        <li><strong>Public profiles</strong> — A verified track record of events organized, judged, and participated in.</li>
      </ul>

      <h2>Get started</h2>
      <p>
        Panelist is free to use. Create an account and set up your first event in minutes.
      </p>

      <div className="not-prose mt-6">
        <Button size="lg" render={<Link href="/signup" />}>
          Create your free account
        </Button>
      </div>
    </article>
  );
}
