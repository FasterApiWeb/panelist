import { test, expect } from "./helpers/assertions";

test.describe("Info pages", () => {
  test("about page loads", async ({ page }) => {
    const response = await page.goto("/about");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: /about/i })).toBeVisible();
  });

  test("contact page loads", async ({ page }) => {
    const response = await page.goto("/contact");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /contact/i }),
    ).toBeVisible();
  });

  test("privacy page loads", async ({ page }) => {
    const response = await page.goto("/privacy");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: /privacy/i }),
    ).toBeVisible();
  });

  test("terms page loads and enforces 18+ age requirement", async ({
    page,
  }) => {
    const response = await page.goto("/terms");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: /terms/i })).toBeVisible();
    await expect(page.getByText(/at least 18 years old/i)).toBeVisible();
  });

  test("contact pages show no unowned @panelist.app addresses", async ({ page }) => {
    for (const path of ["/contact", "/privacy", "/terms"]) {
      await page.goto(path);
      await expect(page.locator("body")).not.toContainText("@panelist.app");
    }
  });
});

test.describe("Crawler files", () => {
  test("robots.txt and sitemap.xml are served without a login redirect", async ({ request }) => {
    const robots = await request.get("/robots.txt", { maxRedirects: 0 });
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toMatch(/User-Agent: \*/i);

    const sitemap = await request.get("/sitemap.xml", { maxRedirects: 0 });
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain("<urlset");
    expect(xml).toContain("/events</loc>");
  });
});
