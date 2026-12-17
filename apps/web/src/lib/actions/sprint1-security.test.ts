import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  mockPrisma,
  mockDbUser,
  mockEnsureDbUser,
} from "./__mocks__/setup";

vi.mock("next/headers", () => ({
  headers: vi
    .fn()
    .mockResolvedValue(new Headers({ "x-real-ip": "198.51.100.10" })),
}));

import { issueTicket, checkIn } from "./tickets";
import { createSubmission, updateSubmission } from "./submissions";
import { castVote } from "./audience-vote";
import { requestMentor } from "./mentors";
import { issueCertificate, revokeCertificate } from "./certificates";
import { submitSponsorshipRequest } from "./sponsors";
import { askQuestion, answerQuestion, upvoteQuestion } from "./qa";
import { TICKET_QR_REGEX } from "@/lib/auth-rbac";
import { RATE_LIMIT_TIERS, resetInMemoryRateLimiter } from "@/lib/rate-limit";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_EVENT_ID = "99999999-9999-4999-8999-999999999999";
const ROLE_ID = "22222222-2222-4222-8222-222222222222";
const TRACK_ID = "33333333-3333-4333-8333-333333333333";
const SUB_ID = "44444444-4444-4444-8444-444444444444";
const TEAM_ID = "55555555-5555-4555-8555-555555555555";
const QUESTION_ID_1 = "66666666-6666-4666-8666-666666666661";
const QUESTION_ID_2 = "66666666-6666-4666-8666-666666666662";
const CERT_ID = "77777777-7777-4777-8777-777777777777";
const TARGET_USER_ID = "88888888-8888-4888-8888-888888888888";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
  mockPrisma.auditLog.create.mockResolvedValue({});
  resetInMemoryRateLimiter();
});

describe("tickets.ts security (SEC-F12 / SEC-F18)", () => {
  it("issues >=128-bit PNL- 32 hex char QR codes and blocks deleted events", async () => {
    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID,
      status: "accepted",
      event: { id: EVENT_ID, slug: "hack", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "org-role" });
    mockPrisma.ticket.findFirst.mockResolvedValue(null);
    mockPrisma.ticket.create.mockResolvedValue({});

    const res = await issueTicket(ROLE_ID);
    expect(res.success).toBe(true);
    expect(res.qrCode).toMatch(TICKET_QR_REGEX);

    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID,
      status: "accepted",
      event: { id: EVENT_ID, slug: "hack", deletedAt: new Date() },
    });
    const deletedRes = await issueTicket(ROLE_ID);
    expect(deletedRes.error).toBe("Role not found");
  });

  it("blocks cross-event ticket check-in and enforces check-in rate limit", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "hack" });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "org-role" });
    mockPrisma.ticket.findFirst.mockResolvedValue({
      id: "t1",
      checkedInAt: null,
      eventRole: { eventId: OTHER_EVENT_ID, user: { name: "Alice" } },
    });

    const crossEvent = await checkIn("PNL-" + "A".repeat(32), EVENT_ID);
    expect(crossEvent.error).toBe("Ticket not for this event");
    expect(mockPrisma.ticket.update).not.toHaveBeenCalled();

    mockPrisma.ticket.findFirst.mockResolvedValue(null);
    for (let i = 1; i < RATE_LIMIT_TIERS.mutation_action.limit; i++) {
      await checkIn("PNL-" + "A".repeat(32), EVENT_ID);
    }
    const throttled = await checkIn("PNL-" + "A".repeat(32), EVENT_ID);
    expect(throttled.error).toBe(
      "Check-in rate limit exceeded. Please try again shortly.",
    );
  });
});

describe("submissions.ts IDOR & XSS validation (SEC-F07 / SEC-F08)", () => {
  it("rejects trackIds belonging to another event in createSubmission", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "live",
      lateSubmissionsOk: false,
    });
    mockPrisma.team.findFirst.mockResolvedValue({ id: TEAM_ID });
    mockPrisma.submission.findFirst.mockResolvedValue(null);
    mockPrisma.track.count.mockResolvedValue(0);

    const fd = new FormData();
    fd.set("title", "My Project");
    fd.set("repoUrl", "https://github.com/org/repo");
    fd.append("trackIds", TRACK_ID);

    const res = await createSubmission(EVENT_ID, fd);
    expect(res.error).toBe(
      "One or more selected tracks do not belong to this event",
    );
    expect(mockPrisma.submission.create).not.toHaveBeenCalled();
  });

  it("rejects javascript: URL in createSubmission and updateSubmission via Zod", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "live",
      lateSubmissionsOk: false,
    });
    mockPrisma.team.findFirst.mockResolvedValue({ id: TEAM_ID });
    mockPrisma.submission.findFirst.mockResolvedValue(null);

    const createFd = new FormData();
    createFd.set("title", "My Project");
    createFd.set("demoUrl", "javascript:alert(1)");
    createFd.append("trackIds", TRACK_ID);

    const createRes = await createSubmission(EVENT_ID, createFd);
    expect(createRes.error).toBe("URL must start with http:// or https://");

    mockPrisma.submission.findUnique.mockResolvedValue({
      id: SUB_ID,
      title: "Old Title",
      description: null,
      repoUrl: null,
      demoUrl: null,
      videoUrl: null,
      team: { members: [{ userId: mockDbUser.id }] },
      event: { id: EVENT_ID, slug: "hack", status: "live", deletedAt: null },
    });

    const updateFd = new FormData();
    updateFd.set("title", "Updated");
    updateFd.set("videoUrl", "data:text/html,<script>alert(1)</script>");

    const updateRes = await updateSubmission(SUB_ID, updateFd);
    expect(updateRes.error).toBe("URL must start with http:// or https://");
    expect(mockPrisma.submission.update).not.toHaveBeenCalled();
  });
});

describe("audience-vote.ts cross-event IDOR & deletedAt (SEC-F07 / SEC-F18)", () => {
  it("blocks voting on a submission from a different event and ignores caller-supplied slug", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      status: "judging",
      slug: "real-slug",
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID });
    mockPrisma.submission.findFirst.mockResolvedValue(null);

    const res = await castVote(EVENT_ID, SUB_ID, "spoofed-slug");
    expect(res.error).toBe("Submission not found in this event");
    expect(mockPrisma.audienceVote.create).not.toHaveBeenCalled();
  });
});

describe("mentors.ts cross-event team IDOR (SEC-F07)", () => {
  it("rejects requestMentor when team belongs to a different event", async () => {
    mockPrisma.team.findUnique.mockResolvedValue({
      id: TEAM_ID,
      eventId: OTHER_EVENT_ID,
      members: [{ userId: mockDbUser.id }],
      event: { id: OTHER_EVENT_ID, slug: "other", status: "live", deletedAt: null },
    });

    const res = await requestMentor(EVENT_ID, TEAM_ID, "Need API help");
    expect(res.error).toBe("Team does not belong to this event");
    expect(mockPrisma.mentorRequest.create).not.toHaveBeenCalled();
  });
});

describe("certificates.ts cross-event & authz checks (SEC-F18 / SEC-F23)", () => {
  it("rejects issuing certificate to user without accepted role or with track from wrong event", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "hack" });
    mockPrisma.eventRole.findFirst
      .mockResolvedValueOnce({ id: "org-role" }) // requireOrganizerOrFail
      .mockResolvedValueOnce(null); // recipientRole

    const noRole = await issueCertificate(EVENT_ID, {
      userId: TARGET_USER_ID,
      kind: "winner",
    });
    expect(noRole.error).toBe("User does not hold an accepted role in this event");

    mockPrisma.eventRole.findFirst
      .mockResolvedValueOnce({ id: "org-role" })
      .mockResolvedValueOnce({ id: "recip-role" });
    mockPrisma.track.findFirst.mockResolvedValue(null);

    const badTrack = await issueCertificate(EVENT_ID, {
      userId: TARGET_USER_ID,
      kind: "winner",
      trackId: TRACK_ID,
    });
    expect(badTrack.error).toBe("Track does not belong to this event");
  });

  it("rejects revoking certificate on soft-deleted event or by non-organizer", async () => {
    mockPrisma.certificate.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", deletedAt: new Date() },
    });
    const deletedRes = await revokeCertificate(CERT_ID, "Mistake");
    expect(deletedRes.error).toBe("Certificate not found");

    mockPrisma.certificate.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);
    const unauthRes = await revokeCertificate(CERT_ID, "Mistake");
    expect(unauthRes.error).toBe("Not authorized");
  });
});

describe("sponsors.ts public visibility & rate-limit (SEC-F15)", () => {
  it("rejects sponsorship requests on draft/invite_only/deleted events and duplicates", async () => {
    mockPrisma.event.findFirst.mockResolvedValue(null);
    const hiddenRes = await submitSponsorshipRequest(EVENT_ID, {
      orgName: "Acme",
      contact: "biz@acme.com",
      tier: "Gold",
    });
    expect(hiddenRes.error).toBe("Event not found");

    mockPrisma.event.findFirst.mockResolvedValue({ slug: "hack" });
    mockPrisma.sponsorshipRequest.findFirst.mockResolvedValue({ id: "dup-1" });
    const dupRes = await submitSponsorshipRequest(EVENT_ID, {
      orgName: "Acme",
      contact: "biz@acme.com",
      tier: "Gold",
    });
    expect(dupRes.error).toBe(
      "A pending sponsorship request for this organization already exists",
    );
  });

  it("rate-limits unauthenticated sponsorship spam", async () => {
    mockPrisma.event.findFirst.mockResolvedValue({ slug: "hack" });
    mockPrisma.sponsorshipRequest.findFirst.mockResolvedValue(null);
    mockPrisma.sponsorshipRequest.create.mockResolvedValue({});

    for (let i = 0; i < RATE_LIMIT_TIERS.mutation_action.limit; i++) {
      const ok = await submitSponsorshipRequest(EVENT_ID, {
        orgName: `Org ${i}`,
        contact: "biz@example.com",
        tier: "Silver",
      });
      expect(ok.success).toBe(true);
    }

    const blocked = await submitSponsorshipRequest(EVENT_ID, {
      orgName: "Spam Org",
      contact: "spam@example.com",
      tier: "Silver",
    });
    expect(blocked.error).toBe("Too many requests. Try again later.");
  });
});

describe("qa.ts visibility, accepted role, and upvote deduplication (SEC-F21)", () => {
  it("blocks outsiders and unaccepted roles from asking or upvoting on invite_only events", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "private-hack",
      status: "open",
      visibility: "invite_only",
      ownerId: "owner-1",
      deletedAt: null,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([]);

    const askOutsider = await askQuestion(EVENT_ID, "Secret schedule?");
    expect(askOutsider.error).toBe("Event not found");

    // Invited but not yet accepted
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { role: "participant", status: "invited" },
    ]);
    const askInvited = await askQuestion(EVENT_ID, "Can I ask before accepting?");
    expect(askInvited.error).toBe("Must be part of this event");
  });

  it("prevents participants from answering questions", async () => {
    mockPrisma.question.findUnique.mockResolvedValue({
      id: QUESTION_ID_1,
      eventId: EVENT_ID,
      event: { id: EVENT_ID, slug: "hack", deletedAt: null, ownerId: "owner-1" },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);

    const res = await answerQuestion(QUESTION_ID_1, "Fake answer");
    expect(res.error).toBe("Only organizers, judges, and mentors can answer");
  });

  it("deduplicates upvotes per user per question", async () => {
    mockPrisma.question.findUnique.mockResolvedValue({
      id: QUESTION_ID_2,
      eventId: EVENT_ID,
      event: {
        id: EVENT_ID,
        slug: "hack",
        status: "open",
        visibility: "public",
        ownerId: "owner-1",
        deletedAt: null,
      },
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { role: "participant", status: "accepted" },
    ]);
    mockPrisma.question.update.mockResolvedValue({});

    const first = await upvoteQuestion(QUESTION_ID_2);
    expect(first.success).toBe(true);

    const second = await upvoteQuestion(QUESTION_ID_2);
    expect(second.error).toBe("You have already upvoted this question");
  });
});
