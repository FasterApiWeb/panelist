import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  const admin = await prisma.user.upsert({
    where: { email: "admin@panelist.dev" },
    update: {},
    create: {
      email: "admin@panelist.dev",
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
    update: {},
    create: {
      email: "organizer@panelist.dev",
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
    update: {},
    create: {
      email: "judge@panelist.dev",
      name: "Demo Judge",
      handle: "judge",
    },
  });

  const participant = await prisma.user.upsert({
    where: { email: "participant@panelist.dev" },
    update: {},
    create: {
      email: "participant@panelist.dev",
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

  const track = await prisma.track.upsert({
    where: {
      eventId_name: { eventId: hackathon.id, name: "General" },
    },
    update: {},
    create: {
      eventId: hackathon.id,
      name: "General",
      description: "Open track — build anything!",
    },
  });

  const aiTrack = await prisma.track.upsert({
    where: {
      eventId_name: { eventId: hackathon.id, name: "AI & ML" },
    },
    update: {},
    create: {
      eventId: hackathon.id,
      name: "AI & ML",
      description: "Projects using artificial intelligence or machine learning.",
    },
  });

  await prisma.rubric.upsert({
    where: {
      trackId_criterion: { trackId: track.id, criterion: "Innovation" },
    },
    update: {},
    create: {
      trackId: track.id,
      criterion: "Innovation",
      maxScore: 10,
      weight: 1.0,
      description: "How novel and creative is the idea?",
    },
  });

  await prisma.rubric.upsert({
    where: {
      trackId_criterion: { trackId: track.id, criterion: "Execution" },
    },
    update: {},
    create: {
      trackId: track.id,
      criterion: "Execution",
      maxScore: 10,
      weight: 1.0,
      description: "How well was the project built? Does it work?",
    },
  });

  await prisma.rubric.upsert({
    where: {
      trackId_criterion: { trackId: track.id, criterion: "Impact" },
    },
    update: {},
    create: {
      trackId: track.id,
      criterion: "Impact",
      maxScore: 10,
      weight: 0.8,
      description: "What is the potential real-world impact?",
    },
  });

  await prisma.eventRole.upsert({
    where: {
      userId_eventId: { userId: organizer.id, eventId: hackathon.id },
    },
    update: {},
    create: {
      userId: organizer.id,
      eventId: hackathon.id,
      role: "organizer",
    },
  });

  await prisma.eventRole.upsert({
    where: {
      userId_eventId: { userId: judge.id, eventId: hackathon.id },
    },
    update: {},
    create: {
      userId: judge.id,
      eventId: hackathon.id,
      role: "judge",
    },
  });

  await prisma.eventRole.upsert({
    where: {
      userId_eventId: { userId: participant.id, eventId: hackathon.id },
    },
    update: {},
    create: {
      userId: participant.id,
      eventId: hackathon.id,
      role: "participant",
    },
  });

  const org = await prisma.organization.upsert({
    where: { id: "00000000-0000-0000-0000-000000000001" },
    update: {},
    create: {
      id: "00000000-0000-0000-0000-000000000001",
      name: "Demo Corp",
      domain: "democorp.dev",
      verified: true,
    },
  });

  await prisma.sponsor.upsert({
    where: {
      eventId_organizationId: {
        eventId: hackathon.id,
        organizationId: org.id,
      },
    },
    update: {},
    create: {
      eventId: hackathon.id,
      organizationId: org.id,
      tier: "gold",
    },
  });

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
