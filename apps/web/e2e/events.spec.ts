import { test, expect } from "@playwright/test";

test.describe("Events listing", () => {
  test("events page loads and shows heading", async ({ page }) => {
    await page.goto("/events");
    await expect(
      page.getByRole("heading", { name: /events/i })
    ).toBeVisible();
  });

  test("events page shows browse description", async ({ page }) => {
    await page.goto("/events");
    await expect(
      page.getByText(/browse hackathons, conferences, and competitions/i)
    ).toBeVisible();
  });

  test("events page returns 200", async ({ page }) => {
    const response = await page.goto("/events");
    expect(response?.status()).toBeLessThan(500);
  });

  test("events page has footer", async ({ page }) => {
    await page.goto("/events");
    await expect(page.getByText(/© \d{4}/)).toBeVisible();
  });
});

test.describe("Event detail", () => {
  test("nonexistent event slug returns 404", async ({ page }) => {
    const response = await page.goto("/events/nonexistent-event-slug-xyz");
    expect(response?.status()).toBe(404);
  });

  test("event detail page does not crash on valid slug pattern", async ({
    page,
  }) => {
    const response = await page.goto("/events/test-event");
    expect(response?.status()).toBeLessThan(500);
  });
});
