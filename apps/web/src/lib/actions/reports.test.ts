import { describe, it, expect, beforeEach } from "vitest";
import { mockPrisma, mockDbUser, mockEnsureDbUser } from "./__mocks__/setup";
import { submitReport, resolveReport } from "./reports";
import { RATE_LIMIT_TIERS, resetInMemoryRateLimiter } from "@/lib/rate-limit";

const TARGET_ID = "11111111-1111-4111-8111-111111111111";
const REPORT_ID = "22222222-2222-4222-8222-222222222222";

function mockAllTargetsExist() {
  mockPrisma.submission.findUnique.mockResolvedValue({ id: TARGET_ID });
  mockPrisma.user.findUnique.mockResolvedValue({ id: TARGET_ID });
  mockPrisma.team.findUnique.mockResolvedValue({ id: TARGET_ID });
  mockPrisma.event.findUnique.mockResolvedValue({ id: TARGET_ID });
}

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
  resetInMemoryRateLimiter();
});

describe("submitReport", () => {
  it("creates a report with valid data", async () => {
    mockPrisma.submission.findUnique.mockResolvedValue({ id: TARGET_ID });
    mockPrisma.report.findFirst.mockResolvedValue(null);
    mockPrisma.report.create.mockResolvedValue({ id: REPORT_ID });
    const result = await submitReport({
      targetType: "submission",
      targetId: TARGET_ID,
      reason: "Plagiarism detected",
    });
    expect(result.success).toBe(true);
    expect(mockPrisma.report.create).toHaveBeenCalledWith({
      data: {
        reporterId: mockDbUser.id,
        targetType: "submission",
        targetId: TARGET_ID,
        reason: "Plagiarism detected",
      },
    });
  });

  it("rejects invalid target type", async () => {
    const result = await submitReport({
      targetType: "comment",
      targetId: TARGET_ID,
      reason: "Spam",
    });
    expect(result.error).toBe("Invalid target type");
  });

  it("rejects invalid targetId UUID", async () => {
    const result = await submitReport({
      targetType: "submission",
      targetId: "not-a-uuid",
      reason: "Spam",
    });
    expect(result.error).toBe("Invalid ID format");
  });

  it("rejects nonexistent target (SEC-F23)", async () => {
    mockPrisma.submission.findUnique.mockResolvedValue(null);
    const result = await submitReport({
      targetType: "submission",
      targetId: TARGET_ID,
      reason: "Plagiarism",
    });
    expect(result.error).toBe("Reported target not found");
    expect(mockPrisma.report.create).not.toHaveBeenCalled();
  });

  it("accepts all valid target types when target exists", async () => {
    mockAllTargetsExist();
    for (const type of ["submission", "user", "team", "event"]) {
      mockPrisma.report.findFirst.mockResolvedValue(null);
      mockPrisma.report.create.mockResolvedValue({ id: "r-" + type });
      const result = await submitReport({
        targetType: type,
        targetId: TARGET_ID,
        reason: "Some reason",
      });
      expect(result.success).toBe(true);
    }
  });

  it("rejects empty reason", async () => {
    const result = await submitReport({
      targetType: "user",
      targetId: TARGET_ID,
      reason: "",
    });
    expect(result.error).toBe("Report reason is required");
  });

  it("rejects whitespace-only reason", async () => {
    const result = await submitReport({
      targetType: "user",
      targetId: TARGET_ID,
      reason: "   ",
    });
    expect(result.error).toBe("Report reason is required");
  });

  it("rejects reason exceeding 2000 characters", async () => {
    const result = await submitReport({
      targetType: "user",
      targetId: TARGET_ID,
      reason: "x".repeat(2001),
    });
    expect(result.error).toBe("Reason must be 2000 characters or less");
  });

  it("prevents duplicate pending reports", async () => {
    mockPrisma.submission.findUnique.mockResolvedValue({ id: TARGET_ID });
    mockPrisma.report.findFirst.mockResolvedValue({ id: "existing" });
    const result = await submitReport({
      targetType: "submission",
      targetId: TARGET_ID,
      reason: "Already reported",
    });
    expect(result.error).toBe("You already have a pending report for this");
  });

  it("enforces rate limit on repeated submissions", async () => {
    mockPrisma.submission.findUnique.mockResolvedValue({ id: TARGET_ID });
    mockPrisma.report.findFirst.mockResolvedValue(null);
    mockPrisma.report.create.mockResolvedValue({ id: REPORT_ID });

    for (let i = 0; i < RATE_LIMIT_TIERS.mutation_action.limit; i++) {
      const res = await submitReport({
        targetType: "submission",
        targetId: TARGET_ID,
        reason: `Reason ${i}`,
      });
      expect(res.success).toBe(true);
    }

    const blocked = await submitReport({
      targetType: "submission",
      targetId: TARGET_ID,
      reason: "Too fast",
    });
    expect(blocked.error).toBe("Too many requests. Please try again later.");
  });
});

describe("resolveReport", () => {
  it("resolves a report as reviewed by admin", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: REPORT_ID,
      status: "pending",
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: mockDbUser.id,
      isAdmin: true,
    });
    mockPrisma.report.update.mockResolvedValue({});
    const result = await resolveReport(REPORT_ID, {
      status: "reviewed",
      action: "User warned",
    });
    expect(result.success).toBe(true);
    expect(mockPrisma.report.update).toHaveBeenCalledWith({
      where: { id: REPORT_ID },
      data: { status: "reviewed", action: "User warned" },
    });
  });

  it("resolves a report as dismissed", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: REPORT_ID,
      status: "pending",
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: mockDbUser.id,
      isAdmin: true,
    });
    mockPrisma.report.update.mockResolvedValue({});
    const result = await resolveReport(REPORT_ID, { status: "dismissed" });
    expect(result.success).toBe(true);
  });

  it("rejects invalid reportId UUID", async () => {
    const result = await resolveReport("bad-id", { status: "reviewed" });
    expect(result.error).toBe("Invalid ID format");
  });

  it("rejects invalid status", async () => {
    const result = await resolveReport(REPORT_ID, { status: "approved" });
    expect(result.error).toBe("Status must be reviewed or dismissed");
  });

  it("rejects non-admin user", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: REPORT_ID,
      status: "pending",
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: mockDbUser.id,
      isAdmin: false,
    });
    const result = await resolveReport(REPORT_ID, { status: "reviewed" });
    expect(result.error).toBe("Only admins can resolve reports");
  });

  it("rejects already resolved report", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: REPORT_ID,
      status: "reviewed",
    });
    const result = await resolveReport(REPORT_ID, { status: "dismissed" });
    expect(result.error).toBe("Report already resolved");
  });

  it("returns error for nonexistent report", async () => {
    mockPrisma.report.findUnique.mockResolvedValue(null);
    const result = await resolveReport(REPORT_ID, { status: "reviewed" });
    expect(result.error).toBe("Report not found");
  });

  it("sets action to null when not provided", async () => {
    mockPrisma.report.findUnique.mockResolvedValue({
      id: REPORT_ID,
      status: "pending",
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: mockDbUser.id,
      isAdmin: true,
    });
    mockPrisma.report.update.mockResolvedValue({});
    await resolveReport(REPORT_ID, { status: "dismissed" });
    expect(mockPrisma.report.update).toHaveBeenCalledWith({
      where: { id: REPORT_ID },
      data: { status: "dismissed", action: null },
    });
  });
});
