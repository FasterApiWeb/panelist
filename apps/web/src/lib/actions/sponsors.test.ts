import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  mockPrisma,
  mockDbUser,
  mockDbUser2,
  mockEnsureDbUser,
} from "./__mocks__/setup";

vi.mock("next/headers", () => ({
  headers: vi
    .fn()
    .mockResolvedValue(
      new Headers({ "x-real-ip": "198.51.100.42", "x-request-id": "req-sponsor-1" }),
    ),
}));

import {
  confirmSponsor,
  submitSponsorshipRequest,
  toggleEventSeekingSponsors,
  updateSponsorshipRequestStatus,
  type SubmitSponsorshipRequestInput,
} from "./sponsors";
import {
  addOrganizationMember,
  removeOrganizationMember,
  togglePublicSponsorProfile,
} from "./organizations";
import { updateWinnerContactConsent } from "./submissions";
import { scoreSubmission } from "./judging";
import {
  getWinnerContactForSponsor,
  listEventSponsorsAndRequests,
} from "@/lib/queries/sponsors";
import { resetInMemoryRateLimiter } from "@/lib/rate-limit";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const REQ_ID = "33333333-3333-4333-8333-333333333333";
const SPONSOR_ID = "44444444-4444-4444-8444-444444444444";
const OTHER_SPONSOR_ID = "55555555-5555-4555-8555-555555555555";
const SUB_ID = "66666666-6666-4666-8666-666666666666";
const ASSIGN_ID = "77777777-7777-4777-8777-777777777777";
const CRITERION_ID = "88888888-8888-4888-8888-888888888888";
const TARGET_USER_ID = "99999999-9999-4999-8999-999999999999";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    if (typeof model === "object" && model !== null) {
      Object.values(model).forEach((fn) => {
        if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
      });
    }
  });
  mockPrisma.$transaction.mockImplementation(
    async (cb: (tx: unknown) => Promise<unknown>) => cb(mockPrisma),
  );
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
  mockPrisma.auditLog.create.mockResolvedValue({});
  resetInMemoryRateLimiter();
});

describe("Organization sponsor profile & membership (#42)", () => {
  it("allows org owner to toggle publicSponsorProfileEnabled and denies rep/outsider", async () => {
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      ownerId: mockDbUser.id,
      publicSponsorProfileEnabled: false,
      sponsorSummary: null,
      members: [],
    });
    mockPrisma.organization.update.mockResolvedValue({});

    const ok = await togglePublicSponsorProfile(ORG_ID, {
      enabled: true,
      sponsorSummary: "Supporting open devtools",
    });
    expect(ok.success).toBe(true);
    expect(mockPrisma.organization.update).toHaveBeenCalledWith({
      where: { id: ORG_ID },
      data: {
        publicSponsorProfileEnabled: true,
        sponsorSummary: "Supporting open devtools",
      },
    });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "sponsor",
          entity: "organization",
          action: "sponsor_profile_updated",
          requestId: "req-sponsor-1",
        }),
      }),
    );

    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      ownerId: mockDbUser2.id,
      publicSponsorProfileEnabled: false,
      sponsorSummary: null,
      members: [{ organizationId: ORG_ID, userId: mockDbUser.id, role: "rep" }],
    });
    const denied = await togglePublicSponsorProfile(ORG_ID, { enabled: true });
    expect(denied.error).toBe("Not authorized");
  });

  it("manages OrganizationMember reps and protects organization owner", async () => {
    const OWNER_UUID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, id: OWNER_UUID });
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      ownerId: OWNER_UUID,
      members: [],
    });
    mockPrisma.user.findUnique.mockResolvedValue({ id: TARGET_USER_ID });
    mockPrisma.organizationMember.upsert.mockResolvedValue({ id: "mem-1" });

    const added = await addOrganizationMember(ORG_ID, "rep@example.com", "rep");
    expect(added.success).toBe(true);

    const removeOwner = await removeOrganizationMember(ORG_ID, OWNER_UUID);
    expect(removeOwner.error).toBe("Organization owner cannot be removed");
  });
});

describe("toggleEventSeekingSponsors & submitSponsorshipRequest (#42)", () => {
  it("enforces organizer authz on toggleEventSeekingSponsors", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "demo-hackathon-2026",
      seekingSponsors: false,
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);

    const denied = await toggleEventSeekingSponsors(EVENT_ID, true);
    expect(denied.error).toBe("Not authorized");

    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "org-role" });
    mockPrisma.event.update.mockResolvedValue({});
    const ok = await toggleEventSeekingSponsors(EVENT_ID, true);
    expect(ok.success).toBe(true);
  });

  it("rejects forbidden payment/hiring fields in submitSponsorshipRequest", async () => {
    const res = await submitSponsorshipRequest({
      eventId: EVENT_ID,
      direction: "sponsor_to_event",
      organizationId: ORG_ID,
      contact: "biz@democorp.dev",
      tier: "gold",
      amountCents: 500000,
    } as unknown as SubmitSponsorshipRequestInput);

    expect(res.error).toContain("amountCents");
    expect(mockPrisma.sponsorshipRequest.create).not.toHaveBeenCalled();
  });

  it("enforces seekingSponsors, public non-draft, org rep authz, and duplicate pending guard", async () => {
    mockPrisma.event.findFirst.mockResolvedValue({
      id: EVENT_ID,
      slug: "demo-hackathon-2026",
      status: "open",
      visibility: "public",
      deletedAt: null,
      seekingSponsors: false,
    });

    const notSeeking = await submitSponsorshipRequest({
      eventId: EVENT_ID,
      direction: "sponsor_to_event",
      organizationId: ORG_ID,
      contact: "biz@democorp.dev",
      tier: "gold",
    });
    expect(notSeeking.error).toBe("This event is not currently seeking sponsors");

    mockPrisma.event.findFirst.mockResolvedValue({
      id: EVENT_ID,
      slug: "demo-hackathon-2026",
      status: "open",
      visibility: "public",
      deletedAt: null,
      seekingSponsors: true,
    });
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      ownerId: mockDbUser2.id,
      name: "Demo Corp",
      publicSponsorProfileEnabled: true,
      members: [],
    });

    const notRep = await submitSponsorshipRequest({
      eventId: EVENT_ID,
      direction: "sponsor_to_event",
      organizationId: ORG_ID,
      contact: "biz@democorp.dev",
      tier: "gold",
    });
    expect(notRep.error).toBe("Not authorized to represent this organization");

    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      ownerId: mockDbUser.id,
      name: "Demo Corp",
      publicSponsorProfileEnabled: true,
      members: [],
    });
    mockPrisma.sponsor.findUnique.mockResolvedValue(null);
    mockPrisma.sponsorshipRequest.findFirst.mockResolvedValue({ id: "dup-req" });

    const duplicate = await submitSponsorshipRequest({
      eventId: EVENT_ID,
      direction: "sponsor_to_event",
      organizationId: ORG_ID,
      contact: "biz@democorp.dev",
      tier: "gold",
    });
    expect(duplicate.error).toBe(
      "A pending sponsorship request for this organization already exists",
    );

    mockPrisma.sponsorshipRequest.findFirst.mockResolvedValue(null);
    mockPrisma.sponsorshipRequest.create.mockResolvedValue({ id: REQ_ID });
    const created = await submitSponsorshipRequest({
      eventId: EVENT_ID,
      direction: "sponsor_to_event",
      organizationId: ORG_ID,
      contact: "biz@democorp.dev",
      tier: "gold",
      message: "Happy to sponsor AI track",
    });
    expect(created).toEqual({ success: true, id: REQ_ID });
  });

  it("blocks organizer_to_sponsor invite when org has not opted into public sponsor discovery", async () => {
    mockPrisma.event.findFirst.mockResolvedValue({
      id: EVENT_ID,
      slug: "demo-hackathon-2026",
      status: "open",
      visibility: "public",
      deletedAt: null,
      seekingSponsors: false,
    });
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: ORG_ID,
      ownerId: mockDbUser2.id,
      name: "Private Org",
      publicSponsorProfileEnabled: false,
      members: [],
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "org-role" });

    const res = await submitSponsorshipRequest({
      eventId: EVENT_ID,
      direction: "organizer_to_sponsor",
      organizationId: ORG_ID,
      contact: "org@demo.dev",
      tier: "silver",
    });
    expect(res.error).toBe(
      "This organization has not opted into public sponsor discovery",
    );
  });
});

describe("updateSponsorshipRequestStatus & draft->confirmed isolation (#42 / SEC-F26)", () => {
  it("blocks event organizer from approving their own organizer_to_sponsor outbound request (SEC-F26)", async () => {
    mockPrisma.sponsorshipRequest.findUnique.mockResolvedValue({
      id: REQ_ID,
      eventId: EVENT_ID,
      organizationId: ORG_ID,
      direction: "organizer_to_sponsor",
      orgName: "Demo Corp",
      tier: "gold",
      status: "pending",
      event: { id: EVENT_ID, slug: "demo-hackathon-2026", deletedAt: null },
      organization: {
        id: ORG_ID,
        ownerId: mockDbUser2.id,
        members: [],
      },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "org-role" });

    const res = await updateSponsorshipRequestStatus(REQ_ID, "approved");
    expect(res.error).toBe("Not authorized to respond for this organization");
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it("allows target org rep/owner to approve organizer_to_sponsor into draft Sponsor", async () => {
    mockPrisma.sponsorshipRequest.findUnique.mockResolvedValue({
      id: REQ_ID,
      eventId: EVENT_ID,
      organizationId: ORG_ID,
      direction: "organizer_to_sponsor",
      orgName: "Demo Corp",
      tier: "gold",
      status: "pending",
      event: { id: EVENT_ID, slug: "demo-hackathon-2026", deletedAt: null },
      organization: {
        id: ORG_ID,
        ownerId: mockDbUser2.id,
        members: [{ organizationId: ORG_ID, userId: mockDbUser.id, role: "rep" }],
      },
    });
    mockPrisma.sponsorshipRequest.update.mockResolvedValue({});
    mockPrisma.sponsor.findUnique.mockResolvedValue(null);
    mockPrisma.sponsor.create.mockResolvedValue({ id: SPONSOR_ID });

    const res = await updateSponsorshipRequestStatus(REQ_ID, "approved");
    expect(res).toEqual({ success: true, id: SPONSOR_ID });
    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockPrisma.sponsor.create).toHaveBeenCalledWith({
      data: {
        eventId: EVENT_ID,
        organizationId: ORG_ID,
        tier: "gold",
        status: "draft",
        confirmedAt: null,
      },
      select: { id: true },
    });
  });

  it("creates draft Sponsor on sponsor_to_event approval and hides from public until confirmSponsor", async () => {
    mockPrisma.sponsorshipRequest.findUnique.mockResolvedValue({
      id: REQ_ID,
      eventId: EVENT_ID,
      organizationId: ORG_ID,
      direction: "sponsor_to_event",
      orgName: "Demo Corp",
      tier: "gold",
      status: "pending",
      event: { id: EVENT_ID, slug: "demo-hackathon-2026", deletedAt: null },
      organization: { id: ORG_ID, ownerId: mockDbUser2.id, members: [] },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "org-role" });
    mockPrisma.sponsorshipRequest.update.mockResolvedValue({});
    mockPrisma.sponsor.findUnique.mockResolvedValue(null);
    mockPrisma.sponsor.create.mockResolvedValue({ id: SPONSOR_ID });

    const approved = await updateSponsorshipRequestStatus(REQ_ID, "approved");
    expect(approved).toEqual({ success: true, id: SPONSOR_ID });

    mockPrisma.event.findFirst.mockResolvedValue({
      id: EVENT_ID,
      ownerId: "owner-1",
      status: "open",
      visibility: "public",
      deletedAt: null,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([]);
    mockPrisma.sponsor.findMany.mockResolvedValue([]);

    const publicViewBeforeConfirm = await listEventSponsorsAndRequests(
      EVENT_ID,
      null,
    );
    expect(publicViewBeforeConfirm?.publicSponsors).toEqual([]);
    expect(mockPrisma.sponsor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { eventId: EVENT_ID, status: "confirmed" },
      }),
    );

    mockPrisma.sponsor.findUnique.mockResolvedValue({
      id: SPONSOR_ID,
      organizationId: ORG_ID,
      status: "draft",
      event: { id: EVENT_ID, slug: "demo-hackathon-2026", deletedAt: null },
    });
    mockPrisma.sponsor.update.mockResolvedValue({});
    const confirmed = await confirmSponsor(SPONSOR_ID);
    expect(confirmed).toEqual({ success: true, id: SPONSOR_ID });
    expect(mockPrisma.sponsor.update).toHaveBeenCalledWith({
      where: { id: SPONSOR_ID },
      data: {
        status: "confirmed",
        confirmedAt: expect.any(Date),
      },
    });
  });
});

describe("sponsor_rep judging isolation (#42)", () => {
  it("blocks sponsor_rep judge from scoring general or competing sponsor tracks, allows own track", async () => {
    mockPrisma.assignment.findUnique.mockResolvedValue({
      id: ASSIGN_ID,
      judgeId: mockDbUser.id,
      submission: {
        eventId: EVENT_ID,
        event: { slug: "judging-hackathon-2026", status: "judging", deletedAt: null },
      },
      track: {
        id: "track-other",
        sponsorId: OTHER_SPONSOR_ID,
        rubric: { criteria: [{ id: CRITERION_ID, name: "Innovation", min: 1, max: 10 }] },
      },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "sr-role" });
    mockPrisma.sponsor.findMany.mockResolvedValue([{ id: SPONSOR_ID }]);

    const blocked = await scoreSubmission(ASSIGN_ID, [
      { criterionId: CRITERION_ID, value: 8 },
    ]);
    expect(blocked.error).toBe(
      "Sponsor representatives may only score tracks linked to their confirmed sponsorship",
    );
    expect(mockPrisma.score.upsert).not.toHaveBeenCalled();

    mockPrisma.assignment.findUnique.mockResolvedValue({
      id: ASSIGN_ID,
      judgeId: mockDbUser.id,
      submission: {
        eventId: EVENT_ID,
        event: { slug: "judging-hackathon-2026", status: "judging", deletedAt: null },
      },
      track: {
        id: "track-own",
        sponsorId: SPONSOR_ID,
        rubric: { criteria: [{ id: CRITERION_ID, name: "Innovation", min: 1, max: 10 }] },
      },
    });
    mockPrisma.score.upsert.mockResolvedValue({});
    mockPrisma.assignment.update.mockResolvedValue({});

    const allowed = await scoreSubmission(ASSIGN_ID, [
      { criterionId: CRITERION_ID, value: 9 },
    ]);
    expect(allowed.success).toBe(true);
  });
});

describe("updateWinnerContactConsent & getWinnerContactForSponsor (#42)", () => {
  it("enforces team-only consent opt-in, revocation, and winner_contact_viewed audit logging", async () => {
    mockPrisma.submission.findUnique.mockResolvedValue({
      id: SUB_ID,
      consentFlags: { sponsorContactConsent: false },
      team: { captainId: mockDbUser2.id, members: [{ userId: mockDbUser2.id }] },
      event: { id: EVENT_ID, slug: "judging-hackathon-2026", deletedAt: null },
    });

    const deniedMember = await updateWinnerContactConsent(SUB_ID, {
      sponsorContactConsent: true,
      preferredContactMethod: "email",
    });
    expect(deniedMember.error).toBe(
      "Only team members can update winner contact consent",
    );

    mockPrisma.submission.findUnique.mockResolvedValue({
      id: SUB_ID,
      consentFlags: { sponsorContactConsent: false },
      team: { captainId: mockDbUser.id, members: [{ userId: mockDbUser.id }] },
      event: { id: EVENT_ID, slug: "judging-hackathon-2026", deletedAt: null },
    });
    mockPrisma.submission.update.mockResolvedValue({});

    const optedIn = await updateWinnerContactConsent(SUB_ID, {
      sponsorContactConsent: true,
      preferredContactMethod: "email",
    });
    expect(optedIn.success).toBe(true);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          category: "sponsor",
          entity: "submission",
          entityId: SUB_ID,
          action: "winner_consent_updated",
        }),
      }),
    );

    // Query denied when consent is false
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      ownerId: mockDbUser2.id,
      status: "results",
      deletedAt: null,
    });
    mockPrisma.submission.findUnique.mockResolvedValue({
      id: SUB_ID,
      eventId: EVENT_ID,
      title: "Winner App",
      consentFlags: { sponsorContactConsent: false },
      team: {
        name: "Winners",
        members: [
          {
            user: {
              name: "Alice",
              displayName: "Alice",
              handle: "alice",
              email: "alice@example.com",
            },
          },
        ],
      },
      results: [{ id: "res-1" }],
    });
    mockPrisma.prize.findFirst.mockResolvedValue(null);
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { role: "sponsor_rep", status: "accepted" },
    ]);
    mockPrisma.organization.findMany.mockResolvedValue([{ id: ORG_ID }]);
    mockPrisma.sponsor.findFirst.mockResolvedValue({
      id: SPONSOR_ID,
      eventId: EVENT_ID,
      organizationId: ORG_ID,
      status: "confirmed",
    });

    const unconsented = await getWinnerContactForSponsor(EVENT_ID, SUB_ID, {
      id: mockDbUser.id,
      isAdmin: false,
    });
    expect(unconsented).toEqual({
      allowed: false,
      reason: "Team has not opted in to sponsor contact",
    });

    // Query allowed when consent is true and logs winner_contact_viewed
    mockPrisma.submission.findUnique.mockResolvedValue({
      id: SUB_ID,
      eventId: EVENT_ID,
      title: "Winner App",
      consentFlags: {
        sponsorContactConsent: true,
        preferredContactMethod: "email",
      },
      team: {
        name: "Winners",
        members: [
          {
            user: {
              name: "Alice",
              displayName: "Alice",
              handle: "alice",
              email: "alice@example.com",
            },
          },
        ],
      },
      results: [{ id: "res-1" }],
    });
    mockPrisma.auditLog.create.mockClear();

    const consented = await getWinnerContactForSponsor(EVENT_ID, SUB_ID, {
      id: mockDbUser.id,
      isAdmin: false,
    });
    expect(consented).toEqual({
      allowed: true,
      data: {
        teamName: "Winners",
        submissionTitle: "Winner App",
        preferredContactMethod: "email",
        contacts: [
          {
            name: "Alice",
            handle: "alice",
            email: "alice@example.com",
          },
        ],
      },
    });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: mockDbUser.id,
          eventId: EVENT_ID,
          category: "sponsor",
          entity: "submission",
          entityId: SUB_ID,
          action: "winner_contact_viewed",
          metadata: {
            sponsorId: SPONSOR_ID,
            preferredContactMethod: "email",
          },
        }),
      }),
    );
  });
});
