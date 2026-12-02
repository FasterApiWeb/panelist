import { test, expect } from "@playwright/test";

test.describe("Login page", () => {
  test("renders login form with email input", async ({ page }) => {
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: /panelist/i })
    ).toBeVisible();
    await expect(
      page.getByText(/sign in to run, enter and judge events/i)
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /sign up/i })).toBeVisible();
  });

  test("sign up link navigates to signup page", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("link", { name: /sign up/i }).click();
    await expect(page).toHaveURL(/\/signup/);
  });
});

test.describe("Signup page", () => {
  test("renders signup form", async ({ page }) => {
    await page.goto("/signup");
    await expect(
      page.getByRole("heading", { name: /panelist/i })
    ).toBeVisible();
    await expect(page.getByText(/create your account/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /sign in/i })).toBeVisible();
  });

  test("sign in link navigates to login page", async ({ page }) => {
    await page.goto("/signup");
    await page.getByRole("link", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});
