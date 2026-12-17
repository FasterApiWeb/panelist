import { test, expect, gotoExpectStatus } from "./helpers/assertions";
import { SEEDED_EVENTS } from "./helpers/auth";

test.describe("Events listing", () => {
  test("events page loads, shows public seeded events, and excludes private/draft/deleted", async ({
    page,
  }) => {
    const response = await page.goto("/events");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /^events$/i }),
    ).toBeVisible();
    await expect(
      page.getByText(/browse hackathons, conferences, and competitions/i),
    ).toBeVisible();

    await expect(page.getByText("Demo Hackathon 2026")).toBeVisible();
    await expect(page.getByText("Judging Hackathon 2026")).toBeVisible();

    await expect(page.getByText("Draft Event 2026")).toHaveCount(0);
    await expect(page.getByText("Invite-Only Summit 2026")).toHaveCount(0);
    await expect(page.getByText("Deleted Event 2026")).toHaveCount(0);
    await expect(page.getByText(/© \d{4}/)).toBeVisible();
  });
});

test.describe("Event detail", () => {
  test("public seeded event detail renders tracks and status", async ({
    page,
  }) => {
    const response = await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "Demo Hackathon 2026" }),
    ).toBeVisible();
    await expect(page.getByText("General")).toBeVisible();
  });

  test("nonexistent event slug returns 404", async ({ page }) => {
    await gotoExpectStatus(page, "/events/nonexistent-event-slug-xyz", 404);
  });
});
