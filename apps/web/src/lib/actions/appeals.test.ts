import { describe, it, expect, beforeEach } from "vitest";
import { mockPrisma, mockDbUser, mockEnsureDbUser } from "./__mocks__/setup";
import { submitAppeal, decideAppeal } from "./appeals";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
});

describe("submitAppeal", () => {
  const mockResult = {
    id: "res-1",
    eventId: "e1",
    submission: { teamId: "t1" },
    event: { slug: "hack-2024", status: "results" },
  };

  it("submits appeal when authorized team member during results", async () => {
    mockPrisma.result.findUnique.mockResolvedValue(mockResult);
    mockPrisma.teamMember.findFirst.mockResolvedValue({ id: "tm1" });
    mockPrisma.appeal.findFirst.mockResolvedValue(null);
    mockPrisma.appeal.create.mockResolvedValue({ id: "a1" });
    mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await submitAppeal("res-1", "Scoring error");
    expect(result.success).toBe(true);
    expect(mockPrisma.appeal.create).toHaveBeenCalledWith({
      data: {
        resultId: "res-1",
        teamId: "t1",
        reason: "Scoring error",
      },
    });
  });

  it("rejects empty reason", async () => {
    const result = await submitAppeal("res-1", "");
    expect(result.error).toBe("Appeal reason is required");
  });

  it("rejects whitespace-only reason", async () => {
    const result = await submitAppeal("res-1", "   ");
    expect(result.error).toBe("Appeal reason is required");
  });

  it("rejects reason exceeding 2000 characters", async () => {
    const result = await submitAppeal("res-1", "x".repeat(2001));
    expect(result.error).toBe("Reason must be 2000 characters or less");
  });

  it("rejects when result not found", async () => {
    mockPrisma.result.findUnique.mockResolvedValue(null);
    const result = await submitAppeal("bad-id", "Reason");
    expect(result.error).toBe("Result not found");
  });

  it("rejects when event is not in results phase", async () => {
    mockPrisma.result.findUnique.mockResolvedValue({
      ...mockResult,
      event: { slug: "hack-2024", status: "judging" },
    });
    const result = await submitAppeal("res-1", "Reason");
    expect(result.error).toBe(
      "Appeals can only be submitted during the results phase"
    );
  });

  it("rejects non-team-member", async () => {
    mockPrisma.result.findUnique.mockResolvedValue(mockResult);
    mockPrisma.teamMember.findFirst.mockResolvedValue(null);
    const result = await submitAppeal("res-1", "Reason");
    expect(result.error).toBe("Only team members can appeal their results");
  });

  it("prevents duplicate appeals for same result", async () => {
    mockPrisma.result.findUnique.mockResolvedValue(mockResult);
    mockPrisma.teamMember.findFirst.mockResolvedValue({ id: "tm1" });
    mockPrisma.appeal.findFirst.mockResolvedValue({ id: "existing" });
    const result = await submitAppeal("res-1", "Reason");
    expect(result.error).toBe(
      "An appeal has already been submitted for this result"
    );
  });

  it("trims the reason", async () => {
    mockPrisma.result.findUnique.mockResolvedValue(mockResult);
    mockPrisma.teamMember.findFirst.mockResolvedValue({ id: "tm1" });
    mockPrisma.appeal.findFirst.mockResolvedValue(null);
    mockPrisma.appeal.create.mockResolvedValue({ id: "a1" });
    mockPrisma.auditLog.create.mockResolvedValue({});

    await submitAppeal("res-1", "  Trimmed reason  ");
    expect(mockPrisma.appeal.create).toHaveBeenCalledWith({
      data: {
        resultId: "res-1",
        teamId: "t1",
        reason: "Trimmed reason",
      },
    });
  });
});

describe("decideAppeal", () => {
  const mockAppeal = {
    id: "a1",
    decision: null,
    result: {
      event: { id: "e1", slug: "hack-2024" },
    },
  };

  it("decides appeal when organizer provides decision", async () => {
    mockPrisma.appeal.findUnique.mockResolvedValue(mockAppeal);
    mockPrisma.eventRole.findFirst.mockResolvedValue({ id: "role1" });
    mockPrisma.appeal.update.mockResolvedValue({});
    mockPrisma.auditLog.create.mockResolvedValue({});

    const result = await decideAppeal("a1", "Appeal upheld, score adjusted");
    expect(result.success).toBe(true);
    expect(mockPrisma.appeal.update).toHaveBeenCalledWith({
      where: { id: "a1" },
      data: {
        decision: "Appeal upheld, score adjusted",
        decidedBy: mockDbUser.id,
      },
    });
  });

  it("rejects empty decision", async () => {
    const result = await decideAppeal("a1", "");
    expect(result.error).toBe("Decision is required");
  });

  it("rejects whitespace-only decision", async () => {
    const result = await decideAppeal("a1", "   ");
    expect(result.error).toBe("Decision is required");
  });

  it("returns error for nonexistent appeal", async () => {
    mockPrisma.appeal.findUnique.mockResolvedValue(null);
    const result = await decideAppeal("bad-id", "Decision");
    expect(result.error).toBe("Appeal not found");
  });

  it("rejects already decided appeal", async () => {
    mockPrisma.appeal.findUnique.mockResolvedValue({
      ...mockAppeal,
      decision: "Already done",
    });
    const result = await decideAppeal("a1", "New decision");
    expect(result.error).toBe("Appeal already decided");
  });

  it("rejects non-organizer", async () => {
    mockPrisma.appeal.findUnique.mockResolvedValue(mockAppeal);
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);
    const result = await decideAppeal("a1", "Decision");
    expect(result.error).toBe("Not authorized");
  });
});
