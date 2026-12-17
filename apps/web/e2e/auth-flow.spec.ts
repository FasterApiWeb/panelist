import { test, expect } from "./helpers/assertions";
import {
  EMPTY_AUTH_STATE,
  SEEDED_EVENTS,
  authStatePath,
} from "./helpers/auth";

// Next.js renders an empty role="alert" route announcer on every page.
const APP_ALERT = '[role="alert"]:not(#__next-route-announcer__)';

test.describe("Auth redirects, error alerts & signup 18+ gate (#39 / #41)", () => {
  test.use({ storageState: EMPTY_AUTH_STATE });

  test("preserves safe ?next= across protected-route redirect", async ({
    page,
  }) => {
    await page.goto("/events/new");
    await expect(page).toHaveURL(/\/login\?next=%2Fevents%2Fnew/);
    await expect(
      page.getByRole("heading", { name: /panelist/i }),
    ).toBeVisible();
  });

  test("displays visible alert for ?error=auth", async ({ page }) => {
    await page.goto("/login?error=auth");
    const alert = page.locator(APP_ALERT).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/sign-in failed\. please try again\./i);
  });

  test("blocks signup without 18+ attestation checkbox", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel(/^name$/i).fill("Underage Test");
    await page.getByLabel(/^email$/i).fill("newuser@panelist.dev");
    await page.getByRole("button", { name: /sign up with email/i }).click();

    const alert = page.locator(APP_ALERT).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/at least 18 years old/i);
  });
});

test.describe("Signed-in ?next= preservation & open-redirect protection (#41)", () => {
  test.use({ storageState: authStatePath("participant") });

  test("preserves safe ?next=/events/demo-hackathon-2026 for authenticated redirect", async ({
    page,
  }) => {
    await page.goto(`/login?next=/events/${SEEDED_EVENTS.demo}`);
    await expect(page).toHaveURL(new RegExp(`/events/${SEEDED_EVENTS.demo}$`));
  });

  test("neutralizes open-redirect ?next=//evil.com to /dashboard", async ({
    page,
  }) => {
    await page.goto("/login?next=//evil.com");
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});

test.describe("Unattested user event registration guard (#39)", () => {
  test.use({ storageState: authStatePath("unattested") });

  test("blocks event registration without checking 18+ attestation", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    const registerBtn = page.getByRole("button", {
      name: /register as participant/i,
    });
    await expect(registerBtn).toBeVisible();
    await registerBtn.click();

    const alert = page.locator(APP_ALERT).first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/at least 18 years old/i);
  });
});
