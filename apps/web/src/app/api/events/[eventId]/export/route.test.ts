import { describe, it, expect, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import {
  mockDbUser,
  mockEnsureDbUser,
  mockGetUser,
  mockPrisma,
  mockUser,
} from "@/lib/actions/__mocks__/setup";
import { GET } from "./route";
import { RATE_LIMIT_TIERS, resetInMemoryRateLimiter } from "@/lib/rate-limit";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";

function makeRequest(url: string) {
  return new NextRequest(url);
}

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  mockGetUser.mockResolvedValue(mockUser);
  mockEnsureDbUser.mockResolvedValue(mockDbUser);
  resetInMemoryRateLimiter();
});

describe("GET /api/events/[eventId]/export (SEC-F13)", () => {
  it("returns 401 JSON when unauthenticated (never redirects)", async () => {
    mockGetUser.mockResolvedValue(null);

    const res = await GET(
      makeRequest(`https://panelist.local/api/events/${EVENT_ID}/export`),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    );

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Unauthorized",
      code: "UNAUTHORIZED",
    });
  });

  it("returns 400 VALIDATION_ERROR when eventId is not a valid UUID", async () => {
    const res = await GET(
      makeRequest("https://panelist.local/api/events/not-a-uuid/export"),
      { params: Promise.resolve({ eventId: "not-a-uuid" }) },
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("returns 403 FORBIDDEN when authenticated user is not organizer, owner, or admin", async () => {
    mockEnsureDbUser.mockResolvedValue({ ...mockDbUser, isAdmin: false });
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      name: "Hack",
      slug: "hack",
      ownerId: "someone-else",
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);

    const res = await GET(
      makeRequest(`https://panelist.local/api/events/${EVENT_ID}/export`),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    );

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({
      error: "Not authorized",
      code: "FORBIDDEN",
    });
  });

  it("returns 400 VALIDATION_ERROR for invalid export type query param", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      name: "Hack",
      slug: "hack",
      ownerId: mockDbUser.id,
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);

    const res = await GET(
      makeRequest(`https://panelist.local/api/events/${EVENT_ID}/export?type=secrets`),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    );

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION_ERROR");
  });

  it("neutralizes CSV formula payloads and sanitizes Content-Disposition filename", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      name: "Hack",
      slug: "hack\r\n2026",
      ownerId: "other-owner",
    });
    // Authorized via co_organizer role
    mockPrisma.eventRole.findFirst.mockResolvedValue({
      id: "role-coorg",
      role: "co_organizer",
      status: "accepted",
    });
    mockPrisma.eventRole.findMany.mockResolvedValue([
      {
        role: "participant",
        status: "accepted",
        appliedAt: new Date("2026-01-01T00:00:00Z"),
        user: {
          name: "=CMD|'/C calc'!A0",
          email: "+evil@example.com",
          handle: "@formula",
        },
      },
      {
        role: "judge",
        status: "accepted",
        appliedAt: new Date("2026-01-02T00:00:00Z"),
        user: {
          name: "  -1+1",
          email: "\t@SUM(1,1)",
          handle: "safe_handle",
        },
      },
    ]);

    const res = await GET(
      makeRequest(`https://panelist.local/api/events/${EVENT_ID}/export?type=participants`),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="hack--2026-participants.csv"',
    );

    const csv = await res.text();
    const lines = csv.split("\n");
    expect(lines[0]).toBe("Name,Email,Handle,Role,Status,Applied At");
    expect(lines[1]).toContain("'=CMD|'/C calc'!A0,'+evil@example.com,'@formula");
    expect(lines[2]).toContain("'  -1+1,\"'\t@SUM(1,1)\",safe_handle");
  });

  it("exports only teamVisibleText (never privateNote) in scores CSV and enforces rate limit", async () => {
    mockPrisma.event.findUnique.mockResolvedValue({
      id: EVENT_ID,
      name: "Hack",
      slug: "hack",
      ownerId: mockDbUser.id,
    });
    mockPrisma.eventRole.findFirst.mockResolvedValue(null);
    mockPrisma.assignment.findMany.mockResolvedValue([
      {
        submission: { team: { name: "Alpha" } },
        judge: { name: "Judge One" },
        feedback: { teamVisibleText: "=HYPERLINK(\"http://evil.com\")" },
        scores: [
          {
            criterion: { name: "Impact" },
            value: 9,
            updatedAt: new Date("2026-01-03T00:00:00Z"),
          },
        ],
      },
    ]);

    const res = await GET(
      makeRequest(`https://panelist.local/api/events/${EVENT_ID}/export?type=scores`),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    );
    expect(res.status).toBe(200);
    const csv = await res.text();
    expect(csv).toContain("'=HYPERLINK(");

    for (let i = 1; i < RATE_LIMIT_TIERS.export_csv.limit; i++) {
      const ok = await GET(
        makeRequest(`https://panelist.local/api/events/${EVENT_ID}/export?type=scores`),
        { params: Promise.resolve({ eventId: EVENT_ID }) },
      );
      expect(ok.status).toBe(200);
    }

    const blocked = await GET(
      makeRequest(`https://panelist.local/api/events/${EVENT_ID}/export?type=scores`),
      { params: Promise.resolve({ eventId: EVENT_ID }) },
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
  });
});
