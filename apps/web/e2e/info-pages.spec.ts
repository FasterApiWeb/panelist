import { test, expect } from "@playwright/test";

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
      page.getByRole("heading", { name: /contact/i })
    ).toBeVisible();
  });

  test("privacy page loads", async ({ page }) => {
    const response = await page.goto("/privacy");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /privacy/i })
    ).toBeVisible();
  });

  test("terms page loads", async ({ page }) => {
    const response = await page.goto("/terms");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: /terms/i })).toBeVisible();
  });
});
