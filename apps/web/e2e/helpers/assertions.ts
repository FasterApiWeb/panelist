import { test as base, expect, type Page, type Response } from "@playwright/test";

type ErrorTracker = {
  allowedHttpStatuses: Set<number>;
};

const trackers = new WeakMap<Page, ErrorTracker>();

export const test = base.extend<{ page: Page }>({
  page: async ({ page }, provide, testInfo) => {
    const tracker: ErrorTracker = { allowedHttpStatuses: new Set() };
    trackers.set(page, tracker);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const cspViolations: string[] = [];

    await page.addInitScript(() => {
      const w = window as unknown as { __e2eCspViolations?: string[] };
      w.__e2eCspViolations = [];
      window.addEventListener("securitypolicyviolation", (event) => {
        w.__e2eCspViolations?.push(
          `${event.violatedDirective}: ${event.blockedURI || "inline"}`,
        );
      });
    });

    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const text = msg.text();
      if (
        tracker.allowedHttpStatuses.has(404) &&
        /Failed to load resource: the server responded with a status of 404/i.test(
          text,
        )
      ) {
        return;
      }
      if (/Content Security Policy|Refused to/i.test(text)) {
        cspViolations.push(text);
        return;
      }
      consoleErrors.push(text);
    });

    page.on("pageerror", (error) => {
      pageErrors.push(error.message || String(error));
    });

    await provide(page);

    try {
      const domViolations = await page.evaluate(() => {
        const w = window as unknown as { __e2eCspViolations?: string[] };
        return w.__e2eCspViolations ?? [];
      });
      cspViolations.push(...domViolations);
    } catch {
      // Page may have closed or navigated to non-DOM content.
    }

    if (testInfo.status !== "timedOut") {
      expect(
        pageErrors,
        `Uncaught pageerror(s) on ${testInfo.title}`,
      ).toEqual([]);
      expect(
        cspViolations,
        `CSP violation(s) on ${testInfo.title}`,
      ).toEqual([]);
      expect(
        consoleErrors,
        `Console error(s) on ${testInfo.title}`,
      ).toEqual([]);
    }
  },
});

export { expect };

export async function gotoExpectStatus(
  page: Page,
  url: string,
  expectedStatus: number,
): Promise<Response | null> {
  const tracker = trackers.get(page);
  if (tracker) {
    tracker.allowedHttpStatuses.add(expectedStatus);
  }
  const response = await page.goto(url);
  expect(response?.status(), `Expected HTTP ${expectedStatus} for ${url}`).toBe(
    expectedStatus,
  );
  return response;
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

export async function expectBasicA11y(page: Page): Promise<void> {
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page.locator("header").first()).toBeVisible();
}
