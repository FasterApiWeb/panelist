import { describe, it, expect, beforeEach } from "vitest";
import {
  mockPrisma,
  mockDbUser,
  mockDbUser2,
  mockEnsureDbUser,
} from "./__mocks__/setup";
import {
  createSeries,
  updateSeries,
  deleteSeries,
  addEventToSeries,
  removeEventFromSeries,
} from "./series";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
});

describe("createSeries", () => {
  it("creates a series with valid name", async () => {
    mockPrisma.eventSeries.create.mockResolvedValue({ id: "s1" });
    const result = await createSeries("Hackathon Series");
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ id: "s1" });
    expect(mockPrisma.eventSeries.create).toHaveBeenCalledWith({
      data: { name: "Hackathon Series", ownerId: mockDbUser.id },
    });
  });

  it("rejects empty name", async () => {
    const result = await createSeries("");
    expect(result.error).toBe("Series name is required");
  });

  it("rejects whitespace-only name", async () => {
    const result = await createSeries("   ");
    expect(result.error).toBe("Series name is required");
  });

  it("rejects name exceeding 200 characters", async () => {
    const result = await createSeries("x".repeat(201));
    expect(result.error).toBe("Name must be 200 characters or less");
  });

  it("trims the name", async () => {
    mockPrisma.eventSeries.create.mockResolvedValue({ id: "s2" });
    await createSeries("  Trimmed Name  ");
    expect(mockPrisma.eventSeries.create).toHaveBeenCalledWith({
      data: { name: "Trimmed Name", ownerId: mockDbUser.id },
    });
  });
});

describe("updateSeries", () => {
  it("updates name for owner", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: mockDbUser.id,
    });
    mockPrisma.eventSeries.update.mockResolvedValue({});
    const result = await updateSeries("s1", "New Name");
    expect(result.success).toBe(true);
  });

  it("rejects non-owner", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: "someone-else",
    });
    const result = await updateSeries("s1", "New Name");
    expect(result.error).toBe("Not authorized");
  });

  it("returns error for nonexistent series", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue(null);
    const result = await updateSeries("bad-id", "Name");
    expect(result.error).toBe("Series not found");
  });

  it("rejects empty name", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: mockDbUser.id,
    });
    const result = await updateSeries("s1", "");
    expect(result.error).toBe("Series name is required");
  });
});

describe("deleteSeries", () => {
  it("deletes an empty series for owner", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: mockDbUser.id,
      _count: { events: 0 },
    });
    mockPrisma.eventSeries.delete.mockResolvedValue({});
    const result = await deleteSeries("s1");
    expect(result.success).toBe(true);
  });

  it("rejects deletion when events exist", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: mockDbUser.id,
      _count: { events: 3 },
    });
    const result = await deleteSeries("s1");
    expect(result.error).toBe(
      "Remove all events from this series before deleting"
    );
  });

  it("rejects non-owner", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: "someone-else",
      _count: { events: 0 },
    });
    const result = await deleteSeries("s1");
    expect(result.error).toBe("Not authorized");
  });

  it("returns error for nonexistent series", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue(null);
    const result = await deleteSeries("bad-id");
    expect(result.error).toBe("Series not found");
  });
});

describe("addEventToSeries", () => {
  it("adds event to series when user owns both", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: mockDbUser.id,
    });
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      ownerId: mockDbUser.id,
      slug: "my-event",
    });
    mockPrisma.event.update.mockResolvedValue({});
    const result = await addEventToSeries("e1", "s1");
    expect(result.success).toBe(true);
    expect(mockPrisma.event.update).toHaveBeenCalledWith({
      where: { id: "e1" },
      data: { seriesId: "s1" },
    });
  });

  it("rejects when user does not own series", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: "someone-else",
    });
    const result = await addEventToSeries("e1", "s1");
    expect(result.error).toBe("Not authorized");
  });

  it("rejects when user does not own event", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: mockDbUser.id,
    });
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      ownerId: "someone-else",
      slug: "their-event",
    });
    const result = await addEventToSeries("e1", "s1");
    expect(result.error).toBe("Not authorized");
  });

  it("returns error for nonexistent series", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue(null);
    const result = await addEventToSeries("e1", "bad-id");
    expect(result.error).toBe("Series not found");
  });

  it("returns error for nonexistent event", async () => {
    mockPrisma.eventSeries.findUnique.mockResolvedValue({
      id: "s1",
      ownerId: mockDbUser.id,
    });
    mockPrisma.event.findUnique.mockResolvedValue(null);
    const result = await addEventToSeries("bad-id", "s1");
    expect(result.error).toBe("Event not found");
  });
});

describe("removeEventFromSeries", () => {
  it("removes event from series for owner", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      ownerId: mockDbUser.id,
      slug: "my-event",
      seriesId: "s1",
    });
    mockPrisma.event.update.mockResolvedValue({});
    const result = await removeEventFromSeries("e1");
    expect(result.success).toBe(true);
    expect(mockPrisma.event.update).toHaveBeenCalledWith({
      where: { id: "e1" },
      data: { seriesId: null },
    });
  });

  it("rejects when event is not in a series", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      ownerId: mockDbUser.id,
      slug: "my-event",
      seriesId: null,
    });
    const result = await removeEventFromSeries("e1");
    expect(result.error).toBe("Event is not in a series");
  });

  it("rejects non-owner", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: "e1",
      ownerId: "someone-else",
      slug: "their-event",
      seriesId: "s1",
    });
    const result = await removeEventFromSeries("e1");
    expect(result.error).toBe("Not authorized");
  });
});
