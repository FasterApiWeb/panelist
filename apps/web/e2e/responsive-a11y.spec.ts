import {
  test,
  expect,
  expectBasicA11y,
  expectNoHorizontalOverflow,
} from "./helpers/assertions";
import { SEEDED_EVENTS, authStatePath } from "./helpers/auth";

test.describe("Responsive layout, dark mode & accessibility basics", () => {
  test("public pages render without overflow, console errors, or CSP violations", async ({
    page,
  }) => {
    for (const route of ["/", "/events", "/login"]) {
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await expectBasicA11y(page);
      await expectNoHorizontalOverflow(page);
    }

    await page.goto("/");
    await page.keyboard.press("Tab");
    const focusedTag = await page.evaluate(
      () => document.activeElement?.tagName ?? "BODY",
    );
    expect(focusedTag).not.toBe("BODY");
  });

  test("mobile viewport renders navigation drawer trigger when narrow", async ({
    page,
    viewport,
  }) => {
    await page.goto("/");
    if (viewport && viewport.width < 768) {
      const menuBtn = page.getByRole("button", {
        name: /open navigation menu/i,
      });
      await expect(menuBtn).toBeVisible();
      await menuBtn.click();
      await expect(page.locator("#mobile-nav-drawer")).toBeVisible();
    }
  });
});

test.describe("Authenticated shell layout & a11y", () => {
  test.use({ storageState: authStatePath("participant") });

  test("dashboard, tickets, and event page render without overflow or CSP errors", async ({
    page,
  }) => {
    for (const route of [
      "/dashboard",
      "/tickets",
      `/events/${SEEDED_EVENTS.demo}`,
    ]) {
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await expectBasicA11y(page);
      await expectNoHorizontalOverflow(page);
    }
  });
});
