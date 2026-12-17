import { test, expect, gotoExpectStatus } from "./helpers/assertions";

test.describe("Navigation", () => {
  test("unauthenticated user sees header with sign in link", async ({
    page,
  }) => {
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.locator("a[href='/login']").first()).toBeVisible();
  });

  test("events page loads with 200", async ({ page }) => {
    const response = await page.goto("/events");
    expect(response?.status()).toBe(200);
  });

  test("login and signup pages return 200", async ({ page }) => {
    const loginRes = await page.goto("/login");
    expect(loginRes?.status()).toBe(200);
    const signupRes = await page.goto("/signup");
    expect(signupRes?.status()).toBe(200);
  });

  test("nonexistent page returns 404", async ({ page }) => {
    // Under a public prefix: elsewhere the cookie gate sends signed-out users to /login first.
    await gotoExpectStatus(page, "/about/nonexistent-page-xyz", 404);
  });

  test("protected pages redirect unauthenticated users to login with next param", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
  });
});
