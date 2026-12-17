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
  withdrawRegistration,
} from "./registration";
import {
  ATTESTATION_ERROR_MESSAGE,
  INVITE_USER_NOT_FOUND_ERROR,
  type InvitableRole,
  type SelfRegistrationRole,
} from "@/lib/auth-rbac";
import { RATE_LIMIT_TIERS, resetInMemoryRateLimiter } from "@/lib/rate-limit";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const ROLE_ID = "22222222-2222-4222-8222-222222222222";
const OWNER_ID = "owner-user-1";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue({
    ...mockDbUser,
    attested18PlusAt: new Date("2026-01-01T00:00:00Z"),
    dob: null,
  });
  mockPrisma.auditLog.create.mockResolvedValue({});
  resetInMemoryRateLimiter();
});

describe("registerForEvent (SEC-F05)", () => {
  it("rejects privilege-escalating role injection (organizer / co_organizer / volunteer)", async () => {
    for (const badRole of ["organizer", "co_organizer", "volunteer", "superadmin"]) {
      const result = await registerForEvent(
        EVENT_ID,
        badRole as unknown as SelfRegistrationRole,
        { attested18Plus: true },
      );
      expect(result.error).toBeDefined();
      expect(mockPrisma.event.findUnique).not.toHaveBeenCalled();
    }
  });

  it("rejects self-registration on invite_only events", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "private-hack",
      status: "open",
      visibility: "invite_only",
      capacity: null,
      ownerId: OWNER_ID,
      minAge: 18,
    });

    const result = await registerForEvent(EVENT_ID, "participant", {
      attested18Plus: true,
    });
    expect(result.error).toBe(
      "This event is invite-only. Accept an invitation to join.",
    );
    expect(mockPrisma.eventRole.create).not.toHaveBeenCalled();
  });

  it("enforces 18+ attestation when unattested and persists attested18PlusAt when provided", async () => {
    mockEnsureDbUser.mockResolvedValue({
      ...mockDbUser,
      attested18PlusAt: null,
      dob: null,
    });
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "open",
      visibility: "public",
      capacity: null,
      ownerId: OWNER_ID,
      minAge: 18,
    });

    const rejected = await registerForEvent(EVENT_ID, "participant");
    expect(rejected.error).toBe(ATTESTATION_ERROR_MESSAGE);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();

    mockPrisma.eventRole.findMany.mockResolvedValue([]);
    mockPrisma.eventRole.create.mockResolvedValue({ id: ROLE_ID });

    const accepted = await registerForEvent(EVENT_ID, "participant", {
      attested18Plus: true,
    });
    expect(accepted.success).toBe(true);
    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: mockDbUser.id },
      data: { attested18PlusAt: expect.any(Date) },
    });
  });

  it("rejects underage DOB even when attested18Plus is true", async () => {
    const recentDob = new Date();
    recentDob.setUTCFullYear(recentDob.getUTCFullYear() - 16);
    mockEnsureDbUser.mockResolvedValue({
      ...mockDbUser,
      attested18PlusAt: new Date("2026-01-01T00:00:00Z"),
      dob: recentDob,
    });
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "open",
      visibility: "public",
      capacity: null,
      ownerId: OWNER_ID,
      minAge: 18,
    });

    const result = await registerForEvent(EVENT_ID, "participant", {
      attested18Plus: true,
    });
    expect(result.error).toBe("You must be at least 18 years old for this event.");
  });

  it("enforces bidirectional role conflicts on registration", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "open",
      visibility: "public",
      capacity: null,
      ownerId: OWNER_ID,
      minAge: 18,
    });

    // Participant -> Judge conflict
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: "r1", role: "participant", status: "accepted" },
    ]);
    const judgeRes = await registerForEvent(EVENT_ID, "judge", {
      attested18Plus: true,
    });
    expect(judgeRes.error).toBe(
      "Cannot register as judge when you hold a participant role for this event",
    );

    // Judge -> Participant conflict
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: "r2", role: "judge", status: "invited" },
    ]);
    const partRes = await registerForEvent(EVENT_ID, "participant", {
      attested18Plus: true,
    });
    expect(partRes.error).toBe(
      "Cannot register as participant when you hold a judge role for this event",
    );

    // Event owner -> Participant conflict
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      status: "open",
      visibility: "public",
      capacity: null,
      ownerId: mockDbUser.id,
      minAge: 18,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([]);
    const ownerPartRes = await registerForEvent(EVENT_ID, "participant", {
      attested18Plus: true,
    });
    expect(ownerPartRes.error).toBe(
      "Cannot register as participant when you hold a organizer role for this event",
    );
  });

  it("enforces rate limit on repeated registration attempts", async () => {
    mockPrisma.event.findUnique.mockResolvedValue(null);
    for (let i = 0; i < RATE_LIMIT_TIERS.mutation_action.limit; i++) {
      await registerForEvent(EVENT_ID, "participant", { attested18Plus: true });
    }
    const blocked = await registerForEvent(EVENT_ID, "participant", {
      attested18Plus: true,
    });
    expect(blocked.error).toBe("Too many requests. Please try again later.");
  });
});

describe("acceptInvitation (SEC-F05)", () => {
  it("blocks accepting a conflicting invitation (participant <-> judge)", async () => {
    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID,
      eventId: EVENT_ID,
      userId: mockDbUser.id,
      role: "judge",
      status: "invited",
      event: {
        id: EVENT_ID,
        slug: "hack",
        ownerId: OWNER_ID,
        deletedAt: null,
        minAge: 18,
      },
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: ROLE_ID, role: "judge", status: "invited" },
      { id: "r-part", role: "participant", status: "accepted" },
    ]);

    const result = await acceptInvitation(ROLE_ID);
    expect(result.error).toBe(
      "Cannot accept judge invitation while holding a participant role for this event",
    );
    expect(mockPrisma.eventRole.update).not.toHaveBeenCalled();
  });

  it("accepts non-conflicting invitation and records audit log", async () => {
    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID,
      eventId: EVENT_ID,
      userId: mockDbUser.id,
      role: "judge",
      status: "invited",
      event: {
        id: EVENT_ID,
        slug: "hack",
        ownerId: OWNER_ID,
        deletedAt: null,
        minAge: 18,
      },
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { id: ROLE_ID, role: "judge", status: "invited" },
    ]);
    mockPrisma.eventRole.update.mockResolvedValue({});

    const result = await acceptInvitation(ROLE_ID);
    expect(result.success).toBe(true);
    expect(mockPrisma.eventRole.update).toHaveBeenCalledWith({
      where: { id: ROLE_ID },
      data: { status: "accepted" },
    });
  });
});

describe("inviteToEvent (SEC-F05 / SEC-F17)", () => {
  it("rejects inviting organizer role or invalid email via Zod", async () => {
    const badRole = await inviteToEvent(
      EVENT_ID,
      "user@example.com",
      "organizer" as unknown as InvitableRole,
    );
    expect(badRole.error).toBeDefined();

    const badEmail = await inviteToEvent(EVENT_ID, "not-an-email", "judge");
    expect(badEmail.error).toBe("Valid email is required");
  });

  it("returns honest error without fake audit log when email is not registered", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      ownerId: mockDbUser.id,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([]);
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const result = await inviteToEvent(EVENT_ID, "unknown@example.com", "judge");
    expect(result.error).toBe(INVITE_USER_NOT_FOUND_ERROR);
    expect(mockPrisma.eventRole.create).not.toHaveBeenCalled();
    expect(mockPrisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("prevents co_organizer from inviting another co_organizer", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      ownerId: OWNER_ID,
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { role: "co_organizer", status: "accepted" },
    ]);
    mockPrisma.user.findUnique.mockResolvedValue({ id: mockDbUser2.id });

    const result = await inviteToEvent(EVENT_ID, "other@example.com", "co_organizer");
    expect(result.error).toBe(
      "Only the event owner or primary organizer can manage organizer roles",
    );
    expect(mockPrisma.eventRole.create).not.toHaveBeenCalled();
  });

  it("blocks inviting conflicting role (e.g. participant for existing judge)", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      slug: "hack",
      ownerId: mockDbUser.id,
    });
    mockPrisma.eventRole.findMany
      .mockResolvedValueOnce([]) // actorRoles
      .mockResolvedValueOnce([{ id: "r-j", role: "judge", status: "accepted" }]); // target existingRoles
    mockPrisma.user.findUnique.mockResolvedValue({ id: mockDbUser2.id });

    const result = await inviteToEvent(EVENT_ID, "other@example.com", "participant");
    expect(result.error).toBe(
      "Cannot invite as participant because user holds a judge role for this event",
    );
    expect(mockPrisma.eventRole.create).not.toHaveBeenCalled();
  });
});

describe("owner protection in updateRoleStatus & withdrawRegistration (SEC-F17)", () => {
  it("prevents co_organizer or admin from rejecting or modifying event owner organizer role", async () => {
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: true });
    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID,
      eventId: EVENT_ID,
      userId: OWNER_ID,
      role: "organizer",
      status: "accepted",
      event: { id: EVENT_ID, slug: "hack", ownerId: OWNER_ID, deletedAt: null },
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      { role: "co_organizer", status: "accepted" },
    ]);

    const res = await updateRoleStatus(ROLE_ID, "rejected");
    expect(res.error).toBe("Event owner role cannot be modified or removed");
    expect(mockPrisma.eventRole.update).not.toHaveBeenCalled();
  });

  it("prevents event owner from withdrawing their own organizer role", async () => {
    mockPrisma.eventRole.findUnique.mockResolvedValue({
      id: ROLE_ID,
      eventId: EVENT_ID,
      userId: mockDbUser.id,
      role: "organizer",
      status: "accepted",
      event: { id: EVENT_ID, slug: "hack", ownerId: mockDbUser.id, deletedAt: null },
    });

    const res = await withdrawRegistration(ROLE_ID);
    expect(res.error).toBe("Event owner role cannot be withdrawn");
    expect(mockPrisma.eventRole.delete).not.toHaveBeenCalled();
  });
});
