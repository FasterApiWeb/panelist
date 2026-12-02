import { describe, it, expect, beforeEach } from "vitest";
import { mockPrisma, mockDbUser, mockEnsureDbUser } from "./__mocks__/setup";
import { submitReport, resolveReport } from "./reports";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
});

describe("submitReport", () => {
  it("creates a report with valid data", async () => {
    mockPrisma.report.findFirst.mockResolvedValue(null);
    mockPrisma.report.create.mockResolvedValue({ id: "r1" });
    const result = await submitReport({
      targetType: "submission",
      targetId: "sub-1",
      reason: "Plagiarism detected",
    });
    expect(result.success).toBe(true);
    expect(mockPrisma.report.create).toHaveBeenCalledWith({
      data: {
        reporterId: mockDbUser.id,
        targetType: "submission",
        targetId: "sub-1",
        reason: "Plagiarism detected",
      },
    });
  });

  it("rejects invalid target type", async () => {
    const result = await submitReport({
      targetType: "comment",
      targetId: "c1",
      reason: "Spam",
    });
    expect(result.error).toBe("Invalid target type");
  });

  it("accepts all valid target types", async () => {
    for (const type of ["submission", "user", "team", "event"]) {
      mockPrisma.report.findFirst.mockResolvedValue(null);
      mockPrisma.report.create.mockResolvedValue({ id: "r-" + type });
      const result = await submitReport({
        targetType: type,
        targetId: "id-1",
        reason: "Some reason",
      });
      expect(result.success).toBe(true);
    }
  });

  it("rejects empty reason", async () => {
    const result = await submitReport({
      targetType: "user",
      targetId: "u1",
      reason: "",
    });
    expect(result.error).toBe("Report reason is required");
  });

  it("rejects whitespace-only reason", async () => {
    const result = await submitReport({
      targetType: "user",
      targetId: "u1",
      reason: "   ",
    });
    expect(result.error).toBe("Report reason is required");
  });

  it("rejects reason exceeding 2000 characters", async () => {
    const result = await submitReport({
      targetType: "user",
      targetId: "u1",
      reason: "x".repeat(2001),
    });
    expect(result.error).toBe("Reason must be 2000 characters or less");
  });

  it("prevents duplicate pending reports", async () => {
    mockPrisma.report.findFirst.mockResolvedValue({ id: "existing" });
    const result = await submitReport({
      targetType: "submission",
      targetId: "sub-1",
      reason: "Already reported",
    });
    expect(result.error).toBe("You already have a pending report for this");
  });
});

describe("resolveReport", () => {
  it("resolves a report as reviewed by admin", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: "r1",
      status: "pending",
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: mockDbUser.id,
      isAdmin: true,
    });
    mockPrisma.report.update.mockResolvedValue({});
    const result = await resolveReport("r1", {
      status: "reviewed",
      action: "User warned",
    });
    expect(result.success).toBe(true);
    expect(mockPrisma.report.update).toHaveBeenCalledWith({
      where: { id: "r1" },
      data: { status: "reviewed", action: "User warned" },
    });
  });

  it("resolves a report as dismissed", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: "r1",
      status: "pending",
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: mockDbUser.id,
      isAdmin: true,
    });
    mockPrisma.report.update.mockResolvedValue({});
    const result = await resolveReport("r1", { status: "dismissed" });
    expect(result.success).toBe(true);
  });

  it("rejects invalid status", async () => {
    const result = await resolveReport("r1", { status: "approved" });
    expect(result.error).toBe("Status must be reviewed or dismissed");
  });

  it("rejects non-admin user", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: "r1",
      status: "pending",
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: mockDbUser.id,
      isAdmin: false,
    });
    const result = await resolveReport("r1", { status: "reviewed" });
    expect(result.error).toBe("Only admins can resolve reports");
  });

  it("rejects already resolved report", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: "r1",
      status: "reviewed",
    });
    const result = await resolveReport("r1", { status: "dismissed" });
    expect(result.error).toBe("Report already resolved");
  });

  it("returns error for nonexistent report", async () => {
    mockPrisma.report.findUnique.mockResolvedValue(null);
    const result = await resolveReport("bad-id", { status: "reviewed" });
    expect(result.error).toBe("Report not found");
  });

  it("sets action to null when not provided", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: "r1",
      status: "pending",
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: mockDbUser.id,
      isAdmin: true,
    });
    mockPrisma.report.update.mockResolvedValue({});
    await resolveReport("r1", { status: "dismissed" });
    expect(mockPrisma.report.update).toHaveBeenCalledWith({
      where: { id: "r1" },
      data: { status: "dismissed", action: null },
    });
  });
});
