import { randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SEED_ATTESTED_AT = new Date("2026-01-01T00:00:00.000Z");

function generateTicketQrCode(): string {
  return `PNL-${randomBytes(16).toString("hex").toUpperCase()}`;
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
  } else if (!track.rubricId) {
    track = await prisma.track.update({
      where: { id: track.id },
      data: { rubricId },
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
  console.log("Seeding database...");

  const admin = await prisma.user.upsert({
    where: { email: "admin@panelist.dev" },
    update: {
      emailVerified: true,
      attested18PlusAt: SEED_ATTESTED_AT,
      isAdmin: true,
    },
    create: {
      email: "admin@panelist.dev",
      emailVerified: true,
      attested18PlusAt: SEED_ATTESTED_AT,
      name: "Admin User",
      handle: "admin",
      isAdmin: true,
    },
  });

  await prisma.profile.upsert({
    where: { userId: admin.id },
    update: {},
    create: {
      userId: admin.id,
      headline: "Platform Administrator",
      bio: "Demo admin account for local development.",
      skills: ["administration", "event-management"],
      visibility: "public",
    },
  });

  const organizer = await prisma.user.upsert({
    where: { email: "organizer@panelist.dev" },
    update: {
      emailVerified: true,
      attested18PlusAt: SEED_ATTESTED_AT,
    },
    create: {
      email: "organizer@panelist.dev",
      emailVerified: true,
      attested18PlusAt: SEED_ATTESTED_AT,
      name: "Demo Organizer",
      handle: "organizer",
    },
  });

  await prisma.profile.upsert({
    where: { userId: organizer.id },
    update: {},
    create: {
      userId: organizer.id,
      headline: "Hackathon Organizer",
      bio: "Runs demo events for local development.",
      skills: ["organizing", "community"],
      visibility: "public",
    },
  });

  const judge = await prisma.user.upsert({
    where: { email: "judge@panelist.dev" },
    update: {
      emailVerified: true,
      attested18PlusAt: SEED_ATTESTED_AT,
    },
    create: {
      email: "judge@panelist.dev",
      emailVerified: true,
      attested18PlusAt: SEED_ATTESTED_AT,
      name: "Demo Judge",
      handle: "judge",
    },
  });

  const participant = await prisma.user.upsert({
    where: { email: "participant@panelist.dev" },
    update: {
      emailVerified: true,
      attested18PlusAt: SEED_ATTESTED_AT,
    },
    create: {
      email: "participant@panelist.dev",
      emailVerified: true,
      attested18PlusAt: SEED_ATTESTED_AT,
      name: "Demo Participant",
      handle: "participant",
    },
  });

  const hackathon = await prisma.event.upsert({
    where: { slug: "demo-hackathon-2026" },
    update: {},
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
      topics: ["ai", "web3", "sustainability"],
      fields: ["software", "hardware", "design"],
      leaderboardVisibility: "after_judging",
      appealsEnabled: true,
    },
  });

  const conference = await prisma.event.upsert({
    where: { slug: "demo-conference-2026" },
    update: {},
    create: {
      ownerId: organizer.id,
      name: "Demo Conference 2026",
      slug: "demo-conference-2026",
      type: "conference",
      status: "draft",
      description:
        "A demo conference for testing CFP, talks, and scheduling features.",
      startsAt: new Date("2027-01-20T10:00:00Z"),
      endsAt: new Date("2027-01-21T18:00:00Z"),
      timezone: "America/Los_Angeles",
      location: "Online",
      isOnline: true,
      capacity: 500,
      visibility: "public",
      topics: ["devtools", "open-source"],
    },
  });

  const org = await prisma.organization.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: { ownerId: organizer.id },
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      ownerId: organizer.id,
      name: "Demo Corp",
      domain: "democorp.dev",
      verified: true,
    },
  });

  const existingSponsor = await prisma.sponsor.findFirst({
    where: { eventId: hackathon.id, organizationId: org.id },
  });
  const sponsor =
    existingSponsor ??
    (await prisma.sponsor.create({
      data: {
        eventId: hackathon.id,
        organizationId: org.id,
        tier: "gold",
      },
    }));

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

  const track = await ensureTrackWithRubric({
    eventId: hackathon.id,
    name: "General",
    prize: "$1,000 Grand Prize",
    criteria: defaultCriteria,
  });

  const aiTrack = await ensureTrackWithRubric({
    eventId: hackathon.id,
    name: "AI & ML",
    prize: "$500 Best AI Project",
    sponsorId: sponsor.id,
    criteria: defaultCriteria,
  });

  await prisma.eventRole.upsert({
    where: {
      eventId_userId_role: {
        eventId: hackathon.id,
        userId: organizer.id,
        role: "organizer",
      },
    },
    update: { status: "accepted" },
    create: {
      eventId: hackathon.id,
      userId: organizer.id,
      role: "organizer",
      status: "accepted",
    },
  });

  await prisma.eventRole.upsert({
    where: {
      eventId_userId_role: {
        eventId: hackathon.id,
        userId: judge.id,
        role: "judge",
      },
    },
    update: { status: "accepted" },
    create: {
      eventId: hackathon.id,
      userId: judge.id,
      role: "judge",
      status: "accepted",
    },
  });

  const participantRole = await prisma.eventRole.upsert({
    where: {
      eventId_userId_role: {
        eventId: hackathon.id,
        userId: participant.id,
        role: "participant",
      },
    },
    update: { status: "accepted" },
    create: {
      eventId: hackathon.id,
      userId: participant.id,
      role: "participant",
      status: "accepted",
    },
  });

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

  console.log("Seed complete:");
  console.log(`  Users: admin, organizer, judge, participant`);
  console.log(`  Events: ${hackathon.slug}, ${conference.slug}`);
  console.log(`  Tracks: ${track.name}, ${aiTrack.name}`);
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
