import { test, expect } from "./helpers/assertions";

test.describe("Homepage", () => {
  test("renders hero section with title and CTAs", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /hackathons & conferences/i }),
    ).toBeVisible();
    await expect(page.getByText(/get started free/i)).toBeVisible();
    await expect(page.getByText(/browse events/i).first()).toBeVisible();
  });

  test("displays three value proposition cards", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "For Organizers" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "For Judges" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "For Participants" })).toBeVisible();
  });

  test("Get started link navigates to signup", async ({ page }) => {
    await page.goto("/");
    await page.getByText(/get started free/i).click();
    await expect(page).toHaveURL(/\/signup/);
  });

  test("Browse events link navigates to events page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: /browse events/i }).first().click();
    await expect(page).toHaveURL(/\/events/);
  });
});
