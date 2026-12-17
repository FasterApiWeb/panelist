import { test, expect } from "./helpers/assertions";

test.describe("Login page", () => {
  test("renders login form with email input and social options", async ({
    page,
  }) => {
    const response = await page.goto("/login");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /panelist/i }),
    ).toBeVisible();
    await expect(
      page.getByText(/sign in to run, enter and judge events/i),
    ).toBeVisible();
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /send magic link/i }),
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
  test("renders signup form with 18+ attestation checkbox", async ({
    page,
  }) => {
    const response = await page.goto("/signup");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /panelist/i }),
    ).toBeVisible();
    await expect(page.getByText(/create your account/i)).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: /i confirm that i am at least 18 years old/i }),
    ).toBeVisible();
    const label = page.locator('label[for="attested18Plus"]');
    await expect(label).toHaveCSS("display", "block");
    await expect(page.getByRole("link", { name: /sign in/i })).toBeVisible();
  });

  test("sign in link navigates to login page", async ({ page }) => {
    await page.goto("/signup");
    await page.getByRole("link", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("OAuth errors", () => {
  test("explains account_not_linked on the login page", async ({ page }) => {
    await page.goto("/login?error=account_not_linked");
    await expect(page.getByText(/an account with this email already exists/i)).toBeVisible();
  });
});
