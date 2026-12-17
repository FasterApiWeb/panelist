import { describe, it, expect } from "vitest";
import {
  PUBLIC_EVENT_DIRECTORY_WHERE,
  buildJudgeAssignmentWhere,
  canViewEvent,
  canViewEventLogistics,
  getLeaderboardAccess,
  isPubliclyListableEvent,
  resolveUserEventRoles,
  safeHref,
  sanitizeLeaderboardEntry,
  type ActorEventRole,
  type LeaderboardEntryDTO,
  type VisibilityActorInput,
  type VisibilityEventInput,
} from "./visibility";

const OWNER: VisibilityActorInput = { id: "owner-1", isAdmin: false };
const ADMIN: VisibilityActorInput = { id: "admin-1", isAdmin: true };
const USER: VisibilityActorInput = { id: "user-1", isAdmin: false };

function makeEvent(overrides: Partial<VisibilityEventInput> = {}): VisibilityEventInput {
  return {
    id: "event-1",
    ownerId: OWNER.id,
    status: "open",
    visibility: "public",
    deletedAt: null,
    leaderboardVisibility: "hidden",
    hideAddress: false,
    ...overrides,
  };
}

describe("resolveUserEventRoles", () => {
  it("preserves multiple accepted roles instead of flattening to userRoles[0] (SEC-F02)", () => {
    const roles: ActorEventRole[] = [
      { role: "judge", status: "accepted" },
      { role: "co_organizer", status: "accepted" },
      { role: "speaker", status: "accepted" },
    ];
    const resolved = resolveUserEventRoles(OWNER.id, USER, roles);
    expect(resolved.isOwner).toBe(false);
    expect(resolved.isJudge).toBe(true);
    expect(resolved.isCoOrganizer).toBe(true);
    expect(resolved.isOrganizer).toBe(true);
    expect(resolved.isSpeaker).toBe(true);
    expect(resolved.acceptedRoles).toEqual(["judge", "co_organizer", "speaker"]);
    expect(resolved.hasAnyActiveRole).toBe(true);
  });

  it("does not grant organizer privileges to invited, applied, waitlisted, or rejected co_organizer", () => {
    for (const status of ["invited", "applied", "waitlisted", "rejected"] as const) {
      const resolved = resolveUserEventRoles(OWNER.id, USER, [
        { role: "co_organizer", status },
      ]);
      expect(resolved.isCoOrganizer).toBe(false);
      expect(resolved.isOrganizer).toBe(false);
      expect(resolved.hasAnyActiveRole).toBe(false);
      expect(resolved.hasPendingInvitation).toBe(status === "invited");
    }
  });

  it("grants primary organizer and active role flags to event owner even without EventRole rows", () => {
    const resolved = resolveUserEventRoles(OWNER.id, OWNER, []);
    expect(resolved.isOwner).toBe(true);
    expect(resolved.isPrimaryOrganizer).toBe(true);
    expect(resolved.isOrganizer).toBe(true);
    expect(resolved.hasAnyActiveRole).toBe(true);
  });

  it("categorizes roles into invited, applied, waitlisted, and rejected buckets", () => {
    const resolved = resolveUserEventRoles(OWNER.id, USER, [
      { role: "judge", status: "invited" },
      { role: "mentor", status: "applied" },
      { role: "participant", status: "waitlisted" },
      { role: "speaker", status: "rejected" },
    ]);
    expect(resolved.invitedRoles).toEqual(["judge"]);
    expect(resolved.appliedRoles).toEqual(["mentor"]);
    expect(resolved.waitlistedRoles).toEqual(["participant"]);
    expect(resolved.rejectedRoles).toEqual(["speaker"]);
    expect(resolved.acceptedRoles).toEqual([]);
    expect(resolved.hasPendingInvitation).toBe(true);
  });
});

describe("canViewEvent matrix (SEC-F01)", () => {
  const publicEvent = makeEvent({ visibility: "public", status: "open" });
  const inviteOnlyEvent = makeEvent({ visibility: "invite_only", status: "open" });
  const draftPublicEvent = makeEvent({ visibility: "public", status: "draft" });
  const draftInviteEvent = makeEvent({ visibility: "invite_only", status: "draft" });
  const deletedEvent = makeEvent({
    visibility: "public",
    status: "open",
    deletedAt: new Date("2026-01-01T00:00:00Z"),
  });

  it("handles public non-deleted non-draft events", () => {
    expect(canViewEvent(publicEvent, null)).toBe(true);
    expect(canViewEvent(publicEvent, USER)).toBe(true);
    expect(canViewEvent(publicEvent, USER, [{ role: "participant", status: "rejected" }])).toBe(true);
    expect(canViewEvent(publicEvent, OWNER)).toBe(true);
    expect(canViewEvent(publicEvent, ADMIN)).toBe(true);
  });

  it("enforces invite_only visibility across all viewer types", () => {
    expect(canViewEvent(inviteOnlyEvent, null)).toBe(false);
    expect(canViewEvent(inviteOnlyEvent, USER, [])).toBe(false);
    expect(canViewEvent(inviteOnlyEvent, USER, [{ role: "participant", status: "rejected" }])).toBe(false);
    expect(canViewEvent(inviteOnlyEvent, USER, [{ role: "participant", status: "applied" }])).toBe(false);
    expect(canViewEvent(inviteOnlyEvent, USER, [{ role: "participant", status: "waitlisted" }])).toBe(false);
    expect(canViewEvent(inviteOnlyEvent, USER, [{ role: "judge", status: "invited" }])).toBe(true);
    expect(canViewEvent(inviteOnlyEvent, USER, [{ role: "participant", status: "accepted" }])).toBe(true);
    expect(canViewEvent(inviteOnlyEvent, OWNER)).toBe(true);
    expect(canViewEvent(inviteOnlyEvent, ADMIN)).toBe(true);
  });

  it("restricts draft events strictly to accepted organizers, owner, and admin", () => {
    for (const draft of [draftPublicEvent, draftInviteEvent]) {
      expect(canViewEvent(draft, null)).toBe(false);
      expect(canViewEvent(draft, USER, [])).toBe(false);
      expect(canViewEvent(draft, USER, [{ role: "participant", status: "accepted" }])).toBe(false);
      expect(canViewEvent(draft, USER, [{ role: "judge", status: "accepted" }])).toBe(false);
      expect(canViewEvent(draft, USER, [{ role: "co_organizer", status: "invited" }])).toBe(false);
      expect(canViewEvent(draft, USER, [{ role: "co_organizer", status: "rejected" }])).toBe(false);
      expect(canViewEvent(draft, USER, [{ role: "co_organizer", status: "accepted" }])).toBe(true);
      expect(canViewEvent(draft, USER, [{ role: "organizer", status: "accepted" }])).toBe(true);
      expect(canViewEvent(draft, OWNER)).toBe(true);
      expect(canViewEvent(draft, ADMIN)).toBe(true);
    }
  });

  it("blocks soft-deleted events unless allowAdminDeleted is true for an admin", () => {
    expect(canViewEvent(deletedEvent, null)).toBe(false);
    expect(canViewEvent(deletedEvent, USER, [{ role: "participant", status: "accepted" }])).toBe(false);
    expect(canViewEvent(deletedEvent, OWNER)).toBe(false);
    expect(canViewEvent(deletedEvent, ADMIN)).toBe(false);
    expect(canViewEvent(deletedEvent, OWNER, [], { allowAdminDeleted: true })).toBe(false);
    expect(canViewEvent(deletedEvent, ADMIN, [], { allowAdminDeleted: true })).toBe(true);
  });
});

describe("public directory predicates & judge scoping", () => {
  it("evaluates isPubliclyListableEvent and PUBLIC_EVENT_DIRECTORY_WHERE", () => {
    expect(isPubliclyListableEvent(makeEvent())).toBe(true);
    expect(isPubliclyListableEvent(makeEvent({ status: "draft" }))).toBe(false);
    expect(isPubliclyListableEvent(makeEvent({ visibility: "invite_only" }))).toBe(false);
    expect(isPubliclyListableEvent(makeEvent({ deletedAt: new Date() }))).toBe(false);
    expect(PUBLIC_EVENT_DIRECTORY_WHERE).toEqual({
      deletedAt: null,
      visibility: "public",
      status: { not: "draft" },
    });
  });

  it("builds event-scoped judge assignment filter (SEC-F03)", () => {
    expect(buildJudgeAssignmentWhere("judge-1", "event-a")).toEqual({
      judgeId: "judge-1",
      submission: { eventId: "event-a" },
    });
  });
});

describe("canViewEventLogistics", () => {
  it("gates meeting link to event members/organizers/admins and respects hideAddress", () => {
    const anonRoles = resolveUserEventRoles(OWNER.id, null, []);
    const rejectedRoles = resolveUserEventRoles(OWNER.id, USER, [
      { role: "participant", status: "rejected" },
    ]);
    const memberRoles = resolveUserEventRoles(OWNER.id, USER, [
      { role: "participant", status: "accepted" },
    ]);
    const orgRoles = resolveUserEventRoles(OWNER.id, OWNER, []);

    expect(canViewEventLogistics({ hideAddress: false }, anonRoles)).toEqual({
      canViewMeetingLink: false,
      canViewFullAddress: true,
    });
    expect(canViewEventLogistics({ hideAddress: true }, anonRoles)).toEqual({
      canViewMeetingLink: false,
      canViewFullAddress: false,
    });
    expect(canViewEventLogistics({ hideAddress: true }, rejectedRoles)).toEqual({
      canViewMeetingLink: false,
      canViewFullAddress: false,
    });
    expect(canViewEventLogistics({ hideAddress: true }, memberRoles)).toEqual({
      canViewMeetingLink: true,
      canViewFullAddress: true,
    });
    expect(canViewEventLogistics({ hideAddress: true }, orgRoles)).toEqual({
      canViewMeetingLink: true,
      canViewFullAddress: true,
    });
  });
});

describe("getLeaderboardAccess & sanitizeLeaderboardEntry (SEC-F11)", () => {
  it("allows section and raw scores only for privileged roles before results phase", () => {
    const participantRoles = resolveUserEventRoles(OWNER.id, USER, [
      { role: "participant", status: "accepted" },
    ]);
    const judgeRoles = resolveUserEventRoles(OWNER.id, USER, [
      { role: "judge", status: "accepted" },
    ]);

    expect(
      getLeaderboardAccess({ status: "judging", leaderboardVisibility: "public" }, participantRoles),
    ).toEqual({ canViewSection: false, canViewRawScores: false });

    expect(
      getLeaderboardAccess({ status: "judging", leaderboardVisibility: "hidden" }, judgeRoles),
    ).toEqual({ canViewSection: true, canViewRawScores: true });
  });

  it("reveals section without raw scores to non-privileged users during results when not hidden", () => {
    const participantRoles = resolveUserEventRoles(OWNER.id, USER, [
      { role: "participant", status: "accepted" },
    ]);

    expect(
      getLeaderboardAccess({ status: "results", leaderboardVisibility: "hidden" }, participantRoles),
    ).toEqual({ canViewSection: false, canViewRawScores: false });

    expect(
      getLeaderboardAccess({ status: "results", leaderboardVisibility: "after_judging" }, participantRoles),
    ).toEqual({ canViewSection: true, canViewRawScores: false });

    expect(
      getLeaderboardAccess({ status: "certificates", leaderboardVisibility: "public" }, participantRoles),
    ).toEqual({ canViewSection: true, canViewRawScores: false });
  });

  it("strips raw, normalized, and overrideReason when canViewRawScores is false", () => {
    const entry: LeaderboardEntryDTO = {
      id: "res-1",
      rank: 1,
      raw: 95.5,
      normalized: 98.2,
      overrideReason: "Tiebreaker applied",
      track: { name: "AI" },
      submission: { title: "Project", team: { name: "Team 1" } },
    };

    expect(sanitizeLeaderboardEntry(entry, false)).toEqual({
      ...entry,
      raw: null,
      normalized: null,
      overrideReason: null,
    });
    expect(sanitizeLeaderboardEntry(entry, true)).toEqual(entry);
  });
});

describe("safeHref (SEC-F08)", () => {
  it("allows http and https URLs", () => {
    expect(safeHref("https://github.com/org/repo")).toBe("https://github.com/org/repo");
    expect(safeHref("  http://localhost:3000/demo?x=1  ")).toBe("http://localhost:3000/demo?x=1");
  });

  it("rejects dangerous schemes, relative paths, and control characters", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("JAVASCRIPT:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeHref("vbscript:msgbox(1)")).toBeNull();
    expect(safeHref("file:///etc/passwd")).toBeNull();
    expect(safeHref("/relative/path")).toBeNull();
    expect(safeHref("https://example.com\nX-Injected: 1")).toBeNull();
    expect(safeHref("")).toBeNull();
    expect(safeHref(null)).toBeNull();
    expect(safeHref(undefined)).toBeNull();
  });
});
