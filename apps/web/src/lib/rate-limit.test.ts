import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  InMemoryRateLimiter,
  RATE_LIMIT_TIERS,
  UpstashRateLimiter,
  buildRateLimitErrorBody,
  buildRateLimitHeaders,
  checkRateLimit,
  extractClientIp,
  hashRateLimitKey,
  rateLimitResponse,
  resetInMemoryRateLimiter,
} from "./rate-limit";

beforeEach(() => {
  resetInMemoryRateLimiter();
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("InMemoryRateLimiter", () => {
  const tier = {
    id: "auth_magic_link" as const,
    limit: 3,
    windowSeconds: 60,
    keyBy: "ip" as const,
    appliesTo: ["test"],
  };

  it("enforces burst limit within window and resets after window expires", async () => {
    const limiter = new InMemoryRateLimiter();
    const t0 = 1_000_000;

    const r1 = await limiter.check("k1", tier, t0);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(2);

    const r2 = await limiter.check("k1", tier, t0 + 1_000);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(1);

    const r3 = await limiter.check("k1", tier, t0 + 2_000);
    expect(r3.allowed).toBe(true);
    expect(r3.remaining).toBe(0);

    const blocked = await limiter.check("k1", tier, t0 + 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(57);

    // Slide past the oldest request timestamp (t0 + 60_001)
    const afterExpiry = await limiter.check("k1", tier, t0 + 60_001);
    expect(afterExpiry.allowed).toBe(true);
    expect(afterExpiry.remaining).toBe(0);
  });

  it("isolates keys independently", async () => {
    const limiter = new InMemoryRateLimiter();
    const t0 = 2_000_000;

    for (let i = 0; i < 3; i++) {
      expect((await limiter.check("user-a", tier, t0)).allowed).toBe(true);
    }
    expect((await limiter.check("user-a", tier, t0)).allowed).toBe(false);
    expect((await limiter.check("user-b", tier, t0)).allowed).toBe(true);
  });

  it("evicts oldest entries when maxEntries is reached", async () => {
    const limiter = new InMemoryRateLimiter(2);
    await limiter.check("k1", tier, 1_000);
    await limiter.check("k2", tier, 1_000);
    await limiter.check("k3", tier, 1_000);
    expect(limiter.size).toBe(2);
  });
});

describe("checkRateLimit & tier isolation", () => {
  it("isolates identical scope keys across different tiers", async () => {
    for (let i = 0; i < RATE_LIMIT_TIERS.auth_magic_link.limit; i++) {
      const res = await checkRateLimit("auth_magic_link", "1.2.3.4", 5_000_000);
      expect(res.allowed).toBe(true);
    }
    const blocked = await checkRateLimit("auth_magic_link", "1.2.3.4", 5_000_000);
    expect(blocked.allowed).toBe(false);

    const otherTier = await checkRateLimit("public_read", "1.2.3.4", 5_000_000);
    expect(otherTier.allowed).toBe(true);
  });
});

describe("429 headers and body formatting", () => {
  it("includes Retry-After and X-RateLimit-* headers on 429 response", async () => {
    const decision = {
      allowed: false,
      tier: "export_csv" as const,
      limit: 10,
      remaining: 0,
      resetEpochSeconds: 1_700_000_060,
      retryAfterSeconds: 42,
    };

    const headers = buildRateLimitHeaders(decision);
    expect(headers).toEqual({
      "X-RateLimit-Limit": "10",
      "X-RateLimit-Remaining": "0",
      "X-RateLimit-Reset": "1700000060",
      "Retry-After": "42",
    });

    const resp = rateLimitResponse(decision);
    expect(resp.status).toBe(429);
    expect(resp.headers.get("Content-Type")).toBe("application/json");
    expect(resp.headers.get("Retry-After")).toBe("42");
    expect(resp.headers.get("X-RateLimit-Limit")).toBe("10");
    expect(resp.headers.get("X-RateLimit-Remaining")).toBe("0");
    expect(resp.headers.get("X-RateLimit-Reset")).toBe("1700000060");

    const body = await resp.json();
    expect(body).toEqual(buildRateLimitErrorBody(decision));
    expect(body).toEqual({
      error: "Too many requests. Please try again later.",
      code: "RATE_LIMIT_EXCEEDED",
      tier: "export_csv",
      retryAfterSeconds: 42,
    });
  });

  it("omits Retry-After when request is allowed", () => {
    const headers = buildRateLimitHeaders({
      allowed: true,
      tier: "public_read",
      limit: 60,
      remaining: 59,
      resetEpochSeconds: 1_700_000_060,
      retryAfterSeconds: 0,
    });
    expect(headers["Retry-After"]).toBeUndefined();
    expect(headers["X-RateLimit-Remaining"]).toBe("59");
  });
});

describe("extractClientIp & hashRateLimitKey", () => {
  it("extracts x-real-ip, then first x-forwarded-for hop, then unknown", () => {
    expect(
      extractClientIp(
        new Headers({ "x-real-ip": "203.0.113.5", "x-forwarded-for": "10.0.0.1" }),
      ),
    ).toBe("203.0.113.5");
    expect(
      extractClientIp(new Headers({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" })),
    ).toBe("198.51.100.2");
    expect(extractClientIp(new Headers())).toBe("unknown");
  });

  it("hashes keys deterministically to 32 hex chars without exposing raw input", () => {
    const h1 = hashRateLimitKey("secret@example.com");
    const h2 = hashRateLimitKey("secret@example.com");
    const h3 = hashRateLimitKey("other@example.com");

    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toMatch(/^[0-9a-f]{32}$/);
    expect(h1).not.toContain("secret");
  });
});

describe("UpstashRateLimiter", () => {
  it("parses Upstash REST pipeline allow and block results", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: [1, 4, 1_700_060_000] }]), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: [0, 0, 1_700_060_000] }]), { status: 200 }),
      );

    const limiter = new UpstashRateLimiter({
      url: "https://redis.example.com",
      token: "test-token",
    });

    const allow = await limiter.check(
      "rl:auth_magic_link:abc",
      RATE_LIMIT_TIERS.auth_magic_link,
      1_700_000_000,
    );
    expect(allow.allowed).toBe(true);
    expect(allow.remaining).toBe(4);

    const block = await limiter.check(
      "rl:auth_magic_link:abc",
      RATE_LIMIT_TIERS.auth_magic_link,
      1_700_000_000,
    );
    expect(block.allowed).toBe(false);
    expect(block.retryAfterSeconds).toBe(60);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("supports failOpen=true and failOpen=false on backend outage", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network down"));

    const openLimiter = new UpstashRateLimiter({
      url: "https://redis.example.com",
      token: "test-token",
      failOpen: true,
    });
    const closedLimiter = new UpstashRateLimiter({
      url: "https://redis.example.com",
      token: "test-token",
      failOpen: false,
    });

    const openRes = await openLimiter.check("k", RATE_LIMIT_TIERS.public_read, 1_000);
    expect(openRes.allowed).toBe(true);

    const closedRes = await closedLimiter.check("k", RATE_LIMIT_TIERS.public_read, 1_000);
    expect(closedRes.allowed).toBe(false);
    expect(closedRes.retryAfterSeconds).toBe(60);
  });
});
