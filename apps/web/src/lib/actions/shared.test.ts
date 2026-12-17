import { describe, it, expect, beforeEach } from "vitest";
import { mockPrisma, mockDbUser, mockEnsureDbUser } from "./__mocks__/setup";
import { requireOrganizer, requireOrganizerOrFail, assertOrganizer } from "./shared";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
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
