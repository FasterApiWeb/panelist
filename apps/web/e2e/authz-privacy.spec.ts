import { test, expect, gotoExpectStatus } from "./helpers/assertions";
import {
  EMPTY_AUTH_STATE,
  SEEDED_EVENTS,
  authStatePath,
} from "./helpers/auth";

async function fetchDemoEventId(
  request: Parameters<Parameters<typeof test>[2]>[0]["request"],
): Promise<string> {
  const res = await request.get("/api/events");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as {
    events: Array<{ id: string; slug: string }>;
  };
  const demo = body.events.find((e) => e.slug === SEEDED_EVENTS.demo);
  expect(demo, "Seeded demo-hackathon-2026 must be in GET /api/events").toBeDefined();
  return demo!.id;
}

test.describe("Unauthenticated privacy & API isolation (#40)", () => {
  test.use({ storageState: EMPTY_AUTH_STATE });

  test("cannot view draft, invite-only, or soft-deleted events (404)", async ({
    page,
  }) => {
    await gotoExpectStatus(page, `/events/${SEEDED_EVENTS.draft}`, 404);
    await gotoExpectStatus(page, `/events/${SEEDED_EVENTS.inviteOnly}`, 404);
    await gotoExpectStatus(page, `/events/${SEEDED_EVENTS.deleted}`, 404);
  });

  test("GET /api/events excludes draft, invite-only, and deleted events", async ({
    request,
  }) => {
    const res = await request.get("/api/events");
    expect(res.status()).toBe(200);
    const body = (await res.json()) as {
      events: Array<{ slug: string }>;
    };
    const slugs = body.events.map((e) => e.slug);
    expect(slugs).toContain(SEEDED_EVENTS.demo);
    expect(slugs).toContain(SEEDED_EVENTS.judging);
    expect(slugs).not.toContain(SEEDED_EVENTS.draft);
    expect(slugs).not.toContain(SEEDED_EVENTS.inviteOnly);
    expect(slugs).not.toContain(SEEDED_EVENTS.deleted);

    const badRes = await request.get("/api/events?status=draft");
    expect(badRes.status()).toBe(400);
    const badBody = (await badRes.json()) as { code: string };
    expect(badBody.code).toBe("VALIDATION_ERROR");
  });

  test("GET /api/events/[id]/export returns 401 JSON when unauthenticated", async ({
    request,
  }) => {
    const eventId = await fetchDemoEventId(request);
    const exportRes = await request.get(`/api/events/${eventId}/export`);
    expect(exportRes.status()).toBe(401);
    expect(exportRes.headers()["content-type"]).toContain("application/json");
    const body = (await exportRes.json()) as { code: string };
    expect(body.code).toBe("UNAUTHORIZED");
  });
});

test.describe("Participant authorization & PII boundaries (#40)", () => {
  test.use({ storageState: authStatePath("participant") });

  test("participant cannot view draft or deleted events (404)", async ({
    page,
  }) => {
    await gotoExpectStatus(page, `/events/${SEEDED_EVENTS.draft}`, 404);
    await gotoExpectStatus(page, `/events/${SEEDED_EVENTS.deleted}`, 404);
  });

  test("participant is blocked from manage, admin, and organizer CSV export (403)", async ({
    page,
    request,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.demo}/manage`);
    await expect(page).toHaveURL(new RegExp(`/events/${SEEDED_EVENTS.demo}$`));

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dashboard$/);

    const eventId = await fetchDemoEventId(request);
    const exportRes = await request.get(`/api/events/${eventId}/export`);
    expect(exportRes.status()).toBe(403);
    const body = (await exportRes.json()) as { code: string };
    expect(body.code).toBe("FORBIDDEN");
  });

  test("team section does not expose team member email addresses", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    const teamCard = page.locator('[data-slot="card"]', {
      has: page.getByText("Your Team: Demo Builders"),
    });
    await expect(teamCard).toBeVisible();
    // The header's account menu shows the viewer's own email, so scope to the team card.
    await expect(teamCard).not.toContainText("@");
  });
});

test.describe("Cross-event judge assignment isolation (#40)", () => {
  test.use({ storageState: authStatePath("judge") });

  test("judge on two events sees only current event assignments", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.judging}`);
    await expect(
      page.getByRole("heading", { name: "Your Assignments" }),
    ).toBeVisible();
    await expect(page.getByText("Cross-Event Isolated App").first()).toBeVisible();
    await expect(page.getByText("Panelist Demo Project")).toHaveCount(0);
  });
});

test.describe("Multi-role resolution (#40)", () => {
  test.use({ storageState: authStatePath("multi-role") });

  test("organizer+judge sees both Manage button and judge registration status", async ({
    page,
  }) => {
    await page.goto(`/events/${SEEDED_EVENTS.demo}`);
    await expect(page.getByRole("link", { name: "Manage" })).toBeVisible();
    await expect(page.getByText(/registered as/i)).toBeVisible();
    await expect(page.getByText(/judge/i).first()).toBeVisible();
  });
});

test.describe("Admin event restoration visibility (#40)", () => {
  test.use({ storageState: authStatePath("admin") });

  test("admin can view soft-deleted events and restore control on /admin", async ({
    page,
  }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admin" })).toBeVisible();
    await expect(page.getByText("Deleted Event 2026")).toBeVisible();
    await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
  });
});
