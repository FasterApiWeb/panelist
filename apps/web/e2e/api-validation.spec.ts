import { test, expect } from "./helpers/assertions";
import { EMPTY_AUTH_STATE, SEEDED_EVENTS, authStatePath } from "./helpers/auth";

test.describe("GET /api/events validation and filtering", () => {
  test.use({ storageState: EMPTY_AUTH_STATE });

  test("returns paginated public events with rate-limit headers", async ({
    request,
  }) => {
    const res = await request.get("/api/events?type=hackathon&limit=10&offset=0");
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/json");
    expect(res.headers()["x-ratelimit-limit"]).toBeTruthy();

    const body = (await res.json()) as {
      events: Array<{ slug: string; type: string }>;
      total: number;
      limit: number;
      offset: number;
    };
    expect(body.limit).toBe(10);
    expect(body.offset).toBe(0);
    expect(body.total).toBeGreaterThanOrEqual(2);
    expect(body.events.every((e) => e.type === "hackathon")).toBe(true);
    expect(body.events.some((e) => e.slug === SEEDED_EVENTS.demo)).toBe(true);
  });

  test("rejects malformed query params with 400 VALIDATION_ERROR", async ({
    request,
  }) => {
    const badQueries = [
      "/api/events?status=draft",
      "/api/events?limit=abc",
      "/api/events?limit=0",
      "/api/events?limit=101",
      "/api/events?offset=-1",
      "/api/events?type=invalid",
    ];
    for (const url of badQueries) {
      const res = await request.get(url);
      expect(res.status(), `Expected 400 for ${url}`).toBe(400);
      const body = (await res.json()) as { code: string };
      expect(body.code).toBe("VALIDATION_ERROR");
    }
  });
});

test.describe("GET /api/handle-check validation", () => {
  test.use({ storageState: EMPTY_AUTH_STATE });

  test("validates handle length, characters, and availability", async ({
    request,
  }) => {
    const missing = await request.get("/api/handle-check");
    expect(missing.status()).toBe(200);
    expect(await missing.json()).toEqual({
      available: false,
      reason: "too_short",
    });

    const invalid = await request.get("/api/handle-check?handle=bad!handle");
    expect(invalid.status()).toBe(200);
    expect(await invalid.json()).toEqual({
      available: false,
      reason: "invalid_chars",
    });

    const taken = await request.get("/api/handle-check?handle=participant");
    expect(taken.status()).toBe(200);
    expect(await taken.json()).toEqual({ available: false });

    const free = await request.get(
      "/api/handle-check?handle=available_e2e_handle",
    );
    expect(free.status()).toBe(200);
    expect(await free.json()).toEqual({ available: true });
  });
});

test.describe("GET /api/events/[eventId]/export UUID validation", () => {
  test.use({ storageState: authStatePath("organizer") });

  test("rejects non-UUID eventId with 400 VALIDATION_ERROR", async ({
    request,
  }) => {
    const res = await request.get("/api/events/not-a-uuid/export");
    expect(res.status()).toBe(400);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe("VALIDATION_ERROR");
  });
});
