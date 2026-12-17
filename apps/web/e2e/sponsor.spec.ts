import { test, expect } from "./helpers/assertions";
import { SEEDED_EVENTS } from "./helpers/auth";

test.describe("Sponsor representative flows (#42)", () => {
  test("sponsor rep sees Demo Corp organization on /organizations", async ({
    page,
  }) => {
    await page.goto("/organizations");
    await expect(
      page.getByRole("heading", { name: "Organizations" }),
    ).toBeVisible();
    await expect(page.getByText("Demo Corp").first()).toBeVisible();
    await expect(page.getByText("Verified").first()).toBeVisible();
  });

  test("sponsor rep sees sponsor_rep registration on demo hackathon", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    await expect(page.getByText(/registered as/i)).toBeVisible();
    await expect(page.getByText(/sponsor rep/i)).toBeVisible();
  });

  test("sponsor_rep+judge is scoped strictly to their confirmed sponsor track", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.judging}`);
    await expect(
      page.getByRole("heading", { name: "Your Assignments" }),
    ).toBeVisible();
    await expect(page.getByText("Cross-Event Isolated App").first()).toBeVisible();
    await expect(
      page.getByText(/Team: Judging Finalists · Track: Demo Corp Track/i),
    ).toBeVisible();
    await expect(page.getByText(/Track: Main Track/i)).toHaveCount(0);
  });
});
