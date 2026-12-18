import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const AUTH_DIR = path.resolve(__dirname, "e2e/.auth");
const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "chromium",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
      testMatch:
        /(api-validation|auth|auth-flow|authz-privacy|events|homepage|info-pages|navigation|profiles|responsive-a11y)\.spec\.ts/,
    },
    {
      name: "organizer",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: path.join(AUTH_DIR, "organizer.json"),
      },
      testMatch: /organizer-judge\.spec\.ts/,
    },
    {
      name: "participant",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: path.join(AUTH_DIR, "participant.json"),
      },
      testMatch: /participant\.spec\.ts/,
    },
    {
      name: "sponsor-rep",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: path.join(AUTH_DIR, "sponsor-rep.json"),
      },
      testMatch: /sponsor\.spec\.ts/,
    },
    {
      name: "mentor-speaker",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: path.join(AUTH_DIR, "mentor.json"),
      },
      testMatch: /mentor-speaker\.spec\.ts/,
    },
    {
      name: "full-lifecycle",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
      testMatch: /full-lifecycle\.spec\.ts/,
    },
    {
      name: "multi-role-flows",
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
      testMatch: /multi-role-flows\.spec\.ts/,
    },
    {
      name: "mobile-chrome",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 375, height: 812 },
        isMobile: true,
        hasTouch: true,
      },
      testMatch: /(homepage|events|navigation|responsive-a11y)\.spec\.ts/,
    },
    {
      name: "dark-mode",
      dependencies: ["setup"],
      use: {
        ...devices["Desktop Chrome"],
        colorScheme: "dark",
      },
      testMatch: /(homepage|events|auth|responsive-a11y)\.spec\.ts/,
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://localhost:3000",
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
      },
});
