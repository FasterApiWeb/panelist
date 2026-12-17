import { test, expect } from "./helpers/assertions";
import { SEEDED_EVENTS, authStatePath } from "./helpers/auth";

test.describe("Organizer management flows", () => {
  test("organizer views draft and invite-only events and manages demo hackathon", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.draft}`);
    await expect(
      page.getByRole("heading", { name: "Draft Event 2026" }),
    ).toBeVisible();

    await page.goto(`/events/${SEEDED_EVENTS.inviteOnly}`);
    await expect(
      page.getByRole("heading", { name: "Invite-Only Summit 2026" }),
    ).toBeVisible();

    await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    await page.getByRole("link", { name: "Manage" }).click();
    await expect(page).toHaveURL(
      new RegExp(`/events/${SEEDED_EVENTS.demo}/manage$`),
    );

    await expect(page.getByText("Manage your event")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /start event/i }),
    ).toBeVisible();

    await page.getByRole("tab", { name: "Sponsors" }).click();
    await expect(page.getByText("Demo Corp").first()).toBeVisible();

    await page.getByRole("tab", { name: "Judging" }).click();
    await expect(page.getByText("Judging Progress")).toBeVisible();
  });

  test("organizer can export participants CSV", async ({ request }) => {
    const listRes = await request.get("/api/events");
    expect(listRes.status()).toBe(200);
    const { events } = (await listRes.json()) as {
      events: Array<{ id: string; slug: string }>;
    };
    const demo = events.find((e) => e.slug === SEEDED_EVENTS.demo);
    expect(demo).toBeDefined();

    const csvRes = await request.get(
      `/api/events/${demo!.id}/export?type=participants`,
    );
    expect(csvRes.status()).toBe(200);
    expect(csvRes.headers()["content-type"]).toContain("text/csv");
    const csv = await csvRes.text();
    expect(csv).toContain("Name,Email,Handle,Role,Status,Applied At");
    expect(csv).toContain("participant@panelist.dev");
  });
});

test.describe("Co-organizer management access", () => {
  test.use({ storageState: authStatePath("co-organizer") });

  test("co-organizer can open manage page for demo hackathon", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.demo}/manage`);
    await expect(page).toHaveURL(
      new RegExp(`/events/${SEEDED_EVENTS.demo}/manage$`),
    );
    await expect(page.getByText("Manage your event")).toBeVisible();
  });
});

test.describe("Judge scoring workflow", () => {
  test.use({ storageState: authStatePath("judge") });

  test("judge sees assigned submission and rubric criteria on judging event", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.judging}`);
    await expect(
      page.getByRole("heading", { name: "Your Assignments" }),
    ).toBeVisible();
    await expect(page.getByText("Cross-Event Isolated App").first()).toBeVisible();
    await expect(
      page.getByText(/Team: Judging Finalists · Track: Main Track/i),
    ).toBeVisible();
    await expect(page.getByText(/^Innovation/)).toBeVisible();
    await expect(page.getByText(/^Execution/)).toBeVisible();
    await expect(page.getByText(/^Impact/)).toBeVisible();
  });
});
