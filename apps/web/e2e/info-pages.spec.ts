import { test, expect } from "./helpers/assertions";

test.describe("Info pages", () => {
  test("about page loads", async ({ page }) => {
    const response = await page.goto("/about");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: /about/i })).toBeVisible();
  });

  test("contact page loads", async ({ page }) => {
    const response = await page.goto("/contact");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /contact/i }),
    ).toBeVisible();
  });

  test("privacy page loads", async ({ page }) => {
    const response = await page.goto("/privacy");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /privacy/i }),
    ).toBeVisible();
  });

  test("terms page loads and enforces 18+ age requirement", async ({
    page,
  }) => {
    const response = await page.goto("/terms");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: /terms/i })).toBeVisible();
    await expect(page.getByText(/at least 18 years old/i)).toBeVisible();
  });
});
