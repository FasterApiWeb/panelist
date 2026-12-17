import { describe, it, expect } from "vitest";
import {
  ATTESTATION_ERROR_MESSAGE,
  INVITABLE_ROLES,
  SELF_REGISTRATION_ROLES,
  canManageOrganization,
  canManageRoleTarget,
  canSelfRegisterForEvent,
  canViewTicketQrCode,
  findRoleConflict,
  hasSatisfiedAgeAttestation,
  isSelfRegistrationRole,
  isValidUuid,
  neutralizeCsvCell,
  sanitizeNextUrl,
  validateEventsListQuery,
} from "./auth-rbac";

describe("sanitizeNextUrl (SEC-F20)", () => {
  it("accepts safe internal paths with query and hash", () => {
    expect(sanitizeNextUrl("/events/hack?tab=1")).toBe("/events/hack?tab=1");
    expect(sanitizeNextUrl("/dashboard#overview")).toBe("/dashboard#overview");
    expect(sanitizeNextUrl("/u/alice_99")).toBe("/u/alice_99");
  });

  it("rejects open redirect bypass vectors", () => {
    const vectors = [
      "//evil.com",
      "///evil.com",
      "/\\evil.com",
      "\\\\evil.com",
      "https://evil.com",
      "http://evil.com/path",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "%2f%2fevil.com",
      "/%2f/evil.com",
      "/%5cevil.com",
      "%2Fevil.com",
      "/events\nLocation: https://evil.com",
      "/events\0",
      "%E0%A4%A",
      "",
      "   ",
      "/" + "a".repeat(2050),
    ];
    for (const vector of vectors) {
      expect(sanitizeNextUrl(vector)).toBe("/dashboard");
    }
  });

  it("rejects auth loop paths /login and /signup", () => {
    expect(sanitizeNextUrl("/login")).toBe("/dashboard");
    expect(sanitizeNextUrl("/login?next=/dashboard")).toBe("/dashboard");
    expect(sanitizeNextUrl("/signup")).toBe("/dashboard");
    expect(sanitizeNextUrl("/signup?error=x")).toBe("/dashboard");
    expect(sanitizeNextUrl(null, "/events")).toBe("/events");
  });
});

describe("SELF_REGISTRATION_ROLES & canSelfRegisterForEvent (SEC-F05)", () => {
  it("exposes strict role allowlist excluding organizer, co_organizer, and volunteer", () => {
    expect(SELF_REGISTRATION_ROLES).toEqual([
      "participant",
      "judge",
      "mentor",
      "speaker",
    ]);
    expect(INVITABLE_ROLES).not.toContain("organizer");
    expect(isSelfRegistrationRole("participant")).toBe(true);
    expect(isSelfRegistrationRole("organizer")).toBe(false);
    expect(isSelfRegistrationRole("co_organizer")).toBe(false);
    expect(isSelfRegistrationRole("admin")).toBe(false);
  });

  it("blocks self-registration on invite_only and non-open/live events", () => {
    expect(canSelfRegisterForEvent("invite_only", "open")).toEqual({
      allowed: false,
      reason: "This event is invite-only. Accept an invitation to join.",
    });
    expect(canSelfRegisterForEvent("invite_only", "live").allowed).toBe(false);
    expect(canSelfRegisterForEvent("public", "draft").allowed).toBe(false);
    expect(canSelfRegisterForEvent("public", "judging").allowed).toBe(false);
    expect(canSelfRegisterForEvent("public", "results").allowed).toBe(false);
    expect(canSelfRegisterForEvent("public", "open")).toEqual({ allowed: true });
    expect(canSelfRegisterForEvent("public", "live")).toEqual({ allowed: true });
  });
});

describe("findRoleConflict bidirectional matrix (SEC-F05)", () => {
  it("blocks participant against organizer, co_organizer, judge, mentor, and owner", () => {
    expect(findRoleConflict("participant", [], true)).toBe("organizer");
    for (const conflictRole of ["organizer", "co_organizer", "judge", "mentor"] as const) {
      expect(
        findRoleConflict("participant", [{ role: conflictRole, status: "accepted" }], false),
      ).toBe(conflictRole);
      expect(
        findRoleConflict("participant", [{ role: conflictRole, status: "invited" }], false),
      ).toBe(conflictRole);
    }
  });

  it("blocks judge, mentor, organizer, and co_organizer against existing participant", () => {
    for (const targetRole of ["judge", "mentor", "organizer", "co_organizer"] as const) {
      expect(
        findRoleConflict(targetRole, [{ role: "participant", status: "accepted" }], false),
      ).toBe("participant");
      expect(
        findRoleConflict(targetRole, [{ role: "participant", status: "waitlisted" }], false),
      ).toBe("participant");
    }
  });

  it("ignores rejected roles and allows compatible roles like speaker/volunteer", () => {
    expect(
      findRoleConflict("judge", [{ role: "participant", status: "rejected" }], false),
    ).toBeNull();
    expect(
      findRoleConflict("speaker", [{ role: "participant", status: "accepted" }], false),
    ).toBeNull();
    expect(
      findRoleConflict("volunteer", [{ role: "judge", status: "accepted" }], false),
    ).toBeNull();
  });
});

describe("canManageRoleTarget owner & co_organizer boundaries (SEC-F17)", () => {
  const targetOwner = {
    eventOwnerId: "owner-1",
    targetUserId: "owner-1",
    targetRole: "organizer" as const,
  };
  const targetCoOrg = {
    eventOwnerId: "owner-1",
    targetUserId: "coorg-1",
    targetRole: "co_organizer" as const,
  };
  const targetParticipant = {
    eventOwnerId: "owner-1",
    targetUserId: "part-1",
    targetRole: "participant" as const,
  };

  it("protects event owner organizer role from modification or removal even by admin", () => {
    const adminActor = {
      id: "admin-1",
      isAdmin: true,
      isPrimaryOrganizer: true,
      isCoOrganizer: false,
    };
    expect(
      canManageRoleTarget(adminActor, "accept_or_reject_application", targetOwner).allowed,
    ).toBe(false);
    expect(canManageRoleTarget(adminActor, "remove_role", targetOwner).allowed).toBe(false);
  });

  it("restricts delete_event strictly to owner or admin", () => {
    const primaryOrgNonOwner = {
      id: "org-2",
      isAdmin: false,
      isPrimaryOrganizer: true,
      isCoOrganizer: false,
    };
    const ownerActor = {
      id: "owner-1",
      isAdmin: false,
      isPrimaryOrganizer: true,
      isCoOrganizer: false,
    };
    expect(canManageRoleTarget(primaryOrgNonOwner, "delete_event", targetParticipant).allowed).toBe(false);
    expect(canManageRoleTarget(ownerActor, "delete_event", targetParticipant).allowed).toBe(true);
  });

  it("prevents co_organizer from managing organizer/co_organizer roles while allowing participant/judge management", () => {
    const coOrgActor = {
      id: "coorg-1",
      isAdmin: false,
      isPrimaryOrganizer: false,
      isCoOrganizer: true,
    };
    expect(canManageRoleTarget(coOrgActor, "invite_role", targetCoOrg).allowed).toBe(false);
    expect(canManageRoleTarget(coOrgActor, "manage_co_organizers", targetParticipant).allowed).toBe(false);
    expect(canManageRoleTarget(coOrgActor, "accept_or_reject_application", targetParticipant).allowed).toBe(true);

    const outsider = {
      id: "outsider",
      isAdmin: false,
      isPrimaryOrganizer: false,
      isCoOrganizer: false,
    };
    expect(canManageRoleTarget(outsider, "accept_or_reject_application", targetParticipant).allowed).toBe(false);
  });
});

describe("hasSatisfiedAgeAttestation (SEC-F05)", () => {
  const fixedNow = new Date("2026-06-15T12:00:00Z");

  it("requires attestation when none exists on user record", () => {
    expect(
      hasSatisfiedAgeAttestation({ existingAttestedAt: null, submittedAttestation: false }),
    ).toEqual({ ok: false, error: ATTESTATION_ERROR_MESSAGE });
    expect(
      hasSatisfiedAgeAttestation({ existingAttestedAt: null, submittedAttestation: true }),
    ).toEqual({ ok: true });
    expect(
      hasSatisfiedAgeAttestation({ existingAttestedAt: new Date("2026-01-01T00:00:00Z") }),
    ).toEqual({ ok: true });
  });

  it("enforces DOB age >= max(18, eventMinAge) even if attested", () => {
    expect(
      hasSatisfiedAgeAttestation({
        existingAttestedAt: new Date("2026-01-01T00:00:00Z"),
        submittedAttestation: true,
        dob: "2008-06-16T00:00:00Z", // 17 years old on 2026-06-15
        now: fixedNow,
      }),
    ).toEqual({
      ok: false,
      error: "You must be at least 18 years old for this event.",
    });

    expect(
      hasSatisfiedAgeAttestation({
        existingAttestedAt: new Date("2026-01-01T00:00:00Z"),
        dob: "2008-06-15T00:00:00Z", // Turns 18 today
        now: fixedNow,
      }),
    ).toEqual({ ok: true });

    expect(
      hasSatisfiedAgeAttestation({
        existingAttestedAt: new Date("2026-01-01T00:00:00Z"),
        dob: "2006-01-01T00:00:00Z", // 20 years old vs minAge 21
        eventMinAge: 21,
        now: fixedNow,
      }),
    ).toEqual({
      ok: false,
      error: "You must be at least 21 years old for this event.",
    });
  });
});

describe("canManageOrganization & canViewTicketQrCode", () => {
  it("checks organization ownership and admin bypass", () => {
    expect(canManageOrganization({ ownerId: "u1" }, { id: "u1", isAdmin: false })).toBe(true);
    expect(canManageOrganization({ ownerId: "u2" }, { id: "u1", isAdmin: false })).toBe(false);
    expect(canManageOrganization({ ownerId: null }, { id: "u1", isAdmin: false })).toBe(false);
    expect(canManageOrganization({ ownerId: null }, { id: "u1", isAdmin: true })).toBe(true);
  });

  it("restricts ticket QR viewing to owner, event organizer, or admin", () => {
    expect(
      canViewTicketQrCode({
        ticketOwnerUserId: "u1",
        actorId: "u1",
        actorIsEventOrganizer: false,
        actorIsAdmin: false,
      }),
    ).toBe(true);
    expect(
      canViewTicketQrCode({
        ticketOwnerUserId: "u1",
        actorId: "u2",
        actorIsEventOrganizer: false,
        actorIsAdmin: false,
      }),
    ).toBe(false);
    expect(
      canViewTicketQrCode({
        ticketOwnerUserId: "u1",
        actorId: "org-1",
        actorIsEventOrganizer: true,
        actorIsAdmin: false,
      }),
    ).toBe(true);
  });
});

describe("neutralizeCsvCell (SEC-F13 / CWE-1236)", () => {
  it("neutralizes formula trigger characters and leading whitespace + formula", () => {
    expect(neutralizeCsvCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(neutralizeCsvCell("+1+1")).toBe("'+1+1");
    expect(neutralizeCsvCell("-1+1")).toBe("'-1+1");
    expect(neutralizeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(neutralizeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(neutralizeCsvCell("\r=1+1")).toBe("\"'\\r=1+1\"".replace("\\r", "\r"));
    expect(neutralizeCsvCell("  =HYPERLINK(\"http://evil.com\")")).toBe(
      "\"'  =HYPERLINK(\"\"http://evil.com\"\")\"",
    );
    expect(neutralizeCsvCell(" +123")).toBe("' +123");
  });

  it("quotes commas, quotes, and newlines and handles nullish/numeric values", () => {
    expect(neutralizeCsvCell("hello, world")).toBe('"hello, world"');
    expect(neutralizeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(neutralizeCsvCell("line1\nline2")).toBe('"line1\nline2"');
    expect(neutralizeCsvCell(null)).toBe("");
    expect(neutralizeCsvCell(undefined)).toBe("");
    expect(neutralizeCsvCell(42)).toBe("42");
  });
});

describe("validateEventsListQuery & isValidUuid (SEC-F19)", () => {
  it("validates UUID strings", () => {
    expect(isValidUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isValidUuid("not-a-uuid")).toBe(false);
  });

  it("parses valid query defaults and parameters", () => {
    const empty = validateEventsListQuery(new URLSearchParams());
    expect(empty).toEqual({ ok: true, data: { limit: 20, offset: 0 } });

    const valid = validateEventsListQuery(
      new URLSearchParams("type=hackathon&status=open&limit=50&offset=10"),
    );
    expect(valid).toEqual({
      ok: true,
      data: { type: "hackathon", status: "open", limit: 50, offset: 10 },
    });
  });

  it("rejects draft status, invalid enums, NaN, and out-of-bounds limit/offset", () => {
    const cases = [
      "status=draft",
      "status=bogus",
      "type=party",
      "limit=abc",
      "limit=0",
      "limit=-5",
      "limit=101",
      "offset=-1",
      "offset=10001",
      "offset=1.5",
    ];
    for (const qs of cases) {
      const res = validateEventsListQuery(new URLSearchParams(qs));
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.response.code).toBe("VALIDATION_ERROR");
      }
    }
  });
});
