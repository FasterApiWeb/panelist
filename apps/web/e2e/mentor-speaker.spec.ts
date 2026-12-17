import { test, expect } from "./helpers/assertions";
import { SEEDED_EVENTS, authStatePath } from "./helpers/auth";

test.describe("Mentor flows", () => {
  test("mentor sees Mentor Queue on demo hackathon", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page.getByText("Demo Hackathon 2026")).toBeVisible();

    await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    await expect(page.getByText(/registered as/i)).toBeVisible();
    await expect(page.getByText(/mentor/i).first()).toBeVisible();
    await expect(page.getByText("Mentor Queue")).toBeVisible();
  });
});

test.describe("Speaker flows", () => {
  test.use({ storageState: authStatePath("speaker") });

  test("speaker sees accepted speaker status on demo hackathon", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page.getByText("Demo Hackathon 2026")).toBeVisible();

    await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    await expect(page.getByText(/registered as/i)).toBeVisible();
    await expect(page.getByText(/speaker/i).first()).toBeVisible();
  });
});
