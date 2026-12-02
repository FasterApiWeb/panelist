import { describe, it, expect, beforeEach, vi } from "vitest";
import { mockPrisma, mockDbUser, mockEnsureDbUser } from "./__mocks__/setup";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

import { deleteEvent, restoreEvent } from "./events";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
  mockPrisma.auditLog.create.mockResolvedValue({});
});

describe("deleteEvent", () => {
  it("returns error when event not found", async () => {
    mockPrisma.event.findUnique.mockResolvedValue(null);
    const result = await deleteEvent("nonexistent");
    expect(result).toEqual({ error: "Event not found" });
  });

  it("returns error when not authorized", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      ownerId: "someone-else",
      status: "draft",
      name: "Test",
    });
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: false });
    const result = await deleteEvent("e1");
    expect(result).toEqual({ error: "Not authorized" });
  });

  it("returns error when event is not draft", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      ownerId: mockDbUser.id,
      status: "open",
      name: "Test",
    });
    const result = await deleteEvent("e1");
    expect(result).toEqual({ error: "Only draft events can be deleted" });
  });

  it("soft deletes a draft event owned by user", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      ownerId: mockDbUser.id,
      status: "draft",
      name: "Test",
    });
    mockPrisma.event.update.mockResolvedValue({});
    await expect(deleteEvent("e1")).rejects.toThrow("REDIRECT:/events");
    expect(mockPrisma.event.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "e1" },
        data: { deletedAt: expect.any(Date) },
      })
    );
  });
});

describe("restoreEvent", () => {
  it("returns error when not admin", async () => {
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: false });
    const result = await restoreEvent("e1");
    expect(result).toEqual({ error: "Not authorized" });
  });

  it("returns error when event not found", async () => {
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: true });
    mockPrisma.event.findUnique.mockResolvedValue(null);
    const result = await restoreEvent("e1");
    expect(result).toEqual({ error: "Event not found" });
  });

  it("returns error when event is not deleted", async () => {
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: true });
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      name: "Test",
      deletedAt: null,
    });
    const result = await restoreEvent("e1");
    expect(result).toEqual({ error: "Event is not deleted" });
  });

  it("restores a deleted event", async () => {
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: true });
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      name: "Test",
      deletedAt: new Date(),
    });
    mockPrisma.event.update.mockResolvedValue({});
    const result = await restoreEvent("e1");
    expect(result).toEqual({ success: true });
    expect(mockPrisma.event.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "e1" },
        data: { deletedAt: null },
      })
    );
  });
});
