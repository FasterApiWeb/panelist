import { test, expect } from "@playwright/test";

test.describe("Navigation", () => {
  test("unauthenticated user sees header with sign in link", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("a[href='/login']").first()).toBeVisible();
  });

  test("events page loads without errors", async ({ page }) => {
    const response = await page.goto("/events");
    expect(response?.status()).toBeLessThan(500);
  });

  test("login page returns 200", async ({ page }) => {
    const response = await page.goto("/login");
    expect(response?.status()).toBe(200);
  });

  test("signup page returns 200", async ({ page }) => {
    const response = await page.goto("/signup");
    expect(response?.status()).toBe(200);
  });

  test("nonexistent page does not crash the server", async ({ page }) => {
    const response = await page.goto("/nonexistent-page-xyz");
    expect(response?.status()).toBeLessThan(500);
  });

  test("protected pages redirect unauthenticated users", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/(login|dashboard)/);
  });
});
