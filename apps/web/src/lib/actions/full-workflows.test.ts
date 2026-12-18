import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  mockPrisma,
  mockUser,
  mockDbUser,
  mockDbUser2,
  mockRequireUser,
  mockEnsureDbUser,
} from "./__mocks__/setup";

vi.mock("next/headers", () => ({
  headers: vi
    .fn()
    .mockResolvedValue(new Headers({ "x-real-ip": "198.51.100.42" })),
}));

import { revalidatePath } from "next/cache";
import { updateProfile } from "./profile";
import { createTrack, addCriterion } from "./tracks";
import { transitionEventStatus } from "./event-status";
import { togglePublicSponsorProfile } from "./organizations";
import {
  submitSponsorshipRequest,
  updateSponsorshipRequestStatus,
  confirmSponsor,
} from "./sponsors";
import {
  inviteToEvent,
  acceptInvitation,
  registerForEvent,
  updateRoleStatus,
} from "./registration";
import { createTeam, joinTeam } from "./teams";
import { createSubmission } from "./submissions";
import {
  issueCertificate,
  bulkIssueCertificates,
  revokeCertificate,
} from "./certificates";
import { issueTicket, bulkIssueTickets, checkIn } from "./tickets";
import { TICKET_QR_REGEX } from "@/lib/auth-rbac";
import { resetInMemoryRateLimiter } from "@/lib/rate-limit";
import { uuidSchema } from "@/lib/validation";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const REQ_ID = "33333333-3333-4333-8333-333333333333";
const SPONSOR_ID = "44444444-4444-4444-8444-444444444444";
const TRACK_ID = "55555555-5555-4555-8555-555555555555";
const RUBRIC_ID = "66666666-6666-4666-8666-666666666666";
const ROLE_ID_1 = "77777777-7777-4777-8777-777777777771";
const ROLE_ID_2 = "77777777-7777-4777-8777-777777777772";
const TEAM_ID = "88888888-8888-4888-8888-888888888888";
const USER_UUID_1 = "99999999-9999-4999-8999-999999999991";
const USER_UUID_2 = "99999999-9999-4999-8999-999999999992";
const CERT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    if (typeof model === "function") {
      if ("mockReset" in model) (model as ReturnType<typeof vi.fn>).mockReset();
      return;
    }
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  vi.mocked(revalidatePath).mockReset();
  mockRequireUser.mockResolvedValue(mockUser);
  mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, attested18PlusAt: null });
  mockPrisma.auditLog.create.mockResolvedValue({});
  mockPrisma.$transaction.mockImplementation(
    async (cb: (tx: unknown) => Promise<unknown>) => cb(mockPrisma),
  );
  resetInMemoryRateLimiter();
});

describe("Workflow 1: Profiles (handle, bio, links, visibility, 18+ attestation)", () => {
  it("saves profile fields, visibility, and 18+ attestation, and revalidates /u/[handle]", async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ handle: "old-handle", attested18PlusAt: null })
      .mockResolvedValueOnce(null); // handle available
    mockPrisma.user.update.mockResolvedValue({});
    mockPrisma.profile.upsert.mockResolvedValue({});

    const fd = new FormData();
    fd.set("name", "Ada Lovelace");
    fd.set("displayName", "Ada");
    fd.set("handle", "ada_dev");
    fd.set("city", "London");
    fd.set("headline", "Principal Systems Architect");
    fd.set("bio", "Judges and mentors hackathons.");
    fd.set("skills", "TypeScript, Distributed Systems");
    fd.set("visibility", "private");
    fd.set("attested18Plus", "true");
    fd.set("link_website", "https://ada.dev");
    fd.set("link_github", "https://github.com/ada");
    fd.set("link_linkedin", "");
    fd.set("link_twitter", "");
    fd.set("link_orcid", "");

    const res = await updateProfile({}, fd);
    expect(res).toEqual({ success: true });
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: mockUser.id },
        data: expect.objectContaining({
          handle: "ada_dev",
          attested18PlusAt: expect.any(Date),
        }),
      }),
    );
    expect(mockPrisma.profile.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          visibility: "private",
          skills: ["TypeScript", "Distributed Systems"],
        }),
      }),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
    expect(revalidatePath).toHaveBeenCalledWith("/u/ada_dev");
    expect(revalidatePath).toHaveBeenCalledWith("/u/old-handle");
  });

  it("rejects taken handle and invalid visibility", async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ handle: null, attested18PlusAt: null })
      .mockResolvedValueOnce({ id: "other-user" });

    const fd = new FormData();
    fd.set("name", "Ada");
    fd.set("handle", "taken_handle");
    fd.set("visibility", "public");

    const res = await updateProfile({}, fd);
    expect(res.error).toBe("That handle is already taken");

    const badVisFd = new FormData();
    badVisFd.set("name", "Ada");
    badVisFd.set("visibility", "unlisted");
    const badRes = await updateProfile({}, badVisFd);
    expect(badRes.error).toBeDefined();
  });
});

describe("Workflow 2: Event tracks, rubrics & full lifecycle transitions", () => {
  it("creates track & rubric criterion and transitions draft -> open -> live -> submissions_closed -> judging -> results -> certificates", async () => {
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_1 });
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "lifecycle-hack" });
    mockPrisma.rubric.create.mockResolvedValue({ id: RUBRIC_ID });
    mockPrisma.track.create.mockResolvedValue({
      id: TRACK_ID,
      name: "AI Track",
      sponsorId: null,
    });

    const trackFd = new FormData();
    trackFd.set("name", "AI Track");
    trackFd.set("prize", "Grand Prize");
    const trackRes = await createTrack(EVENT_ID, trackFd);
    expect(trackRes).toEqual({ success: true, id: TRACK_ID });

    mockPrisma.rubric.findUnique.mockResolvedValue({
      id: RUBRIC_ID,
      eventId: EVENT_ID,
      lockedAt: null,
      event: { id: EVENT_ID, slug: "lifecycle-hack", deletedAt: null },
    });
    mockPrisma.criterion.create.mockResolvedValue({
      id: "crit-1",
      name: "Innovation",
      weight: 50,
    });
    const critRes = await addCriterion(RUBRIC_ID, {
      name: "Innovation",
      weight: 50,
      min: 1,
      max: 10,
      isPrimary: true,
    });
    expect(critRes.success).toBe(true);

    const sequence: Array<[string, string]> = [
      ["draft", "open"],
      ["open", "live"],
      ["live", "submissions_closed"],
      ["submissions_closed", "judging"],
      ["judging", "results"],
      ["results", "certificates"],
    ];

    mockPrisma.event.update.mockResolvedValue({});
    mockPrisma.rubric.count.mockResolvedValue(1);

    for (const [from, to] of sequence) {
      mockPrisma.event.findUnique.mockResolvedValueOnce({
        id: EVENT_ID,
        slug: "lifecycle-hack",
        name: "Lifecycle Hack",
        status: from,
        startsAt: new Date(Date.now() + 86400_000),
        tracks: [{ id: TRACK_ID }],
        eventRoles: [{ id: ROLE_ID_1 }],
        _count: { submissions: 1 },
      });
      const res = await transitionEventStatus(EVENT_ID, to);
      expect(res).toEqual({ success: true });
    }
  });
});

describe("Workflow 3: Bidirectional Sponsor Flow", () => {
  it("supports sponsor opt-in -> sponsor_to_event -> organizer approve -> confirmSponsor", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      ownerId: mockDbUser.id,
      name: "Acme Cloud",
      publicSponsorProfileEnabled: false,
      sponsorSummary: null,
      members: [],
    });
    mockPrisma.organization.update.mockResolvedValue({});

    const optIn = await togglePublicSponsorProfile(ORG_ID, {
      enabled: true,
      sponsorSummary: "Supporting student hackathons",
    });
    expect(optIn).toEqual({ success: true });

    mockPrisma.event.findFirst.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "open",
      visibility: "public",
      deletedAt: null,
      seekingSponsors: true,
    });
    mockPrisma.sponsor.findUnique.mockResolvedValue(null);
    mockPrisma.sponsorshipRequest.findFirst.mockResolvedValue(null);
    mockPrisma.sponsorshipRequest.create.mockResolvedValue({ id: REQ_ID });

    const reqRes = await submitSponsorshipRequest({
      eventId: EVENT_ID,
      direction: "sponsor_to_event",
      organizationId: ORG_ID,
      contact: "devrel@acme.dev",
      tier: "gold",
      message: "Happy to sponsor!",
    });
    expect(reqRes).toEqual({ success: true, id: REQ_ID });

    mockPrisma.sponsorshipRequest.findUnique.mockResolvedValue({
      id: REQ_ID,
      eventId: EVENT_ID,
      organizationId: ORG_ID,
      direction: "sponsor_to_event",
      orgName: "Acme Cloud",
      tier: "gold",
      status: "pending",
      event: { id: EVENT_ID, slug: "hack", deletedAt: null },
      organization: { id: ORG_ID, ownerId: mockDbUser.id, members: [] },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_1 });
    mockPrisma.sponsorshipRequest.update.mockResolvedValue({});
    mockPrisma.sponsor.findUnique.mockResolvedValue(null);
    mockPrisma.sponsor.create.mockResolvedValue({ id: SPONSOR_ID });

    const approveRes = await updateSponsorshipRequestStatus(REQ_ID, "approved");
    expect(approveRes).toEqual({ success: true, id: SPONSOR_ID });

    mockPrisma.sponsor.findUnique.mockResolvedValue({
      id: SPONSOR_ID,
      organizationId: ORG_ID,
      status: "draft",
      event: { id: EVENT_ID, slug: "hack", deletedAt: null },
    });
    mockPrisma.sponsor.update.mockResolvedValue({});
    const confirmRes = await confirmSponsor(SPONSOR_ID);
    expect(confirmRes).toEqual({ success: true, id: SPONSOR_ID });
  });

  it("supports organizer_to_sponsor invite -> target sponsor rep accepts (SEC-F26) -> organizer confirms", async () => {
    mockPrisma.event.findFirst.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "open",
      visibility: "public",
      deletedAt: null,
      seekingSponsors: false,
    });
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      ownerId: mockDbUser2.id,
      name: "Beta AI",
      publicSponsorProfileEnabled: true,
      members: [],
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_1 });
    mockPrisma.sponsor.findUnique.mockResolvedValue(null);
    mockPrisma.sponsorshipRequest.findFirst.mockResolvedValue(null);
    mockPrisma.sponsorshipRequest.create.mockResolvedValue({ id: REQ_ID });

    const inviteRes = await submitSponsorshipRequest({
      eventId: EVENT_ID,
      direction: "organizer_to_sponsor",
      organizationId: ORG_ID,
      contact: "org@event.dev",
      tier: "platinum",
    });
    expect(inviteRes).toEqual({ success: true, id: REQ_ID });

    // Target sponsor org owner accepts
    mockEnsureDbUser.mockResolvedValue(mockDbUser2);
    mockPrisma.sponsorshipRequest.findUnique.mockResolvedValue({
      id: REQ_ID,
      eventId: EVENT_ID,
      organizationId: ORG_ID,
      direction: "organizer_to_sponsor",
      orgName: "Beta AI",
      tier: "platinum",
      status: "pending",
      event: { id: EVENT_ID, slug: "hack", deletedAt: null },
      organization: { id: ORG_ID, ownerId: mockDbUser2.id, members: [] },
    });
    mockPrisma.sponsorshipRequest.update.mockResolvedValue({});
    mockPrisma.sponsor.findUnique.mockResolvedValue(null);
    mockPrisma.sponsor.create.mockResolvedValue({ id: SPONSOR_ID });

    const acceptRes = await updateSponsorshipRequestStatus(REQ_ID, "approved");
    expect(acceptRes).toEqual({ success: true, id: SPONSOR_ID });
  });
});

describe("Workflows 4 & 5: Judges and Mentors (Invite AND Self-Signup)", () => {
  it("supports organizer invite -> invitee acceptInvitation with 18+ for judge and mentor", async () => {
    for (const role of ["judge", "mentor"] as const) {
      mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, attested18PlusAt: new Date() });
      mockPrisma.event.findUnique.mockResolvedValue({
        id: EVENT_ID,
        slug: "hack",
        ownerId: mockDbUser.id,
      });
      mockPrisma.eventRole.findMany
        .mockResolvedValueOnce([{ role: "organizer", status: "accepted" }])
        .mockResolvedValueOnce([]);
      mockPrisma.user.findUnique.mockResolvedValue({ id: mockDbUser2.id });
      mockPrisma.eventRole.create.mockResolvedValue({ id: ROLE_ID_1 });

      const inviteRes = await inviteToEvent(EVENT_ID, "invitee@example.com", role);
      expect(inviteRes).toEqual({ success: true });

      mockEnsureDbUser.mockResolvedValue({ ...mockDbUser2, attested18PlusAt: null });
      mockPrisma.eventRole.findUnique.mockResolvedValue({
        id: ROLE_ID_1,
        eventId: EVENT_ID,
        userId: mockDbUser2.id,
        role,
        status: "invited",
        event: { id: EVENT_ID, slug: "hack", ownerId: mockDbUser.id, deletedAt: null, minAge: 18 },
      });
      mockPrisma.eventRole.findMany.mockResolvedValueOnce([
        { id: ROLE_ID_1, role, status: "invited" },
      ]);
      mockPrisma.user.update.mockResolvedValue({});
      mockPrisma.eventRole.update.mockResolvedValue({});

      const acceptRes = await acceptInvitation(ROLE_ID_1, { attested18Plus: true });
      expect(acceptRes).toEqual({ success: true });
    }
  });

  it("supports self-signup as judge and mentor (applied) -> organizer approves via updateRoleStatus", async () => {
    for (const role of ["judge", "mentor"] as const) {
      mockEnsureDbUser.mockResolvedValue({ ...mockDbUser2, attested18PlusAt: null });
      mockPrisma.event.findUnique.mockResolvedValue({
        id: EVENT_ID,
        slug: "hack",
        status: "open",
        visibility: "public",
        capacity: 100,
        ownerId: mockDbUser.id,
        minAge: 18,
      });
      mockPrisma.eventRole.findMany.mockResolvedValueOnce([]);
      mockPrisma.user.update.mockResolvedValue({});
      mockPrisma.eventRole.create.mockResolvedValue({ id: ROLE_ID_2 });

      const signupRes = await registerForEvent(EVENT_ID, role, {
        attested18Plus: true,
      });
      expect(signupRes).toEqual({ success: true });
      expect(mockPrisma.eventRole.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ role, status: "applied" }),
        }),
      );

      // Organizer approves application
      mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, attested18PlusAt: new Date() });
      mockPrisma.eventRole.findUnique.mockResolvedValue({
        id: ROLE_ID_2,
        eventId: EVENT_ID,
        userId: mockDbUser2.id,
        role,
        status: "applied",
        event: { id: EVENT_ID, slug: "hack", ownerId: mockDbUser.id, deletedAt: null },
      });
      mockPrisma.eventRole.findMany
        .mockResolvedValueOnce([{ role: "organizer", status: "accepted" }])
        .mockResolvedValueOnce([{ id: ROLE_ID_2, role, status: "applied" }]);
      mockPrisma.eventRole.update.mockResolvedValue({});

      const approveRes = await updateRoleStatus(ROLE_ID_2, "accepted");
      expect(approveRes).toEqual({ success: true });
    }
  });
});

describe("Workflow 6: Participant Signup, Team & Submission", () => {
  it("registers participant -> creates team -> teammate joins -> submits project", async () => {
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, attested18PlusAt: new Date() });
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "open",
      visibility: "public",
      capacity: 100,
      ownerId: "owner-1",
      minAge: 18,
    });
    mockPrisma.eventRole.findMany.mockResolvedValueOnce([]);
    mockPrisma.eventRole.count.mockResolvedValue(1);
    mockPrisma.eventRole.create.mockResolvedValue({ id: ROLE_ID_1 });

    const regRes = await registerForEvent(EVENT_ID, "participant", {
      attested18Plus: true,
    });
    expect(regRes).toEqual({ success: true });

    // Create team
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "live",
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_1 });
    mockPrisma.teamMember.findFirst.mockResolvedValue(null);
    mockPrisma.team.create.mockResolvedValue({ id: TEAM_ID, name: "Rocketship" });

    const teamRes = await createTeam(EVENT_ID, "Rocketship");
    expect(teamRes).toEqual({ success: true, id: TEAM_ID });

    // Second participant joins team
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser2, attested18PlusAt: new Date() });
    mockPrisma.team.findUnique.mockResolvedValue({
      id: TEAM_ID,
      eventId: EVENT_ID,
      locked: false,
      event: { id: EVENT_ID, slug: "hack", status: "live" },
      _count: { members: 1 },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_2 });
    mockPrisma.teamMember.findFirst.mockResolvedValue(null);
    mockPrisma.teamMember.create.mockResolvedValue({});
    const joinRes = await joinTeam(TEAM_ID);
    expect(joinRes).toEqual({ success: true });

    // Submit project
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "live",
      lateSubmissionsOk: false,
    });
    mockPrisma.team.findFirst.mockResolvedValue({ id: TEAM_ID });
    mockPrisma.submission.findFirst.mockResolvedValue(null);
    mockPrisma.track.count.mockResolvedValue(1);
    mockPrisma.submission.create.mockResolvedValue({
      id: "sub-1",
      title: "Rocketship AI",
      isLate: false,
    });

    const fd = new FormData();
    fd.set("title", "Rocketship AI");
    fd.set("description", "Autonomous hackathon co-pilot");
    fd.set("repoUrl", "https://github.com/rocketship/ai");
    fd.append("trackIds", TRACK_ID);

    const subRes = await createSubmission(EVENT_ID, fd);
    expect(subRes).toEqual({ success: true, id: "sub-1" });
  });
});

describe("Workflow 7: Certificate Creation & Revocation", () => {
  it("issues winner certificate individually, bulk issues deduplicated organizing certs, and revokes", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "hack" });
    mockPrisma.eventRole.findFirst
      .mockResolvedValueOnce({ id: ROLE_ID_1 }) // organizer check
      .mockResolvedValueOnce({ id: ROLE_ID_2 }); // recipient accepted role
    mockPrisma.track.findFirst.mockResolvedValue({ id: TRACK_ID });
    mockPrisma.certificate.create.mockResolvedValue({ id: CERT_ID });

    const winnerRes = await issueCertificate(EVENT_ID, {
      userId: USER_UUID_1,
      kind: "winner",
      trackId: TRACK_ID,
      place: 1,
    });
    expect(winnerRes).toEqual({ success: true });
    expect(revalidatePath).toHaveBeenCalledWith("/dashboard");

    // Bulk issue organizing certificates for organizer + co_organizer without duplicates
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "hack" });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({ id: ROLE_ID_1 });
    mockPrisma.eventRole.findMany.mockResolvedValueOnce([
      { userId: USER_UUID_1 },
      { userId: USER_UUID_1 },
      { userId: USER_UUID_2 },
    ]);
    mockPrisma.certificate.findMany.mockResolvedValueOnce([]);
    mockPrisma.certificate.createMany.mockResolvedValue({ count: 2 });

    const bulkRes = await bulkIssueCertificates(EVENT_ID, "organizing");
    expect(bulkRes).toEqual({ success: true, count: 2 });
    expect(mockPrisma.certificate.createMany).toHaveBeenCalledWith({
      data: [
        { eventId: EVENT_ID, userId: USER_UUID_1, kind: "organizing" },
        { eventId: EVENT_ID, userId: USER_UUID_2, kind: "organizing" },
      ],
    });

    // Revoke
    mockPrisma.certificate.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValueOnce({ id: ROLE_ID_1 });
    mockPrisma.certificate.update.mockResolvedValue({});
    const revokeRes = await revokeCertificate(CERT_ID, "Issued to wrong track");
    expect(revokeRes).toEqual({ success: true });
  });
});

describe("Workflow 8: QR Check-In Per Individual Irrespective of Role", () => {
  it("prevents duplicate QR ticket issuance for a multi-role user on the same event", async () => {
    const canonicalQr = "PNL-" + "1".repeat(32);
    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID_2,
      userId: USER_UUID_1,
      role: "judge",
      status: "accepted",
      event: { id: EVENT_ID, slug: "hack", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_1 });
    // Existing ticket already issued under user's organizer role
    mockPrisma.ticket.findFirst.mockResolvedValue({
      id: "ticket-existing",
      qrCode: canonicalQr,
    });

    const res = await issueTicket(ROLE_ID_2);
    expect(res).toEqual({
      error: "Ticket already issued",
      qrCode: canonicalQr,
    });
    expect(mockPrisma.ticket.create).not.toHaveBeenCalled();
    expect(mockPrisma.ticket.findFirst).toHaveBeenCalledWith({
      where: {
        eventRole: {
          eventId: EVENT_ID,
          userId: USER_UUID_1,
        },
      },
    });
  });

  it("bulkIssueTickets creates exactly ONE canonical QR per unique individual across all roles", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "hack" });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_1 });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      // Multi-role user holds organizer + judge
      { id: "r-multi-org", userId: "u-multi" },
      { id: "r-multi-judge", userId: "u-multi" },
      // Other individuals across all roles
      { id: "r-coorg", userId: "u-coorg" },
      { id: "r-mentor", userId: "u-mentor" },
      { id: "r-participant", userId: "u-participant" },
      { id: "r-speaker", userId: "u-speaker" },
      { id: "r-sponsor", userId: "u-sponsor" },
    ]);
    // u-participant already has a ticket
    mockPrisma.ticket.findMany.mockResolvedValue([
      { eventRoleId: "r-participant", eventRole: { userId: "u-participant" } },
    ]);
    mockPrisma.ticket.createMany.mockResolvedValue({ count: 5 });

    const res = await bulkIssueTickets(EVENT_ID);
    expect(res).toEqual({ success: true, count: 5 });

    const createCall = mockPrisma.ticket.createMany.mock.calls[0][0] as {
      data: Array<{ eventRoleId: string; qrCode: string }>;
    };
    expect(createCall.data).toHaveLength(5);
    expect(createCall.data.map((d) => d.eventRoleId)).toEqual([
      "r-multi-org",
      "r-coorg",
      "r-mentor",
      "r-speaker",
      "r-sponsor",
    ]);
    for (const item of createCall.data) {
      expect(item.qrCode).toMatch(TICKET_QR_REGEX);
    }
  });

  it("checkIn checks in an individual irrespective of role and returns all accepted roles", async () => {
    const qrCode = "PNL-" + "B".repeat(32);
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "hack" });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_1 });
    mockPrisma.ticket.findFirst.mockResolvedValue({
      id: "ticket-multi",
      qrCode,
      checkedInAt: null,
      eventRole: {
        eventId: EVENT_ID,
        userId: "u-multi",
        role: "organizer",
        user: { name: "Multi-Role User" },
      },
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { role: "organizer" },
      { role: "judge" },
    ]);
    mockPrisma.ticket.update.mockResolvedValue({});

    const res = await checkIn(qrCode, EVENT_ID);
    expect(res).toEqual({
      success: true,
      name: "Multi-Role User",
      roles: ["organizer", "judge"],
    });
    expect(mockPrisma.ticket.update).toHaveBeenCalledWith({
      where: { id: "ticket-multi" },
      data: { checkedInAt: expect.any(Date) },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/tickets");
  });

  it("checkIn rejects ticket if user no longer holds any accepted role on the event", async () => {
    const qrCode = "PNL-" + "C".repeat(32);
    mockPrisma.event.findUnique.mockResolvedValue({ slug: "hack" });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: ROLE_ID_1 });
    mockPrisma.ticket.findFirst.mockResolvedValue({
      id: "ticket-revoked",
      qrCode,
      checkedInAt: null,
      eventRole: {
        eventId: EVENT_ID,
        userId: "u-rejected",
        role: "mentor",
        user: { name: "Former Mentor" },
      },
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([]);

    const res = await checkIn(qrCode, EVENT_ID);
    expect(res.error).toBe("Attendee does not hold an accepted role for this event");
    expect(mockPrisma.ticket.update).not.toHaveBeenCalled();
  });

  it("uuidSchema accepts valid Postgres deterministic UUIDs and rejects malformed IDs", () => {
    expect(uuidSchema.safeParse("00000000-0000-0000-0000-000000000001").success).toBe(true);
    expect(uuidSchema.safeParse("not-a-uuid").success).toBe(false);
  });
});
