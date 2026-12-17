import { test, expect, gotoExpectStatus } from "./helpers/assertions";
import { authStatePath } from "./helpers/auth";

test.describe("Settings connected accounts", () => {
  test.use({ storageState: authStatePath("participant") });

  test("lists magic link and offers to connect Google and GitHub", async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("tab", { name: "Connected Accounts" }).click();
    await expect(page.getByText("Email (Magic Link)")).toBeVisible();
    for (const provider of ["Google", "GitHub"]) {
      const row = page.locator("div.rounded-md.border", { has: page.getByText(provider, { exact: true }) });
      await expect(row.getByRole("button", { name: "Connect" })).toBeVisible();
    }
  });
});

test.describe("Public user profiles", () => {
  test("nonexistent handle returns 404", async ({ page }) => {
    await gotoExpectStatus(page, "/u/nonexistent-user-handle-xyz", 404);
  });

  test("seeded public profile renders user details without leaking draft/invite events", async ({
    page,
  }) => {
    const response = await page.goto("/u/participant");
    expect(response?.status()).toBe(200);
    await expect(page.getByText("Demo Participant")).toBeVisible();
    await expect(page.getByText("Invite-Only Summit 2026")).toHaveCount(0);
    await expect(page.getByText("Draft Event 2026")).toHaveCount(0);
    await expect(page.getByText("Deleted Event 2026")).toHaveCount(0);
  });
});
