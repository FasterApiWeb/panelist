import { test, expect, gotoExpectStatus } from "./helpers/assertions";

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
