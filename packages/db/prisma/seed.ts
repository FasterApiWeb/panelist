import { randomBytes } from "node:crypto";
import { PrismaClient, type EventRoleType, type EventRoleStatus } from "@prisma/client";

const prisma = new PrismaClient();
const SEED_ATTESTED_AT = new Date("2026-01-01T00:00:00.000Z");
const SEED_DELETED_AT = new Date("2026-06-01T00:00:00.000Z");

const DEMO_ORG_ID = "00000000-0000-0000-0000-000000000001";
const DEMO_TEAM_ID = "00000000-0000-0000-0000-000000000101";
const JUDGING_TEAM_ID = "00000000-0000-0000-0000-000000000102";
const DEMO_SUBMISSION_ID = "00000000-0000-0000-0000-000000000201";
const JUDGING_SUBMISSION_ID = "00000000-0000-0000-0000-000000000202";

function assertSafeSeedEnvironment() {
  if (
    process.env.VERCEL_ENV === "production" ||
    process.env.PANELIST_ENV === "production"
  ) {
    throw new Error("Refusing to run db:seed in production environment.");
  }
}

function generateTicketQrCode(): string {
  return `PNL-${randomBytes(16).toString("hex").toUpperCase()}`;
}

async function upsertUser(params: {
  email: string;
  name: string;
  handle: string;
  isAdmin?: boolean;
  attested18PlusAt?: Date | null;
  profile?: {
    headline: string;
    bio: string;
    skills: string[];
  };
}) {
  const attested =
    params.attested18PlusAt === undefined
      ? SEED_ATTESTED_AT
      : params.attested18PlusAt;

  const user = await prisma.user.upsert({
    where: { email: params.email },
    update: {
      emailVerified: true,
      attested18PlusAt: attested,
      name: params.name,
      handle: params.handle,
      isAdmin: params.isAdmin ?? false,
    },
    create: {
      email: params.email,
      emailVerified: true,
      attested18PlusAt: attested,
      name: params.name,
      handle: params.handle,
      isAdmin: params.isAdmin ?? false,
    },
  });

  if (params.profile) {
    await prisma.profile.upsert({
      where: { userId: user.id },
      update: {
        headline: params.profile.headline,
        bio: params.profile.bio,
        skills: params.profile.skills,
        visibility: "public",
      },
      create: {
        userId: user.id,
        headline: params.profile.headline,
        bio: params.profile.bio,
        skills: params.profile.skills,
        visibility: "public",
      },
    });
  }

  return user;
}

async function upsertEventRole(params: {
  eventId: string;
  userId: string;
  role: EventRoleType;
  status: EventRoleStatus;
}) {
  return prisma.eventRole.upsert({
    where: {
      eventId_userId_role: {
        eventId: params.eventId,
        userId: params.userId,
        role: params.role,
      },
    },
    update: { status: params.status },
    create: {
      eventId: params.eventId,
      userId: params.userId,
      role: params.role,
      status: params.status,
    },
  });
}

async function ensureTrackWithRubric(params: {
  eventId: string;
  name: string;
  prize?: string;
  sponsorId?: string;
  criteria: Array<{
    name: string;
    weight: number;
    min?: number;
    max?: number;
    description?: string;
    isPrimary?: boolean;
  }>;
}) {
  let track = await prisma.track.findFirst({
    where: { eventId: params.eventId, name: params.name },
  });

  let rubricId = track?.rubricId ?? null;
  if (!rubricId) {
    const rubric = await prisma.rubric.create({
      data: { eventId: params.eventId },
    });
    rubricId = rubric.id;
  }

  if (!track) {
    track = await prisma.track.create({
      data: {
        eventId: params.eventId,
        name: params.name,
        prize: params.prize ?? null,
        sponsorId: params.sponsorId ?? null,
        rubricId,
      },
    });
  } else {
    track = await prisma.track.update({
      where: { id: track.id },
      data: {
        rubricId,
        prize: params.prize ?? track.prize,
        sponsorId: params.sponsorId ?? track.sponsorId,
      },
    });
  }

  for (const criterion of params.criteria) {
    const existing = await prisma.criterion.findFirst({
      where: { rubricId, name: criterion.name },
    });
    if (!existing) {
      await prisma.criterion.create({
        data: {
          rubricId,
          name: criterion.name,
          weight: criterion.weight,
          min: criterion.min ?? 1,
          max: criterion.max ?? 10,
          description: criterion.description ?? null,
          isPrimary: criterion.isPrimary ?? false,
        },
      });
    }
  }

  return track;
}

async function main() {
  assertSafeSeedEnvironment();
  console.log("Seeding database...");

  const [
    admin,
    organizer,
    coOrganizer,
    judge,
    multiRole,
    participant,
    mentor,
    speaker,
    sponsorRep,
    unattested,
  ] = await Promise.all([
    upsertUser({
      email: "admin@panelist.dev",
      name: "Admin User",
      handle: "admin",
      isAdmin: true,
      profile: {
        headline: "Platform Administrator",
        bio: "Demo admin account for local development and E2E tests.",
        skills: ["administration", "event-management"],
      },
    }),
    upsertUser({
      email: "organizer@panelist.dev",
      name: "Demo Organizer",
      handle: "organizer",
      profile: {
        headline: "Hackathon Organizer",
        bio: "Runs demo events for local development and E2E tests.",
        skills: ["organizing", "community"],
      },
    }),
    upsertUser({
      email: "co-organizer@panelist.dev",
      name: "Demo Co-Organizer",
      handle: "co-organizer",
      profile: {
        headline: "Event Co-Organizer",
        bio: "Assists with operations and logistics.",
        skills: ["operations", "logistics"],
      },
    }),
    upsertUser({
      email: "judge@panelist.dev",
      name: "Demo Judge",
      handle: "judge",
      profile: {
        headline: "Technical Judge",
        bio: "Evaluates hackathon projects across events.",
        skills: ["architecture", "systems"],
      },
    }),
    upsertUser({
      email: "multi-role@panelist.dev",
      name: "Multi-Role User",
      handle: "multi-role",
      profile: {
        headline: "Organizer & Judge",
        bio: "Holds multiple roles on the same event for RBAC testing.",
        skills: ["organizing", "judging"],
      },
    }),
    upsertUser({
      email: "participant@panelist.dev",
      name: "Demo Participant",
      handle: "participant",
      profile: {
        headline: "Full-Stack Builder",
        bio: "Builds hackathon prototypes.",
        skills: ["typescript", "nextjs"],
      },
    }),
    upsertUser({
      email: "mentor@panelist.dev",
      name: "Demo Mentor",
      handle: "mentor",
      profile: {
        headline: "Product & Tech Mentor",
        bio: "Helps teams ship demos on time.",
        skills: ["mentoring", "product"],
      },
    }),
    upsertUser({
      email: "speaker@panelist.dev",
      name: "Demo Speaker",
      handle: "speaker",
      profile: {
        headline: "Keynote Speaker",
        bio: "Speaks at developer conferences.",
        skills: ["public-speaking", "devtools"],
      },
    }),
    upsertUser({
      email: "sponsor-rep@panelist.dev",
      name: "Demo Sponsor Rep",
      handle: "sponsor-rep",
      profile: {
        headline: "Developer Relations",
        bio: "Represents Demo Corp at sponsored events.",
        skills: ["devrel", "sponsorships"],
      },
    }),
    upsertUser({
      email: "unattested@panelist.dev",
      name: "Unattested User",
      handle: "unattested",
      attested18PlusAt: null,
      profile: {
        headline: "Prospective Attendee",
        bio: "Account without 18+ attestation for registration guard E2E tests.",
        skills: ["testing"],
      },
    }),
  ]);

  // 5 deterministic event states (#43)
  const demoHackathon = await prisma.event.upsert({
    where: { slug: "demo-hackathon-2026" },
    update: {
      ownerId: organizer.id,
      status: "open",
      visibility: "public",
      seekingSponsors: true,
      deletedAt: null,
    },
    create: {
      ownerId: organizer.id,
      name: "Demo Hackathon 2026",
      slug: "demo-hackathon-2026",
      type: "hackathon",
      status: "open",
      description:
        "A demo hackathon for testing Panelist features locally. Build anything you want in 48 hours!",
      startsAt: new Date("2026-12-15T09:00:00Z"),
      endsAt: new Date("2026-12-17T09:00:00Z"),
      timezone: "America/New_York",
      location: "San Francisco, CA",
      capacity: 100,
      visibility: "public",
      seekingSponsors: true,
      topics: ["ai", "web3", "sustainability"],
      fields: ["software", "hardware", "design"],
      leaderboardVisibility: "after_judging",
      appealsEnabled: true,
    },
  });

  const judgingHackathon = await prisma.event.upsert({
    where: { slug: "judging-hackathon-2026" },
    update: {
      ownerId: organizer.id,
      status: "judging",
      visibility: "public",
      deletedAt: null,
    },
    create: {
      ownerId: organizer.id,
      name: "Judging Hackathon 2026",
      slug: "judging-hackathon-2026",
      type: "hackathon",
      status: "judging",
      description:
        "Active judging event with scoped tracks, submissions, and judge assignments.",
      startsAt: new Date("2026-11-10T09:00:00Z"),
      endsAt: new Date("2026-11-12T09:00:00Z"),
      timezone: "UTC",
      location: "Online",
      isOnline: true,
      capacity: 150,
      visibility: "public",
      topics: ["ai", "devtools"],
      fields: ["software"],
      leaderboardVisibility: "hidden",
    },
  });

  const inviteOnlySummit = await prisma.event.upsert({
    where: { slug: "invite-only-summit-2026" },
    update: {
      ownerId: organizer.id,
      status: "open",
      visibility: "invite_only",
      deletedAt: null,
    },
    create: {
      ownerId: organizer.id,
      name: "Invite-Only Summit 2026",
      slug: "invite-only-summit-2026",
      type: "conference",
      status: "open",
      description: "Private invite-only summit for visibility and invitation tests.",
      startsAt: new Date("2027-01-20T10:00:00Z"),
      endsAt: new Date("2027-01-21T18:00:00Z"),
      timezone: "America/Los_Angeles",
      location: "Online",
      isOnline: true,
      capacity: 50,
      visibility: "invite_only",
      topics: ["security", "governance"],
    },
  });

  const draftEvent = await prisma.event.upsert({
    where: { slug: "draft-event-2026" },
    update: {
      ownerId: organizer.id,
      status: "draft",
      visibility: "public",
      deletedAt: null,
    },
    create: {
      ownerId: organizer.id,
      name: "Draft Event 2026",
      slug: "draft-event-2026",
      type: "conference",
      status: "draft",
      description: "Unpublished draft event visible only to owner and admins.",
      startsAt: new Date("2027-03-01T10:00:00Z"),
      endsAt: new Date("2027-03-02T18:00:00Z"),
      timezone: "UTC",
      location: "New York, NY",
      capacity: 200,
      visibility: "public",
      topics: ["open-source"],
    },
  });

  const deletedEvent = await prisma.event.upsert({
    where: { slug: "deleted-event-2026" },
    update: {
      ownerId: organizer.id,
      status: "open",
      visibility: "public",
      deletedAt: SEED_DELETED_AT,
    },
    create: {
      ownerId: organizer.id,
      name: "Deleted Event 2026",
      slug: "deleted-event-2026",
      type: "hackathon",
      status: "open",
      description: "Soft-deleted event for admin restoration tests.",
      startsAt: new Date("2026-05-01T09:00:00Z"),
      endsAt: new Date("2026-05-02T18:00:00Z"),
      timezone: "UTC",
      location: "Remote",
      isOnline: true,
      visibility: "public",
      deletedAt: SEED_DELETED_AT,
    },
  });

  // Organization & Sponsors (#42)
  const org = await prisma.organization.upsert({
    where: { id: DEMO_ORG_ID },
    update: {
      ownerId: organizer.id,
      name: "Demo Corp",
      domain: "democorp.dev",
      verified: true,
      publicSponsorProfileEnabled: true,
      sponsorSummary: "Supporting open-source developer tools and AI hackathons.",
    },
    create: {
      id: DEMO_ORG_ID,
      ownerId: organizer.id,
      name: "Demo Corp",
      domain: "democorp.dev",
      verified: true,
      publicSponsorProfileEnabled: true,
      sponsorSummary: "Supporting open-source developer tools and AI hackathons.",
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: org.id,
        userId: sponsorRep.id,
      },
    },
    update: { role: "owner" },
    create: {
      organizationId: org.id,
      userId: sponsorRep.id,
      role: "owner",
    },
  });

  const demoSponsor = await prisma.sponsor.upsert({
    where: {
      eventId_organizationId: {
        eventId: demoHackathon.id,
        organizationId: org.id,
      },
    },
    update: {
      tier: "gold",
      status: "confirmed",
      confirmedAt: SEED_ATTESTED_AT,
    },
    create: {
      eventId: demoHackathon.id,
      organizationId: org.id,
      tier: "gold",
      status: "confirmed",
      confirmedAt: SEED_ATTESTED_AT,
    },
  });

  const judgingSponsor = await prisma.sponsor.upsert({
    where: {
      eventId_organizationId: {
        eventId: judgingHackathon.id,
        organizationId: org.id,
      },
    },
    update: {
      tier: "track",
      status: "confirmed",
      confirmedAt: SEED_ATTESTED_AT,
    },
    create: {
      eventId: judgingHackathon.id,
      organizationId: org.id,
      tier: "track",
      status: "confirmed",
      confirmedAt: SEED_ATTESTED_AT,
    },
  });

  // Tracks & Rubrics
  const defaultCriteria = [
    {
      name: "Innovation",
      weight: 40,
      min: 1,
      max: 10,
      description: "How novel and creative is the idea?",
      isPrimary: true,
    },
    {
      name: "Execution",
      weight: 35,
      min: 1,
      max: 10,
      description: "How well was the project built? Does it work?",
    },
    {
      name: "Impact",
      weight: 25,
      min: 1,
      max: 10,
      description: "What is the potential real-world impact?",
    },
  ];

  const demoGeneralTrack = await ensureTrackWithRubric({
    eventId: demoHackathon.id,
    name: "General",
    prize: "Grand Prize Trophy & Hardware Kit",
    criteria: defaultCriteria,
  });

  const demoSponsorTrack = await ensureTrackWithRubric({
    eventId: demoHackathon.id,
    name: "AI & ML",
    prize: "Demo Corp AI Cloud Credits",
    sponsorId: demoSponsor.id,
    criteria: defaultCriteria,
  });

  const judgingGeneralTrack = await ensureTrackWithRubric({
    eventId: judgingHackathon.id,
    name: "Main Track",
    prize: "Overall Winner Recognition",
    criteria: defaultCriteria,
  });

  const judgingSponsorTrack = await ensureTrackWithRubric({
    eventId: judgingHackathon.id,
    name: "Demo Corp Track",
    prize: "Best Sponsor Integration Award",
    sponsorId: judgingSponsor.id,
    criteria: defaultCriteria,
  });

  // Event Roles across events
  const [, , , participantRole] = await Promise.all([
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: organizer.id,
      role: "organizer",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: coOrganizer.id,
      role: "co_organizer",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: judge.id,
      role: "judge",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: participant.id,
      role: "participant",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: multiRole.id,
      role: "organizer",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: multiRole.id,
      role: "judge",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: mentor.id,
      role: "mentor",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: speaker.id,
      role: "speaker",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: demoHackathon.id,
      userId: sponsorRep.id,
      role: "sponsor_rep",
      status: "accepted",
    }),
    // Judging hackathon roles (judge assigned on TWO events + sponsor_rep)
    upsertEventRole({
      eventId: judgingHackathon.id,
      userId: organizer.id,
      role: "organizer",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: judgingHackathon.id,
      userId: judge.id,
      role: "judge",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: judgingHackathon.id,
      userId: participant.id,
      role: "participant",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: judgingHackathon.id,
      userId: sponsorRep.id,
      role: "sponsor_rep",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: judgingHackathon.id,
      userId: sponsorRep.id,
      role: "judge",
      status: "accepted",
    }),
    // Invite-only, draft, and deleted event roles
    upsertEventRole({
      eventId: inviteOnlySummit.id,
      userId: organizer.id,
      role: "organizer",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: inviteOnlySummit.id,
      userId: participant.id,
      role: "participant",
      status: "invited",
    }),
    upsertEventRole({
      eventId: draftEvent.id,
      userId: organizer.id,
      role: "organizer",
      status: "accepted",
    }),
    upsertEventRole({
      eventId: deletedEvent.id,
      userId: organizer.id,
      role: "organizer",
      status: "accepted",
    }),
  ]);

  // Ticket for participant on demo-hackathon-2026
  const existingTicket = await prisma.ticket.findFirst({
    where: { eventRoleId: participantRole.id },
  });
  if (!existingTicket) {
    await prisma.ticket.create({
      data: {
        eventRoleId: participantRole.id,
        qrCode: generateTicketQrCode(),
      },
    });
  }

  // Teams, Submissions & Judge Assignments for scoping tests (#40, #42, #43)
  const demoTeam = await prisma.team.upsert({
    where: { id: DEMO_TEAM_ID },
    update: {
      eventId: demoHackathon.id,
      name: "Demo Builders",
      captainId: participant.id,
    },
    create: {
      id: DEMO_TEAM_ID,
      eventId: demoHackathon.id,
      name: "Demo Builders",
      captainId: participant.id,
    },
  });

  await prisma.teamMember.upsert({
    where: {
      teamId_userId: {
        teamId: demoTeam.id,
        userId: participant.id,
      },
    },
    update: {},
    create: {
      teamId: demoTeam.id,
      userId: participant.id,
    },
  });

  const judgingTeam = await prisma.team.upsert({
    where: { id: JUDGING_TEAM_ID },
    update: {
      eventId: judgingHackathon.id,
      name: "Judging Finalists",
      captainId: participant.id,
      locked: true,
    },
    create: {
      id: JUDGING_TEAM_ID,
      eventId: judgingHackathon.id,
      name: "Judging Finalists",
      captainId: participant.id,
      locked: true,
    },
  });

  await prisma.teamMember.upsert({
    where: {
      teamId_userId: {
        teamId: judgingTeam.id,
        userId: participant.id,
      },
    },
    update: {},
    create: {
      teamId: judgingTeam.id,
      userId: participant.id,
    },
  });

  const demoSubmission = await prisma.submission.upsert({
    where: { id: DEMO_SUBMISSION_ID },
    update: {
      teamId: demoTeam.id,
      eventId: demoHackathon.id,
      title: "Panelist Demo Project",
      stage: "submitted",
      submittedAt: SEED_ATTESTED_AT,
    },
    create: {
      id: DEMO_SUBMISSION_ID,
      teamId: demoTeam.id,
      eventId: demoHackathon.id,
      title: "Panelist Demo Project",
      description: "Open-source event judging assistant.",
      repoUrl: "https://github.com/FasterApiWeb/panelist",
      stage: "submitted",
      submittedAt: SEED_ATTESTED_AT,
      consentFlags: { sponsorContactConsent: false },
    },
  });

  const judgingSubmission = await prisma.submission.upsert({
    where: { id: JUDGING_SUBMISSION_ID },
    update: {
      teamId: judgingTeam.id,
      eventId: judgingHackathon.id,
      title: "Cross-Event Isolated App",
      stage: "submitted",
      submittedAt: SEED_ATTESTED_AT,
    },
    create: {
      id: JUDGING_SUBMISSION_ID,
      teamId: judgingTeam.id,
      eventId: judgingHackathon.id,
      title: "Cross-Event Isolated App",
      description: "Submission used to verify per-event judge assignment scoping.",
      repoUrl: "https://github.com/FasterApiWeb/panelist",
      stage: "submitted",
      submittedAt: SEED_ATTESTED_AT,
      consentFlags: { sponsorContactConsent: false },
    },
  });

  await Promise.all([
    prisma.submissionTrack.upsert({
      where: {
        submissionId_trackId: {
          submissionId: demoSubmission.id,
          trackId: demoGeneralTrack.id,
        },
      },
      update: {},
      create: {
        submissionId: demoSubmission.id,
        trackId: demoGeneralTrack.id,
      },
    }),
    prisma.submissionTrack.upsert({
      where: {
        submissionId_trackId: {
          submissionId: demoSubmission.id,
          trackId: demoSponsorTrack.id,
        },
      },
      update: {},
      create: {
        submissionId: demoSubmission.id,
        trackId: demoSponsorTrack.id,
      },
    }),
    prisma.submissionTrack.upsert({
      where: {
        submissionId_trackId: {
          submissionId: judgingSubmission.id,
          trackId: judgingGeneralTrack.id,
        },
      },
      update: {},
      create: {
        submissionId: judgingSubmission.id,
        trackId: judgingGeneralTrack.id,
      },
    }),
    prisma.submissionTrack.upsert({
      where: {
        submissionId_trackId: {
          submissionId: judgingSubmission.id,
          trackId: judgingSponsorTrack.id,
        },
      },
      update: {},
      create: {
        submissionId: judgingSubmission.id,
        trackId: judgingSponsorTrack.id,
      },
    }),
  ]);

  await Promise.all([
    prisma.assignment.upsert({
      where: {
        judgeId_submissionId_trackId: {
          judgeId: judge.id,
          submissionId: demoSubmission.id,
          trackId: demoGeneralTrack.id,
        },
      },
      update: {},
      create: {
        judgeId: judge.id,
        submissionId: demoSubmission.id,
        trackId: demoGeneralTrack.id,
        status: "pending",
      },
    }),
    prisma.assignment.upsert({
      where: {
        judgeId_submissionId_trackId: {
          judgeId: judge.id,
          submissionId: judgingSubmission.id,
          trackId: judgingGeneralTrack.id,
        },
      },
      update: {},
      create: {
        judgeId: judge.id,
        submissionId: judgingSubmission.id,
        trackId: judgingGeneralTrack.id,
        status: "pending",
      },
    }),
    prisma.assignment.upsert({
      where: {
        judgeId_submissionId_trackId: {
          judgeId: sponsorRep.id,
          submissionId: judgingSubmission.id,
          trackId: judgingSponsorTrack.id,
        },
      },
      update: {},
      create: {
        judgeId: sponsorRep.id,
        submissionId: judgingSubmission.id,
        trackId: judgingSponsorTrack.id,
        status: "pending",
      },
    }),
  ]);

  console.log("Seed complete:");
  console.log(
    `  Users: ${[
      admin.email,
      organizer.email,
      coOrganizer.email,
      judge.email,
      multiRole.email,
      participant.email,
      mentor.email,
      speaker.email,
      sponsorRep.email,
      unattested.email,
    ].join(", ")}`,
  );
  console.log(
    `  Events: ${[
      demoHackathon.slug,
      judgingHackathon.slug,
      inviteOnlySummit.slug,
      draftEvent.slug,
      deletedEvent.slug,
    ].join(", ")}`,
  );
  console.log(
    `  Tracks: ${[
      demoGeneralTrack.name,
      demoSponsorTrack.name,
      judgingGeneralTrack.name,
      judgingSponsorTrack.name,
    ].join(", ")}`,
  );
  console.log(`  Organization: ${org.name}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
