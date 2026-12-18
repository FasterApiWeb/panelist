"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type ShowcaseRole = "organizer" | "judge" | "participant";

const ROLE_SHOWCASE_DATA: Record<
  ShowcaseRole,
  {
    id: ShowcaseRole;
    label: string;
    heading: string;
    description: string;
    badges: string[];
    highlightTitle: string;
    highlightPoints: string[];
    ctaLabel: string;
    ctaHref: string;
    accentBg: string;
    stroke: string;
    icon: "settings" | "star" | "users";
  }
> = {
  organizer: {
    id: "organizer",
    label: "Organizer",
    heading: "For Organizers",
    description:
      "Create events, define tracks and rubrics, manage teams, assign judges, run timers, finalize results, and issue certificates — all from one dashboard.",
    badges: ["Event Setup", "Team Management", "Judging Config", "Certificates"],
    highlightTitle: "Organizer Command Center",
    highlightPoints: [
      "Configure tracks, weighted rubrics, and conflict-of-interest rules",
      "Issue QR tickets and run live camera check-in at the door",
      "Publish finalized results, review appeals, and export sanitized CSVs",
    ],
    ctaLabel: "Create an Event",
    ctaHref: "/events/new",
    accentBg: "bg-blue-500/10",
    stroke: "rgb(59, 130, 246)",
    icon: "settings",
  },
  judge: {
    id: "judge",
    label: "Judge",
    heading: "For Judges",
    description:
      "Score projects with clear rubrics, run side-by-side comparisons, declare conflicts of interest, and build a portable judging record across events.",
    badges: ["Rubric Scoring", "Comparisons", "Conflict Mgmt", "Track Record"],
    highlightTitle: "Focused Judging Workspace",
    highlightPoints: [
      "Score assigned submissions with weighted criteria and private notes",
      "Use pairwise comparison mode when ranking large submission tracks",
      "Keep a verified history of events judged on your public profile",
    ],
    ctaLabel: "Explore Events",
    ctaHref: "/events",
    accentBg: "bg-amber-500/10",
    stroke: "rgb(245, 158, 11)",
    icon: "star",
  },
  participant: {
    id: "participant",
    label: "Participant",
    heading: "For Participants",
    description:
      "Register for events, form teams, submit projects, track your results, and earn certificates. Every participation becomes a verified, shareable profile entry.",
    badges: ["Team Formation", "Submissions", "Certificates", "Public Profile"],
    highlightTitle: "Builder & Attendee Experience",
    highlightPoints: [
      "Form or join a team, request mentors, and submit demos and repos",
      "Access your personal scannable QR ticket for instant event check-in",
      "Collect verified awards and certificates on your public profile",
    ],
    ctaLabel: "Browse Events",
    ctaHref: "/events",
    accentBg: "bg-green-500/10",
    stroke: "rgb(34, 197, 94)",
    icon: "users",
  },
};

const ROLE_ORDER: ShowcaseRole[] = ["organizer", "judge", "participant"];

function RoleCardIcon({
  icon,
  stroke,
}: {
  icon: "settings" | "star" | "users";
  stroke: string;
}) {
  if (icon === "settings") {
    return (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 15a3 3 0 100-6 3 3 0 000 6z" />
        <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
      </svg>
    );
  }
  if (icon === "star") {
    return (
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    );
  }
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <line x1="20" y1="8" x2="20" y2="14" />
      <line x1="23" y1="11" x2="17" y2="11" />
    </svg>
  );
}

export function HomeRoleShowcase() {
  const [selectedRole, setSelectedRole] = useState<ShowcaseRole>("organizer");
  const active = ROLE_SHOWCASE_DATA[selectedRole];

  return (
    <div className="flex flex-col gap-8">
      <div className="order-1 flex flex-wrap items-center justify-center gap-2" role="tablist" aria-label="Preview role perspective">
        {ROLE_ORDER.map((roleKey) => {
          const item = ROLE_SHOWCASE_DATA[roleKey];
          const isSelected = selectedRole === roleKey;
          return (
            <Button
              key={roleKey}
              type="button"
              role="tab"
              aria-selected={isSelected}
              variant={isSelected ? "default" : "outline"}
              size="sm"
              className="h-10 sm:h-8 px-4"
              onClick={() => setSelectedRole(roleKey)}
            >
              {item.label}
            </Button>
          );
        })}
      </div>

      <Card className="order-2 md:order-3 border-primary/30 bg-muted/30">
        <CardContent className="p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant="default" className="text-xs">
                {active.label} Preview
              </Badge>
              <h3 className="font-semibold text-base">{active.highlightTitle}</h3>
            </div>
            <ul className="space-y-1 text-sm text-muted-foreground">
              {active.highlightPoints.map((point) => (
                <li key={point}>• {point}</li>
              ))}
            </ul>
          </div>
          <Button size="sm" className="h-10 sm:h-8 shrink-0" render={<Link href={active.ctaHref} />}>
            {active.ctaLabel}
          </Button>
        </CardContent>
      </Card>

      <div className="order-3 md:order-2 grid gap-8 md:grid-cols-3">
        {ROLE_ORDER.map((roleKey) => {
          const item = ROLE_SHOWCASE_DATA[roleKey];
          const isSelected = selectedRole === roleKey;
          return (
            <Card
              key={roleKey}
              className={`border-2 transition-all cursor-pointer ${
                isSelected
                  ? "border-primary ring-2 ring-primary/20 shadow-md"
                  : "hover:border-primary/30"
              }`}
              onClick={() => setSelectedRole(roleKey)}
            >
              <CardContent className="p-8 text-center space-y-4">
                <div className="flex justify-center">
                  <div className={`h-16 w-16 rounded-full ${item.accentBg} flex items-center justify-center`}>
                    <RoleCardIcon icon={item.icon} stroke={item.stroke} />
                  </div>
                </div>
                <h3 className="text-xl font-semibold">{item.heading}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {item.description}
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {item.badges.map((badge) => (
                    <Badge key={badge} variant={isSelected ? "secondary" : "outline"} className="text-xs">
                      {badge}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
