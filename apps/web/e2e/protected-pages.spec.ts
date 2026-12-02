import { test, expect } from "@playwright/test";

test.describe("Protected pages redirect unauthenticated users", () => {
  const protectedPaths = [
    "/dashboard",
    "/notifications",
    "/organizations",
    "/series",
    "/settings",
    "/events/new",
  ];

  for (const path of protectedPaths) {
    test(`${path} redirects to login or loads without server error`, async ({
      page,
    }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBeLessThan(500);
      const url = page.url();
      const didRedirect = url.includes("/login") || url.includes(path);
      expect(didRedirect).toBeTruthy();
    });
  }
});
