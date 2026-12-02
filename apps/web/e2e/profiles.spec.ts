import { test, expect } from "@playwright/test";

test.describe("Public user profiles", () => {
  test("nonexistent handle returns 404", async ({ page }) => {
    const response = await page.goto("/u/nonexistent-user-handle-xyz");
    expect(response?.status()).toBe(404);
  });

  test("profile page does not crash the server", async ({ page }) => {
    const response = await page.goto("/u/test");
    expect(response?.status()).toBeLessThan(500);
  });
});
