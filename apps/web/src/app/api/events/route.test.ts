import { describe, it, expect, beforeEach } from "vitest";
import { mockPrisma } from "@/lib/actions/__mocks__/setup";
import { GET } from "./route";
import { RATE_LIMIT_TIERS, resetInMemoryRateLimiter } from "@/lib/rate-limit";
import { PUBLIC_EVENT_DIRECTORY_WHERE } from "@/lib/visibility";

beforeEach(() => {
  Object.values(mockPrisma).forEach((model) => {
    Object.values(model).forEach((fn) => {
      if (typeof fn === "function" && "mockReset" in fn) fn.mockReset();
    });
  });
  resetInMemoryRateLimiter();
});

describe("GET /api/events (SEC-F09 / SEC-F15 / SEC-F19)", () => {
  it("applies PUBLIC_EVENT_DIRECTORY_WHERE to exclude draft, invite_only, and deleted events", async () => {
    mockPrisma.event.findMany.mockResolvedValue([]);
    mockPrisma.event.count.mockResolvedValue(0);

    const req = new Request("https://panelist.local/api/events?type=hackathon&limit=10&offset=5", {
      headers: { "x-real-ip": "203.0.113.1" },
    });
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("X-RateLimit-Limit")).toBe("60");
    expect(mockPrisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          ...PUBLIC_EVENT_DIRECTORY_WHERE,
          type: "hackathon",
        },
        take: 10,
        skip: 5,
      }),
    );
  });

  it("returns 400 VALIDATION_ERROR for draft status or invalid query params", async () => {
    const invalidUrls = [
      "https://panelist.local/api/events?status=draft",
      "https://panelist.local/api/events?limit=abc",
      "https://panelist.local/api/events?limit=0",
      "https://panelist.local/api/events?limit=101",
      "https://panelist.local/api/events?offset=-1",
      "https://panelist.local/api/events?type=unknown",
    ];

    for (const url of invalidUrls) {
      const res = await GET(
        new Request(url, { headers: { "x-real-ip": "203.0.113.2" } }),
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.code).toBe("VALIDATION_ERROR");
      expect(mockPrisma.event.findMany).not.toHaveBeenCalled();
    }
  });

  it("returns 429 with Retry-After when public_read rate limit is exceeded", async () => {
    mockPrisma.event.findMany.mockResolvedValue([]);
    mockPrisma.event.count.mockResolvedValue(0);

    for (let i = 0; i < RATE_LIMIT_TIERS.public_read.limit; i++) {
      const ok = await GET(
        new Request("https://panelist.local/api/events", {
          headers: { "x-real-ip": "203.0.113.99" },
        }),
      );
      expect(ok.status).toBe(200);
    }

    const blocked = await GET(
      new Request("https://panelist.local/api/events", {
        headers: { "x-real-ip": "203.0.113.99" },
      }),
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
    const body = await blocked.json();
    expect(body.code).toBe("RATE_LIMIT_EXCEEDED");
  });
});
