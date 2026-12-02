import { describe, it, expect, beforeEach } from "vitest";
import { mockPrisma, mockDbUser, mockEnsureDbUser } from "./__mocks__/setup";
import { submitComparison, getComparisonPair } from "./comparisons";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
});

describe("submitComparison", () => {
  it("submits comparison when authorized judge during judging", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: "e1",
      event: { slug: "hack", status: "judging" },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({
      id: "role1",
      role: "judge",
    });
    mockPrisma.comparison.findFirst.mockResolvedValue(null);
    mockPrisma.comparison.create.mockResolvedValue({ id: "c1" });
    mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await submitComparison({
      trackId: "t1",
      winnerId: "sub-a",
      loserId: "sub-b",
    });
    expect(result.success).toBe(true);
  });

  it("rejects same winner and loser", async () => {
    const result = await submitComparison({
      trackId: "t1",
      winnerId: "sub-a",
      loserId: "sub-a",
    });
    expect(result.error).toBe(
      "Winner and loser must be different submissions"
    );
  });

  it("rejects when track not found", async () => {
    mockPrisma.track.findUnique.mockResolvedValue(null);
    const result = await submitComparison({
      trackId: "bad",
      winnerId: "a",
      loserId: "b",
    });
    expect(result.error).toBe("Track not found");
  });

  it("rejects when event is not in judging or live", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: "e1",
      event: { slug: "hack", status: "results" },
    });
    const result = await submitComparison({
      trackId: "t1",
      winnerId: "a",
      loserId: "b",
    });
    expect(result.error).toBe(
      "Comparisons can only be made during judging"
    );
  });

  it("allows comparison during live status", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: "e1",
      event: { slug: "hack", status: "live" },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "role1" });
    mockPrisma.comparison.findFirst.mockResolvedValue(null);
    mockPrisma.comparison.create.mockResolvedValue({ id: "c1" });
    mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await submitComparison({
      trackId: "t1",
      winnerId: "a",
      loserId: "b",
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-judge", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: "e1",
      event: { slug: "hack", status: "judging" },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);
    const result = await submitComparison({
      trackId: "t1",
      winnerId: "a",
      loserId: "b",
    });
    expect(result.error).toBe("Only judges can make comparisons");
  });

  it("prevents duplicate comparisons of same pair", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: "e1",
      event: { slug: "hack", status: "judging" },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "role1" });
    mockPrisma.comparison.findFirst.mockResolvedValue({ id: "existing" });
    const result = await submitComparison({
      trackId: "t1",
      winnerId: "a",
      loserId: "b",
    });
    expect(result.error).toBe(
      "You already compared these two submissions"
    );
  });
});

describe("getComparisonPair", () => {
  it("returns null when fewer than 2 submissions", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: "s1", title: "Only One", team: { name: "Team A" } },
    ]);
    const pair = await getComparisonPair("e1", "t1", "judge1");
    expect(pair).toBeNull();
  });

  it("returns a pair when uncompared submissions exist", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: "s1", title: "Sub A", team: { name: "Team A" } },
      { id: "s2", title: "Sub B", team: { name: "Team B" } },
      { id: "s3", title: "Sub C", team: { name: "Team C" } },
    ]);
    mockPrisma.comparison.findMany.mockResolvedValue([]);

    const pair = await getComparisonPair("e1", "t1", "judge1");
    expect(pair).not.toBeNull();
    expect(pair!.submissionA.id).toBe("s1");
    expect(pair!.submissionB.id).toBe("s2");
  });

  it("skips already compared pairs", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: "s1", title: "Sub A", team: { name: "Team A" } },
      { id: "s2", title: "Sub B", team: { name: "Team B" } },
      { id: "s3", title: "Sub C", team: { name: "Team C" } },
    ]);
    mockPrisma.comparison.findMany.mockResolvedValue([
      { winnerId: "s1", loserId: "s2" },
    ]);

    const pair = await getComparisonPair("e1", "t1", "judge1");
    expect(pair).not.toBeNull();
    expect(pair!.submissionA.id).toBe("s1");
    expect(pair!.submissionB.id).toBe("s3");
  });

  it("returns null when all pairs compared", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: "s1", title: "Sub A", team: { name: "Team A" } },
      { id: "s2", title: "Sub B", team: { name: "Team B" } },
    ]);
    mockPrisma.comparison.findMany.mockResolvedValue([
      { winnerId: "s1", loserId: "s2" },
    ]);

    const pair = await getComparisonPair("e1", "t1", "judge1");
    expect(pair).toBeNull();
  });

  it("handles reverse-order pair detection", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: "s1", title: "Sub A", team: { name: "Team A" } },
      { id: "s2", title: "Sub B", team: { name: "Team B" } },
    ]);
    mockPrisma.comparison.findMany.mockResolvedValue([
      { winnerId: "s2", loserId: "s1" },
    ]);

    const pair = await getComparisonPair("e1", "t1", "judge1");
    expect(pair).toBeNull();
  });
});
