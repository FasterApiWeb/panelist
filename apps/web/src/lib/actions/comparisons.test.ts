import { describe, it, expect, beforeEach } from "vitest";
import { mockPrisma, mockDbUser, mockEnsureDbUser } from "./__mocks__/setup";
import { submitComparison } from "./comparisons";
import { getComparisonPair } from "@/lib/queries/comparisons";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const TRACK_ID = "22222222-2222-4222-8222-222222222222";
const SUB_A_ID = "33333333-3333-4333-8333-333333333333";
const SUB_B_ID = "44444444-4444-4444-8444-444444444444";
const SUB_C_ID = "55555555-5555-4555-8555-555555555555";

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
      eventId: EVENT_ID,
      event: { slug: "hack", status: "judging", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({
      id: "role1",
      role: "judge",
    });
    mockPrisma.submission.count.mockResolvedValue(2);
    mockPrisma.comparison.findFirst.mockResolvedValue(null);
    mockPrisma.comparison.create.mockResolvedValue({ id: "c1" });
    mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid UUID format", async () => {
    const result = await submitComparison({
      trackId: "not-a-uuid",
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.error).toBe("Invalid ID format");
  });

  it("rejects same winner and loser", async () => {
    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_A_ID,
    });
    expect(result.error).toBe(
      "Winner and loser must be different submissions",
    );
  });

  it("rejects when track not found", async () => {
    mockPrisma.track.findUnique.mockResolvedValue(null);
    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.error).toBe("Track not found");
  });

  it("rejects when parent event is soft-deleted", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", status: "judging", deletedAt: new Date() },
    });
    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.error).toBe("Track not found");
  });

  it("rejects when event is not in judging or live", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", status: "results", deletedAt: null },
    });
    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.error).toBe(
      "Comparisons can only be made during judging",
    );
  });

  it("allows comparison during live status", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", status: "live", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "role1" });
    mockPrisma.submission.count.mockResolvedValue(2);
    mockPrisma.comparison.findFirst.mockResolvedValue(null);
    mockPrisma.comparison.create.mockResolvedValue({ id: "c1" });
    mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-judge", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", status: "judging", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);
    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.error).toBe("Only judges can make comparisons");
  });

  it("rejects cross-event or cross-track submissions (IDOR)", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", status: "judging", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "role1" });
    mockPrisma.submission.count.mockResolvedValue(1);

    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.error).toBe(
      "Both submissions must belong to this event and track",
    );
  });

  it("prevents duplicate comparisons of same pair", async () => {
    mockPrisma.track.findUnique.mockResolvedValue({
      eventId: EVENT_ID,
      event: { slug: "hack", status: "judging", deletedAt: null },
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "role1" });
    mockPrisma.submission.count.mockResolvedValue(2);
    mockPrisma.comparison.findFirst.mockResolvedValue({ id: "existing" });
    const result = await submitComparison({
      trackId: TRACK_ID,
      winnerId: SUB_A_ID,
      loserId: SUB_B_ID,
    });
    expect(result.error).toBe(
      "You already compared these two submissions",
    );
  });
});

describe("getComparisonPair", () => {
  it("returns null when fewer than 2 submissions", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: SUB_A_ID, title: "Only One", team: { name: "Team A" } },
    ]);
    const pair = await getComparisonPair(EVENT_ID, TRACK_ID, "judge1");
    expect(pair).toBeNull();
  });

  it("returns a pair when uncompared submissions exist", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: SUB_A_ID, title: "Sub A", team: { name: "Team A" } },
      { id: SUB_B_ID, title: "Sub B", team: { name: "Team B" } },
      { id: SUB_C_ID, title: "Sub C", team: { name: "Team C" } },
    ]);
    mockPrisma.comparison.findMany.mockResolvedValue([]);

    const pair = await getComparisonPair(EVENT_ID, TRACK_ID, "judge1");
    expect(pair).not.toBeNull();
    expect(pair!.submissionA.id).toBe(SUB_A_ID);
    expect(pair!.submissionB.id).toBe(SUB_B_ID);
  });

  it("skips already compared pairs", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: SUB_A_ID, title: "Sub A", team: { name: "Team A" } },
      { id: SUB_B_ID, title: "Sub B", team: { name: "Team B" } },
      { id: SUB_C_ID, title: "Sub C", team: { name: "Team C" } },
    ]);
    mockPrisma.comparison.findMany.mockResolvedValue([
      { winnerId: SUB_A_ID, loserId: SUB_B_ID },
    ]);

    const pair = await getComparisonPair(EVENT_ID, TRACK_ID, "judge1");
    expect(pair).not.toBeNull();
    expect(pair!.submissionA.id).toBe(SUB_A_ID);
    expect(pair!.submissionB.id).toBe(SUB_C_ID);
  });

  it("returns null when all pairs compared", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: SUB_A_ID, title: "Sub A", team: { name: "Team A" } },
      { id: SUB_B_ID, title: "Sub B", team: { name: "Team B" } },
    ]);
    mockPrisma.comparison.findMany.mockResolvedValue([
      { winnerId: SUB_A_ID, loserId: SUB_B_ID },
    ]);

    const pair = await getComparisonPair(EVENT_ID, TRACK_ID, "judge1");
    expect(pair).toBeNull();
  });

  it("handles reverse-order pair detection", async () => {
    mockPrisma.submission.findMany.mockResolvedValue([
      { id: SUB_A_ID, title: "Sub A", team: { name: "Team A" } },
      { id: SUB_B_ID, title: "Sub B", team: { name: "Team B" } },
    ]);
    mockPrisma.comparison.findMany.mockResolvedValue([
      { winnerId: SUB_B_ID, loserId: SUB_A_ID },
    ]);

    const pair = await getComparisonPair(EVENT_ID, TRACK_ID, "judge1");
    expect(pair).toBeNull();
  });
});
