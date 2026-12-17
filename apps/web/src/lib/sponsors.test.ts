import { describe, it, expect } from "vitest";
import {
  FORBIDDEN_SPONSOR_FIELDS,
  canManageOrgSponsorProfile,
  canRepresentOrganization,
  canRequestSponsorship,
  canSponsorRepJudgeTrack,
  canViewWinnerContact,
  findForbiddenSponsorField,
  isOrgDiscoverableAsSponsor,
  isSponsorPubliclyVisible,
  parseSubmissionConsentFlags,
} from "./sponsors";
import {
  submitSponsorshipRequestSchema,
  validateSponsorPayload,
} from "./validation";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const SPONSOR_ID = "33333333-3333-4333-8333-333333333333";

describe("FORBIDDEN_SPONSOR_FIELDS (#42)", () => {
  it("rejects every forbidden payment, currency, and hiring field key", () => {
    for (const field of FORBIDDEN_SPONSOR_FIELDS) {
      const payload = {
        eventId: EVENT_ID,
        organizationId: ORG_ID,
        contact: "sponsors@acme.dev",
        tier: "gold",
        [field]: "forbidden-value",
      };
      expect(findForbiddenSponsorField(payload)).toBe(field);
      const validated = validateSponsorPayload(
        submitSponsorshipRequestSchema,
        payload,
      );
      expect(validated.ok).toBe(false);
      if (!validated.ok) {
        expect(validated.error).toContain(field);
      }
    }
  });

  it("rejects nested and case-variant forbidden keys", () => {
    expect(
      findForbiddenSponsorField({
        tier: "gold",
        details: { StripeCustomerId: "cus_123" },
      }),
    ).toBe("StripeCustomerId");
    expect(
      findForbiddenSponsorField({
        tier: "gold",
        CURRENCY: "USD",
      }),
    ).toBe("CURRENCY");
    expect(
      findForbiddenSponsorField({
        tier: "gold",
        orgName: "Demo Corp",
      }),
    ).toBeNull();
  });
});

describe("canManageOrgSponsorProfile & canRepresentOrganization (#42)", () => {
  const org = { id: ORG_ID, ownerId: "owner-1" };
  const memberships = [
    { organizationId: ORG_ID, userId: "co-owner-1", role: "owner" },
    { organizationId: ORG_ID, userId: "rep-1", role: "rep" },
  ];

  it("allows admin, ownerId, and OrganizationMember owners to manage org sponsor profile", () => {
    expect(
      canManageOrgSponsorProfile({
        org,
        actor: { id: "owner-1", isAdmin: false },
        memberships,
      }),
    ).toBe(true);
    expect(
      canManageOrgSponsorProfile({
        org,
        actor: { id: "co-owner-1", isAdmin: false },
        memberships,
      }),
    ).toBe(true);
    expect(
      canManageOrgSponsorProfile({
        org,
        actor: { id: "admin-1", isAdmin: true },
        memberships,
      }),
    ).toBe(true);
    expect(
      canManageOrgSponsorProfile({
        org,
        actor: { id: "rep-1", isAdmin: false },
        memberships,
      }),
    ).toBe(false);
    expect(
      canManageOrgSponsorProfile({
        org,
        actor: { id: "outsider-1", isAdmin: false },
        memberships,
      }),
    ).toBe(false);
  });

  it("allows owner, rep, and admin to represent org in sponsorship discovery", () => {
    expect(
      canRepresentOrganization({
        org,
        actor: { id: "rep-1", isAdmin: false },
        memberships,
      }),
    ).toBe(true);
    expect(
      canRepresentOrganization({
        org,
        actor: { id: "outsider-1", isAdmin: false },
        memberships,
      }),
    ).toBe(false);
  });

  it("exposes discoverability and sponsor visibility predicates", () => {
    expect(isOrgDiscoverableAsSponsor({ publicSponsorProfileEnabled: false })).toBe(false);
    expect(isOrgDiscoverableAsSponsor({ publicSponsorProfileEnabled: true })).toBe(true);
    expect(isSponsorPubliclyVisible({ status: "draft" })).toBe(false);
    expect(isSponsorPubliclyVisible({ status: "confirmed" })).toBe(true);
  });
});

describe("canRequestSponsorship (#42)", () => {
  const baseEvent = {
    id: EVENT_ID,
    status: "open",
    visibility: "public" as const,
    deletedAt: null,
    seekingSponsors: true,
  };

  it("allows public open/live events seeking sponsors", () => {
    expect(
      canRequestSponsorship({ event: baseEvent, direction: "sponsor_to_event" }),
    ).toEqual({ allowed: true });
    expect(
      canRequestSponsorship({
        event: { ...baseEvent, status: "live" },
        direction: "sponsor_to_event",
      }),
    ).toEqual({ allowed: true });
  });

  it("rejects deleted, invite_only, non-active status, and non-seeking events", () => {
    expect(
      canRequestSponsorship({
        event: { ...baseEvent, deletedAt: new Date() },
        direction: "sponsor_to_event",
      }).allowed,
    ).toBe(false);

    expect(
      canRequestSponsorship({
        event: { ...baseEvent, visibility: "invite_only" },
        direction: "sponsor_to_event",
      }).allowed,
    ).toBe(false);

    for (const status of ["draft", "judging", "results", "cancelled"]) {
      expect(
        canRequestSponsorship({
          event: { ...baseEvent, status },
          direction: "sponsor_to_event",
        }).allowed,
      ).toBe(false);
    }

    expect(
      canRequestSponsorship({
        event: { ...baseEvent, seekingSponsors: false },
        direction: "sponsor_to_event",
      }),
    ).toEqual({
      allowed: false,
      reason: "This event is not currently seeking sponsors",
    });

    expect(
      canRequestSponsorship({
        event: { ...baseEvent, seekingSponsors: false },
        direction: "organizer_to_sponsor",
      }),
    ).toEqual({ allowed: true });
  });
});

describe("canSponsorRepJudgeTrack (#42)", () => {
  it("allows non-sponsor judges on any track", () => {
    expect(
      canSponsorRepJudgeTrack({
        isSponsorRepForEvent: false,
        actorSponsorIds: [],
        trackSponsorId: null,
      }),
    ).toBe(true);
    expect(
      canSponsorRepJudgeTrack({
        isSponsorRepForEvent: false,
        actorSponsorIds: [],
        trackSponsorId: SPONSOR_ID,
      }),
    ).toBe(true);
  });

  it("blocks sponsor_rep from general tracks and competing sponsor tracks", () => {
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
        trackSponsorId: "other-sponsor-id",
      }),
    ).toBe(false);

    expect(
      canSponsorRepJudgeTrack({
        isSponsorRepForEvent: true,
        actorSponsorIds: [SPONSOR_ID],
        trackSponsorId: SPONSOR_ID,
      }),
    ).toBe(true);
  });
});

describe("parseSubmissionConsentFlags & canViewWinnerContact (#42)", () => {
  const baseInput = {
    event: { id: EVENT_ID, status: "results", deletedAt: null },
    sponsor: {
      id: SPONSOR_ID,
      eventId: EVENT_ID,
      organizationId: ORG_ID,
      status: "confirmed" as const,
    },
    actor: {
      id: "rep-1",
      isAdmin: false,
      isEventOrganizer: false,
      isAcceptedEventSponsorRep: true,
      representedOrgIds: [ORG_ID],
    },
    submission: {
      eventId: EVENT_ID,
      consentFlags: {
        sponsorContactConsent: true,
        preferredContactMethod: "email",
        consentUpdatedAt: "2026-12-17T00:00:00.000Z",
      },
    },
    isWinner: true,
  };

  it("defaults consent to false when missing or malformed", () => {
    expect(parseSubmissionConsentFlags(null)).toEqual({
      sponsorContactConsent: false,
      consentUpdatedAt: null,
      preferredContactMethod: null,
    });
    expect(parseSubmissionConsentFlags({ sponsorContactConsent: "yes" })).toEqual({
      sponsorContactConsent: false,
      consentUpdatedAt: null,
      preferredContactMethod: null,
    });
  });

  it("allows confirmed sponsor rep when winner opted in after results", () => {
    expect(canViewWinnerContact(baseInput)).toEqual({ allowed: true });
    expect(
      canViewWinnerContact({
        ...baseInput,
        event: { ...baseInput.event, status: "certificates" },
      }),
    ).toEqual({ allowed: true });
  });

  it("blocks access before results, for non-winners, without consent, or for draft/unrelated sponsors", () => {
    expect(
      canViewWinnerContact({
        ...baseInput,
        event: { ...baseInput.event, status: "judging" },
      }).allowed,
    ).toBe(false);

    expect(
      canViewWinnerContact({
        ...baseInput,
        isWinner: false,
      }).allowed,
    ).toBe(false);

    expect(
      canViewWinnerContact({
        ...baseInput,
        submission: {
          eventId: EVENT_ID,
          consentFlags: { sponsorContactConsent: false },
        },
      }).allowed,
    ).toBe(false);

    expect(
      canViewWinnerContact({
        ...baseInput,
        sponsor: { ...baseInput.sponsor, status: "draft" },
      }).allowed,
    ).toBe(false);

    expect(
      canViewWinnerContact({
        ...baseInput,
        actor: {
          ...baseInput.actor,
          isAcceptedEventSponsorRep: false,
          representedOrgIds: [],
        },
      }).allowed,
    ).toBe(false);
  });
});
