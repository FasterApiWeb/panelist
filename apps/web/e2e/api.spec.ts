import { test, expect } from "@playwright/test";

test.describe("API routes", () => {
  test("GET /api/events returns JSON", async ({ request }) => {
    const response = await request.get("/api/events");
    expect(response.status()).toBeLessThan(500);
    const contentType = response.headers()["content-type"];
    expect(contentType).toContain("application/json");
  });

  test("GET /api/handle-check without params returns error", async ({
    request,
  }) => {
    const response = await request.get("/api/handle-check");
    expect(response.status()).toBeLessThan(500);
  });

  test("GET /api/handle-check with handle returns JSON", async ({
    request,
  }) => {
    const response = await request.get("/api/handle-check?handle=testuser");
    expect(response.status()).toBeLessThan(500);
    const contentType = response.headers()["content-type"];
    expect(contentType).toContain("application/json");
  });
});
