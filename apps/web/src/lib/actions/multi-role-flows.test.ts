import { describe, it, expect, beforeEach } from "vitest";
import {
  mockPrisma,
  mockDbUser,
  mockDbUser2,
  mockEnsureDbUser,
} from "./__mocks__/setup";
import {
  acceptInvitation,
  inviteToEvent,
  registerForEvent,
  updateRoleStatus,
} from "./registration";
import { scoreSubmission } from "./judging";
import { submitComparison } from "./comparisons";
import { claimMentorRequest, completeMentorRequest } from "./mentors";
import { confirmSponsor } from "./sponsors";
import { bulkIssueTickets, checkIn, issueTicket } from "./tickets";
import { bulkIssueCertificates, issueCertificate } from "./certificates";
import {
  findRoleConflict,
  TICKET_QR_REGEX,
  type InvitableRole,
  type SelfRegistrationRole,
} from "@/lib/auth-rbac";
import {
  canManageOrgSponsorProfile,
  canRepresentOrganization,
  canSponsorRepJudgeTrack,
  canViewWinnerContact,
} from "@/lib/sponsors";
import {
  getLeaderboardAccess,
  resolveUserEventRoles,
  type EventRoleType,
} from "@/lib/visibility";
import { resetInMemoryRateLimiter } from "@/lib/rate-limit";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const ROLE_ID_1 = "22222222-2222-4222-8222-222222222221";
const ROLE_ID_2 = "22222222-2222-4222-8222-222222222222";
const ROLE_ID_3 = "22222222-2222-4222-8222-222222222223";
const TRACK_GENERAL_ID = "33333333-3333-4333-8333-333333333331";
const TRACK_SPONSOR_ID = "33333333-3333-4333-8333-333333333332";
const TRACK_OTHER_SPONSOR_ID = "33333333-3333-4333-8333-333333333333";
const SPONSOR_ID = "44444444-4444-4444-8444-444444444441";
const OTHER_SPONSOR_ID = "44444444-4444-4444-8444-444444444442";
const ORG_ID = "55555555-5555-4555-8555-555555555551";
const ASSIGNMENT_ID = "66666666-6666-4666-8666-666666666661";
const CRITERION_ID = "77777777-7777-4777-8777-777777777771";
const SUB_1_ID = "88888888-8888-4888-8888-888888888881";
const SUB_2_ID = "88888888-8888-4888-8888-888888888882";
const MENTOR_REQ_ID = "99999999-9999-4999-8999-999999999991";

const OWNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const MULTI_USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";

function attestedUser(overrides: Partial<typeof mockDbUser> = {}) {
  return {
    ...mockDbUser,
    attested18PlusAt: new Date("2026-01-01T00:00:00Z"),
    dob: null,
    ...overrides,
  };
}

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(attestedUser());
  mockPrisma.auditLog.create.mockResolvedValue({});
  resetInMemoryRateLimiter();
});

describe("Multi-Role Combination 1: judge + mentor", () => {
  it("allows an existing judge to add mentor via self-signup and via organizer invite", async () => {
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: MULTI_USER_ID }));
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "multi-hack",
      status: "open",
      visibility: "public",
      capacity: null,
      ownerId: OWNER_ID,
      minAge: 18,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: ROLE_ID_1, role: "judge", status: "accepted" },
    ]);
    mockPrisma.eventRole.create.mockResolvedValue({
      id: ROLE_ID_2,
      role: "mentor",
      status: "applied",
    });

    const selfReg = await registerForEvent(EVENT_ID, "mentor", {
      attested18Plus: true,
    });
    expect(selfReg).toEqual({ success: true });
    expect(mockPrisma.eventRole.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventId: EVENT_ID,
          userId: MULTI_USER_ID,
          role: "mentor",
          status: "applied",
        }),
      }),
    );

    // Organizer invites an existing judge as mentor, and judge accepts
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: OWNER_ID }));
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "multi-hack",
      ownerId: OWNER_ID,
    });
    mockPrisma.eventRole.findMany
      .mockResolvedValueOnce([{ role: "organizer", status: "accepted" }])
      .mockResolvedValueOnce([{ id: ROLE_ID_1, role: "judge", status: "accepted" }]);
    mockPrisma.user.findUnique.mockResolvedValue({ id: MULTI_USER_ID });
    mockPrisma.eventRole.create.mockResolvedValue({
      id: ROLE_ID_2,
      role: "mentor",
      status: "invited",
    });

    const invited = await inviteToEvent(EVENT_ID, "multi@example.com", "mentor");
    expect(invited).toEqual({ success: true });

    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: MULTI_USER_ID }));
    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID_2,
      eventId: EVENT_ID,
      userId: MULTI_USER_ID,
      role: "mentor",
      status: "invited",
      event: {
        id: EVENT_ID,
        slug: "multi-hack",
        ownerId: OWNER_ID,
        deletedAt: null,
        minAge: 18,
      },
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: ROLE_ID_1, role: "judge", status: "accepted" },
      { id: ROLE_ID_2, role: "mentor", status: "invited" },
    ]);
    mockPrisma.eventRole.update.mockResolvedValue({ id: ROLE_ID_2, status: "accepted" });

    const accepted = await acceptInvitation(ROLE_ID_2, { attested18Plus: true });
    expect(accepted).toEqual({ success: true });
  });

  it("allows judge+mentor to simultaneously score a submission AND claim/complete a mentor request", async () => {
    const resolved = resolveUserEventRoles(
      OWNER_ID,
      { id: MULTI_USER_ID, isAdmin: false },
      [
        { role: "judge", status: "accepted" },
        { role: "mentor", status: "accepted" },
      ],
    );
    expect(resolved.isJudge).toBe(true);
    expect(resolved.isMentor).toBe(true);
    expect(resolved.isOrganizer).toBe(false);
    expect(resolved.acceptedRoles).toEqual(["judge", "mentor"]);

    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: MULTI_USER_ID }));

    // 1. Score assigned submission
    mockPrisma.assignment.findUnique.mockResolvedValue({
      id: ASSIGNMENT_ID,
      judgeId: MULTI_USER_ID,
      submission: {
        eventId: EVENT_ID,
        event: { slug: "multi-hack", status: "judging", deletedAt: null },
      },
      track: {
        id: TRACK_GENERAL_ID,
        sponsorId: null,
        rubric: {
          criteria: [
            { id: CRITERION_ID, name: "Innovation", min: 1, max: 10, weight: 100 },
          ],
        },
      },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce(null); // not sponsor_rep
    mockPrisma.score.upsert.mockResolvedValue({});
    mockPrisma.assignment.update.mockResolvedValue({});

    const scoreRes = await scoreSubmission(ASSIGNMENT_ID, [
      { criterionId: CRITERION_ID, value: 9 },
    ]);
    expect(scoreRes).toEqual({ success: true });

    // 2. Claim & complete mentor request on the same event
    mockPrisma.mentorRequest.findUnique.mockResolvedValueOnce({
      id: MENTOR_REQ_ID,
      eventId: EVENT_ID,
      status: "pending",
      mentorId: null,
      event: { id: EVENT_ID, slug: "multi-hack", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({
      id: ROLE_ID_2,
      role: "mentor",
      status: "accepted",
    });
    mockPrisma.mentorRequest.update.mockResolvedValueOnce({
      id: MENTOR_REQ_ID,
      status: "in_progress",
      mentorId: MULTI_USER_ID,
    });

    const claimRes = await claimMentorRequest(MENTOR_REQ_ID);
    expect(claimRes).toEqual({ success: true });

    mockPrisma.mentorRequest.findUnique.mockResolvedValueOnce({
      id: MENTOR_REQ_ID,
      eventId: EVENT_ID,
      status: "in_progress",
      mentorId: MULTI_USER_ID,
      event: { slug: "multi-hack", deletedAt: null },
    });
    mockPrisma.mentorRequest.update.mockResolvedValueOnce({
      id: MENTOR_REQ_ID,
      status: "completed",
    });

    const completeRes = await completeMentorRequest(MENTOR_REQ_ID);
    expect(completeRes).toEqual({ success: true });
  });
});

describe("Multi-Role Combinations 2 & 6: organizer + judge / judge + organizer", () => {
  it("allows an event owner (organizer) to acquire judge via self-signup + approval and via invite", async () => {
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: OWNER_ID }));
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "multi-hack",
      status: "open",
      visibility: "public",
      capacity: null,
      ownerId: OWNER_ID,
      minAge: 18,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: ROLE_ID_1, role: "organizer", status: "accepted" },
    ]);
    mockPrisma.eventRole.create.mockResolvedValue({
      id: ROLE_ID_2,
      role: "judge",
      status: "applied",
    });

    const regRes = await registerForEvent(EVENT_ID, "judge", {
      attested18Plus: true,
    });
    expect(regRes).toEqual({ success: true });

    // Owner approves their own judge application
    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID_2,
      eventId: EVENT_ID,
      userId: OWNER_ID,
      role: "judge",
      status: "applied",
      event: { id: EVENT_ID, slug: "multi-hack", ownerId: OWNER_ID, deletedAt: null },
    });
    mockPrisma.eventRole.findMany
      .mockResolvedValueOnce([{ role: "organizer", status: "accepted" }])
      .mockResolvedValueOnce([
        { id: ROLE_ID_1, role: "organizer", status: "accepted" },
        { id: ROLE_ID_2, role: "judge", status: "applied" },
      ]);
    mockPrisma.eventRole.update.mockResolvedValue({ id: ROLE_ID_2, status: "accepted" });

    const approveRes = await updateRoleStatus(ROLE_ID_2, "accepted");
    expect(approveRes).toEqual({ success: true });

    // Also verify existing judge can be invited as co_organizer
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "multi-hack",
      ownerId: OWNER_ID,
    });
    mockPrisma.eventRole.findMany
      .mockResolvedValueOnce([{ role: "organizer", status: "accepted" }])
      .mockResolvedValueOnce([{ id: ROLE_ID_1, role: "judge", status: "accepted" }]);
    mockPrisma.user.findUnique.mockResolvedValue({ id: MULTI_USER_ID });
    mockPrisma.eventRole.create.mockResolvedValue({
      id: ROLE_ID_3,
      role: "co_organizer",
      status: "invited",
    });

    const coOrgInvite = await inviteToEvent(
      EVENT_ID,
      "judge@example.com",
      "co_organizer",
    );
    expect(coOrgInvite).toEqual({ success: true });

    const resolved = resolveUserEventRoles(
      OWNER_ID,
      { id: OWNER_ID, isAdmin: false },
      [
        { role: "organizer", status: "accepted" },
        { role: "judge", status: "accepted" },
      ],
    );
    expect(resolved.isOwner).toBe(true);
    expect(resolved.isOrganizer).toBe(true);
    expect(resolved.isJudge).toBe(true);
    expect(
      getLeaderboardAccess(
        { status: "judging", leaderboardVisibility: "hidden" },
        resolved,
      ),
    ).toEqual({ canViewSection: true, canViewRawScores: true });
  });
});

describe("Multi-Role Combination 3: judge + sponsor_rep", () => {
  it("allows combining judge and sponsor_rep and enforces strict sponsor track isolation", async () => {
    // Existing sponsor_rep self-applies as judge
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: MULTI_USER_ID }));
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "multi-hack",
      status: "open",
      visibility: "public",
      capacity: null,
      ownerId: OWNER_ID,
      minAge: 18,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: ROLE_ID_1, role: "sponsor_rep", status: "accepted" },
    ]);
    mockPrisma.eventRole.create.mockResolvedValue({
      id: ROLE_ID_2,
      role: "judge",
      status: "applied",
    });

    expect(
      await registerForEvent(EVENT_ID, "judge", { attested18Plus: true }),
    ).toEqual({ success: true });

    // Pure sponsor track scope checks
    expect(
      canSponsorRepJudgeTrack({
        isSponsorRepForEvent: true,
        actorSponsorIds: [SPONSOR_ID],
        trackSponsorId: SPONSOR_ID,
      }),
    ).toBe(true);
    expect(
      canSponsorRepJudgeTrack({
        isSponsorRepForEvent: true,
        actorSponsorIds: [SPONSOR_ID],
        trackSponsorId: null,
      }),
    ).toBe(false);
    expect(
      canSponsorRepJudgeTrack({
        isSponsorRepForEvent: true,
        actorSponsorIds: [SPONSOR_ID],
        trackSponsorId: OTHER_SPONSOR_ID,
      }),
    ).toBe(false);

    // scoreSubmission ALLOWED on confirmed sponsor track
    mockPrisma.assignment.findUnique.mockResolvedValueOnce({
      id: ASSIGNMENT_ID,
      judgeId: MULTI_USER_ID,
      submission: {
        eventId: EVENT_ID,
        event: { slug: "multi-hack", status: "judging", deletedAt: null },
      },
      track: {
        id: TRACK_SPONSOR_ID,
        sponsorId: SPONSOR_ID,
        rubric: {
          criteria: [
            { id: CRITERION_ID, name: "Fit", min: 1, max: 10, weight: 100 },
          ],
        },
      },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({ id: ROLE_ID_1 });
    mockPrisma.sponsor.findMany.mockResolvedValueOnce([{ id: SPONSOR_ID }]);
    mockPrisma.score.upsert.mockResolvedValueOnce({});
    mockPrisma.assignment.update.mockResolvedValueOnce({});

    expect(
      await scoreSubmission(ASSIGNMENT_ID, [{ criterionId: CRITERION_ID, value: 8 }]),
    ).toEqual({ success: true });

    // scoreSubmission DENIED on general (unlinked) track
    mockPrisma.assignment.findUnique.mockResolvedValueOnce({
      id: ASSIGNMENT_ID,
      judgeId: MULTI_USER_ID,
      submission: {
        eventId: EVENT_ID,
        event: { slug: "multi-hack", status: "judging", deletedAt: null },
      },
      track: {
        id: TRACK_GENERAL_ID,
        sponsorId: null,
        rubric: {
          criteria: [
            { id: CRITERION_ID, name: "Fit", min: 1, max: 10, weight: 100 },
          ],
        },
      },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({ id: ROLE_ID_1 });
    mockPrisma.sponsor.findMany.mockResolvedValueOnce([{ id: SPONSOR_ID }]);

    const blockedScore = await scoreSubmission(ASSIGNMENT_ID, [
      { criterionId: CRITERION_ID, value: 8 },
    ]);
    expect(blockedScore.error).toMatch(/confirmed sponsorship/i);

    // submitComparison DENIED on another sponsor's track
    mockPrisma.track.findUnique.mockResolvedValueOnce({
      eventId: EVENT_ID,
      sponsorId: OTHER_SPONSOR_ID,
      event: { slug: "multi-hack", status: "judging", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst
      .mockResolvedValueOnce({ id: ROLE_ID_2, role: "judge", status: "accepted" })
      .mockResolvedValueOnce({ id: ROLE_ID_1, role: "sponsor_rep", status: "accepted" })
      .mockResolvedValueOnce({ id: ROLE_ID_1 });
    mockPrisma.sponsor.findMany.mockResolvedValueOnce([{ id: SPONSOR_ID }]);

    const blockedComp = await submitComparison({
      trackId: TRACK_OTHER_SPONSOR_ID,
      winnerId: SUB_1_ID,
      loserId: SUB_2_ID,
    });
    expect(blockedComp.error).toMatch(/confirmed sponsorship/i);
  });
});

describe("Multi-Role Combination 4: organizer + judge + mentor (3 roles simultaneously)", () => {
  it("resolves all 3 roles simultaneously and issues individual & bulk certificates cleanly", async () => {
    const resolved = resolveUserEventRoles(
      OWNER_ID,
      { id: OWNER_ID, isAdmin: false },
      [
        { role: "organizer", status: "accepted" },
        { role: "judge", status: "accepted" },
        { role: "mentor", status: "accepted" },
      ],
    );
    expect(resolved.isOwner).toBe(true);
    expect(resolved.isOrganizer).toBe(true);
    expect(resolved.isJudge).toBe(true);
    expect(resolved.isMentor).toBe(true);
    expect(resolved.acceptedRoles).toEqual(["organizer", "judge", "mentor"]);

    // No conflicts when adding mentor on top of organizer + judge
    expect(
      findRoleConflict(
        "mentor",
        [
          { role: "organizer", status: "accepted" },
          { role: "judge", status: "accepted" },
        ],
        true,
      ),
    ).toBeNull();

    // Issue certificates for all 3 role kinds (organizing, judging, mentoring) cleanly
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: OWNER_ID }));
    for (const kind of ["organizing", "judging", "mentoring"] as const) {
      mockPrisma.event.findUnique.mockResolvedValueOnce({
        slug: "multi-hack",
      });
      mockPrisma.eventRole.findFirst
        .mockResolvedValueOnce({ id: ROLE_ID_1, role: "organizer", status: "accepted" })
        .mockResolvedValueOnce({ id: ROLE_ID_1 });
      mockPrisma.certificate.create.mockResolvedValueOnce({
        id: `cert-${kind}`,
        eventId: EVENT_ID,
        userId: OWNER_ID,
        kind,
      });

      const res = await issueCertificate(EVENT_ID, {
        userId: OWNER_ID,
        kind,
      });
      expect(res).toEqual({ success: true });
    }

    // Bulk issue certificates across organizing, judging, mentoring for the 3-role user
    for (const kind of ["organizing", "judging", "mentoring"] as const) {
      mockPrisma.event.findUnique.mockResolvedValueOnce({ slug: "multi-hack" });
      mockPrisma.eventRole.findFirst.mockResolvedValueOnce({
        id: ROLE_ID_1,
        role: "organizer",
        status: "accepted",
      });
      mockPrisma.eventRole.findMany.mockResolvedValueOnce([{ userId: OWNER_ID }]);
      mockPrisma.certificate.findMany.mockResolvedValueOnce([]);
      mockPrisma.certificate.createMany.mockResolvedValueOnce({ count: 1 });

      const bulkRes = await bulkIssueCertificates(EVENT_ID, kind);
      expect(bulkRes).toEqual({ success: true, count: 1 });
    }
  });
});

describe("Multi-Role Combination 5: organizer + sponsor_rep", () => {
  it("allows organizer to hold sponsor_rep, confirm sponsor, manage org, and view consented winner contact", async () => {
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: OWNER_ID }));
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "multi-hack",
      ownerId: OWNER_ID,
    });
    mockPrisma.eventRole.findMany
      .mockResolvedValueOnce([{ role: "organizer", status: "accepted" }])
      .mockResolvedValueOnce([{ id: ROLE_ID_1, role: "organizer", status: "accepted" }]);
    mockPrisma.user.findUnique.mockResolvedValue({ id: OWNER_ID });
    mockPrisma.eventRole.create.mockResolvedValue({
      id: ROLE_ID_2,
      role: "sponsor_rep",
      status: "invited",
    });

    expect(
      await inviteToEvent(EVENT_ID, "owner@example.com", "sponsor_rep"),
    ).toEqual({ success: true });

    const resolved = resolveUserEventRoles(
      OWNER_ID,
      { id: OWNER_ID, isAdmin: false },
      [
        { role: "organizer", status: "accepted" },
        { role: "sponsor_rep", status: "accepted" },
      ],
    );
    expect(resolved.isOrganizer).toBe(true);
    expect(resolved.isSponsorRep).toBe(true);

    // Can confirm sponsor on their event
    mockPrisma.sponsor.findUnique.mockResolvedValueOnce({
      id: SPONSOR_ID,
      organizationId: ORG_ID,
      status: "draft",
      event: { id: EVENT_ID, slug: "multi-hack", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({
      id: ROLE_ID_1,
      role: "organizer",
      status: "accepted",
    });
    mockPrisma.sponsor.update.mockResolvedValueOnce({
      id: SPONSOR_ID,
      status: "confirmed",
    });

    expect(await confirmSponsor(SPONSOR_ID)).toEqual({
      success: true,
      id: SPONSOR_ID,
    });

    // Org & consented winner contact checks
    expect(
      canManageOrgSponsorProfile({
        org: { ownerId: OWNER_ID },
        actor: { id: OWNER_ID, isAdmin: false },
        memberships: [],
      }),
    ).toBe(true);
    expect(
      canRepresentOrganization({
        org: { id: ORG_ID, ownerId: OWNER_ID },
        actor: { id: OWNER_ID, isAdmin: false },
        memberships: [],
      }),
    ).toBe(true);
    expect(
      canViewWinnerContact({
        event: { id: EVENT_ID, status: "results", deletedAt: null },
        sponsor: {
          id: SPONSOR_ID,
          eventId: EVENT_ID,
          organizationId: ORG_ID,
          status: "confirmed",
        },
        actor: {
          id: OWNER_ID,
          isAdmin: false,
          isEventOrganizer: true,
          isAcceptedEventSponsorRep: true,
          representedOrgIds: [ORG_ID],
        },
        submission: {
          eventId: EVENT_ID,
          consentFlags: {
            sponsorContactConsent: true,
            preferredContactMethod: "email",
          },
        },
        isWinner: true,
      }),
    ).toEqual({ allowed: true });
  });
});

describe("Negative Participant Conflict Matrix", () => {
  const blockedWithParticipant: EventRoleType[] = [
    "organizer",
    "co_organizer",
    "judge",
    "mentor",
    "sponsor_rep",
  ];

  it("blocks participant from combining with organizer, co_organizer, judge, mentor, and sponsor_rep in both directions", () => {
    for (const role of blockedWithParticipant) {
      expect(
        findRoleConflict(
          "participant",
          [{ role, status: "accepted" }],
          role === "organizer",
        ),
      ).toBe(role);

      expect(
        findRoleConflict(role, [{ role: "participant", status: "accepted" }], false),
      ).toBe("participant");
    }
  });

  it("blocks participant self-registration for judge/mentor and blocks inviting participant as judge/mentor/co_organizer/sponsor_rep", async () => {
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: mockDbUser2.id }));
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "multi-hack",
      status: "open",
      visibility: "public",
      capacity: null,
      ownerId: OWNER_ID,
      minAge: 18,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: ROLE_ID_1, role: "participant", status: "accepted" },
    ]);

    for (const role of ["judge", "mentor"] as SelfRegistrationRole[]) {
      const res = await registerForEvent(EVENT_ID, role, { attested18Plus: true });
      expect(res.error).toMatch(/participant/i);
    }

    // Organizer attempting to invite an existing participant as judge/mentor/co_organizer/sponsor_rep
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: OWNER_ID }));
    for (const role of [
      "judge",
      "mentor",
      "co_organizer",
      "sponsor_rep",
    ] as InvitableRole[]) {
      mockPrisma.event.findUnique.mockResolvedValueOnce({
        id: EVENT_ID,
        slug: "multi-hack",
        ownerId: OWNER_ID,
      });
      mockPrisma.eventRole.findMany
        .mockResolvedValueOnce([{ role: "organizer", status: "accepted" }])
        .mockResolvedValueOnce([
          { id: ROLE_ID_1, role: "participant", status: "accepted" },
        ]);
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: mockDbUser2.id });

      const inviteRes = await inviteToEvent(EVENT_ID, "part@example.com", role);
      expect(inviteRes.error).toMatch(/participant/i);
    }
  });
});

describe("Per-Individual Canonical 128-bit QR Check-In across all 6 multi-role combinations", () => {
  it("bulkIssueTickets creates strictly 1 canonical 128-bit QR ticket per unique multi-role individual", async () => {
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: OWNER_ID }));
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "multi-hack", ownerId: OWNER_ID });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({
      id: ROLE_ID_1,
      role: "organizer",
      status: "accepted",
    });

    // 5 distinct individuals holding all multi-role combinations (11 EventRole rows total)
    mockPrisma.eventRole.findMany.mockResolvedValue([
      // User A: organizer + judge + mentor (3 roles)
      { id: "r-a1", userId: "user-org-judge-mentor" },
      { id: "r-a2", userId: "user-org-judge-mentor" },
      { id: "r-a3", userId: "user-org-judge-mentor" },
      // User B: judge + mentor
      { id: "r-b1", userId: "user-judge-mentor" },
      { id: "r-b2", userId: "user-judge-mentor" },
      // User C: judge + sponsor_rep
      { id: "r-c1", userId: "user-judge-sponsor" },
      { id: "r-c2", userId: "user-judge-sponsor" },
      // User D: organizer + sponsor_rep
      { id: "r-d1", userId: "user-org-sponsor" },
      { id: "r-d2", userId: "user-org-sponsor" },
      // User E: organizer + judge
      { id: "r-e1", userId: "user-org-judge" },
      { id: "r-e2", userId: "user-org-judge" },
    ]);
    mockPrisma.ticket.findMany.mockResolvedValue([]);
    mockPrisma.ticket.createMany.mockResolvedValue({ count: 5 });

    const res = await bulkIssueTickets(EVENT_ID);
    expect(res).toEqual({ success: true, count: 5 });

    const createdData = mockPrisma.ticket.createMany.mock.calls[0][0].data as Array<{
      eventRoleId: string;
      qrCode: string;
    }>;
    expect(createdData).toHaveLength(5);
    const uniqueCodes = new Set(createdData.map((d) => d.qrCode));
    expect(uniqueCodes.size).toBe(5);
    for (const row of createdData) {
      expect(row.qrCode).toMatch(TICKET_QR_REGEX);
    }
  });

  it("issueTicket refuses duplicate ticket on a user's second role and checkIn returns all accepted roles once", async () => {
    const existingQr = "PNL-0123456789ABCDEF0123456789ABCDEF";
    mockEnsureDbUser.mockResolvedValue(attestedUser({ id: OWNER_ID }));

    // Attempt to issue a second ticket on the mentor role for a user already ticketed on judge role
    mockPrisma.eventRole.findUnique.mockResolvedValueOnce({
      id: ROLE_ID_2,
      userId: MULTI_USER_ID,
      role: "mentor",
      status: "accepted",
      event: { id: EVENT_ID, slug: "multi-hack", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({
      id: ROLE_ID_1,
      role: "organizer",
      status: "accepted",
    });
    mockPrisma.ticket.findFirst.mockResolvedValueOnce({
      id: "ticket-1",
      qrCode: existingQr,
    });

    const dupRes = await issueTicket(ROLE_ID_2);
    expect(dupRes).toEqual({ error: "Ticket already issued", qrCode: existingQr });
    expect(mockPrisma.ticket.create).not.toHaveBeenCalled();

    // Check-in once for organizer + judge + mentor returns all 3 roles
    mockPrisma.event.findUnique.mockResolvedValueOnce({ slug: "multi-hack" });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({
      id: ROLE_ID_1,
      role: "organizer",
      status: "accepted",
    });
    mockPrisma.ticket.findFirst.mockResolvedValueOnce({
      id: "ticket-1",
      qrCode: existingQr,
      checkedInAt: null,
      eventRole: {
        eventId: EVENT_ID,
        userId: OWNER_ID,
        user: { name: "Triple Role Organizer" },
      },
    });
    mockPrisma.eventRole.findMany.mockResolvedValueOnce([
      { role: "organizer" },
      { role: "judge" },
      { role: "mentor" },
    ]);
    mockPrisma.ticket.update.mockResolvedValueOnce({
      id: "ticket-1",
      checkedInAt: new Date(),
    });

    const firstScan = await checkIn(existingQr, EVENT_ID);
    expect(firstScan).toEqual({
      success: true,
      name: "Triple Role Organizer",
      roles: ["organizer", "judge", "mentor"],
    });

    // Second scan for the same individual is rejected
    mockPrisma.event.findUnique.mockResolvedValueOnce({ slug: "multi-hack" });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({
      id: ROLE_ID_1,
      role: "organizer",
      status: "accepted",
    });
    mockPrisma.ticket.findFirst.mockResolvedValueOnce({
      id: "ticket-1",
      qrCode: existingQr,
      checkedInAt: new Date(),
      eventRole: {
        eventId: EVENT_ID,
        userId: OWNER_ID,
        user: { name: "Triple Role Organizer" },
      },
    });
    mockPrisma.eventRole.findMany.mockResolvedValueOnce([
      { role: "organizer" },
      { role: "judge" },
      { role: "mentor" },
    ]);

    const secondScan = await checkIn(existingQr, EVENT_ID);
    expect(secondScan).toEqual({ error: "Already checked in" });
  });
});
