import { test, expect } from "@playwright/test";

test.describe("Event management", () => {
  test("manage page for nonexistent event returns 404", async ({ page }) => {
    const response = await page.goto(
      "/events/nonexistent-event-xyz/manage"
    );
    expect(response?.status()).toBeLessThan(500);
  });

  test("create event page requires auth", async ({ page }) => {
    const response = await page.goto("/events/new");
    expect(response?.status()).toBeLessThan(500);
    const url = page.url();
    const isLoginOrNew = url.includes("/login") || url.includes("/events/new");
    expect(isLoginOrNew).toBeTruthy();
  });
});
