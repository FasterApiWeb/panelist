import { test, expect } from "./helpers/assertions";
import { SEEDED_EVENTS } from "./helpers/auth";

test.describe("Participant role flows", () => {
  test("dashboard shows participant identity and seeded events", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
    await expect(page.getByText(/welcome back, demo participant/i)).toBeVisible();
    await expect(page.getByText("Demo Hackathon 2026")).toBeVisible();
  });

  test("participant sees team, submission, and mentor request form on demo event", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    await expect(page.getByText("Your Team: Demo Builders")).toBeVisible();
    await expect(page.getByText("Your Submission", { exact: true })).toBeVisible();
    await expect(page.getByText("Panelist Demo Project")).toBeVisible();
    await expect(page.getByText("Mentor Help")).toBeVisible();
  });

  test("participant sees QR ticket on /tickets", async ({ page }) => {
    await page.goto("/tickets");
    await expect(
      page.getByRole("heading", { name: "My Tickets" }),
    ).toBeVisible();
    await expect(page.getByText("Demo Hackathon 2026")).toBeVisible();
    await expect(
      page.getByLabel("Ticket QR code for Demo Hackathon 2026"),
    ).toBeVisible();
    await expect(page.locator("code", { hasText: /^PNL-[0-9A-F]{32}$/ })).toBeVisible();
  });

  test("invited participant can view invite-only summit and invitation actions", async ({
    page,
  }) => {
    const response = await page.goto(`/events/${SEEDED_EVENTS.inviteOnly}`);
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "Invite-Only Summit 2026" }),
    ).toBeVisible();
    await expect(page.getByText(/you've been invited as/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Decline" })).toBeVisible();
  });
});
