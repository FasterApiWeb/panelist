import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma, mockDbUser, mockEnsureDbUser } from "./__mocks__/setup";

const mockHeaders = vi.fn().mockResolvedValue(new Headers());
vi.mock("next/headers", () => ({
  headers: () => mockHeaders(),
}));

import {
  requireOrganizer,
  requireOrganizerOrFail,
  assertOrganizer,
  logAudit,
  resolveAuditCategory,
} from "./shared";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    if (typeof model === "object" && model !== null) {
      Object.values(model).forEach((fn) => {
        if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
      });
    }
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
  mockHeaders.mockResolvedValue(new Headers());
});

describe("requireOrganizer", () => {
  it("returns true when user is organizer", async () => {
    mockPrisma.eventRole.findFirst.mockResolvedValue({
      id: "r1",
      role: "organizer",
      status: "accepted",
    });
    const result = await requireOrganizer("e1", "u1");
    expect(result).toBe(true);
  });

  it("returns true when user is co_organizer", async () => {
    mockPrisma.eventRole.findFirst.mockResolvedValue({
      id: "r1",
      role: "co_organizer",
      status: "accepted",
    });
    const result = await requireOrganizer("e1", "u1");
    expect(result).toBe(true);
  });

  it("returns false when user has no organizer role", async () => {
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);
    const result = await requireOrganizer("e1", "u1");
    expect(result).toBe(false);
  });
});

describe("requireOrganizerOrFail", () => {
  it("returns null when user is organizer", async () => {
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "r1" });
    const result = await requireOrganizerOrFail("e1", "u1");
    expect(result).toBeNull();
  });

  it("returns error when user is not organizer", async () => {
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);
    const result = await requireOrganizerOrFail("e1", "u1");
    expect(result).toEqual({ error: "Not authorized" });
  });
});

describe("assertOrganizer", () => {
  it("resolves for organizer", async () => {
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "r1" });
    await expect(assertOrganizer("e1", "u1")).resolves.toBeUndefined();
  });
  it("throws for non-organizer (cannot be discarded)", async () => {
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);
    await expect(assertOrganizer("e1", "u1")).rejects.toThrow("Not authorized");
  });
});

describe("resolveAuditCategory & logAudit (#28)", () => {
  it("resolves AuditCategory across taxonomy and entity fallbacks", () => {
    expect(resolveAuditCategory("sponsor", "confirmed")).toBe("sponsor");
    expect(resolveAuditCategory("submission", "winner_contact_viewed")).toBe("sponsor");
    expect(resolveAuditCategory("event", "restored")).toBe("admin");
    expect(resolveAuditCategory("event", "created")).toBe("event");
    expect(resolveAuditCategory("event_role", "registered")).toBe("registration");
    expect(resolveAuditCategory("event_role", "invited")).toBe("rbac");
    expect(resolveAuditCategory("organization_member", "added")).toBe("rbac");
    expect(resolveAuditCategory("score", "scored")).toBe("judging");
    expect(resolveAuditCategory("ticket", "checked_in")).toBe("ticket");
    expect(resolveAuditCategory("report", "resolved")).toBe("moderation");
    expect(resolveAuditCategory("custom_entity", "unknown")).toBe("domain");
    expect(resolveAuditCategory("event", "created", "auth")).toBe("auth");
  });

  it("populates category, requestId from headers, and redacts sensitive fields", async () => {
    mockHeaders.mockResolvedValue(new Headers({ "x-request-id": "req-abc-123" }));
    mockPrisma.auditLog.create.mockResolvedValue({ id: "audit-1" });

    await logAudit({
      actorId: "u1",
      eventId: "e1",
      entity: "submission",
      entityId: "sub-1",
      action: "winner_contact_viewed",
      before: {
        email: "winner@example.com",
        qrCode: "PNL-1234",
        adobeVersion: "2026",
      },
      after: {
        token: "secret-jwt-token",
        nested: {
          password: "hunter2",
          dob: "2000-01-01",
          safeLabel: "confirmed",
        },
      },
      metadata: {
        database_url: "postgresql://user:pass@localhost/db",
        sponsorId: "sp-1",
      },
    });

    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        actorId: "u1",
        eventId: "e1",
        category: "sponsor",
        entity: "submission",
        entityId: "sub-1",
        action: "winner_contact_viewed",
        requestId: "req-abc-123",
        before: {
          email: "[REDACTED]",
          qrCode: "[REDACTED]",
          adobeVersion: "2026",
        },
        after: {
          token: "[REDACTED]",
          nested: {
            password: "[REDACTED]",
            dob: "[REDACTED]",
            safeLabel: "confirmed",
          },
        },
        metadata: {
          database_url: "[REDACTED]",
          sponsorId: "sp-1",
        },
      },
    });
  });
});
