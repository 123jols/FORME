import { defineConfig } from "@playwright/test";

/** Uses the dev server that is already running on port 3000. It never starts one. */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: process.env.FORME_URL ?? "http://localhost:3000",
    // The full browser in new headless mode. The headless shell has no hardware GL.
    channel: "chromium",
    viewport: { width: 1440, height: 900 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: { args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] },
  },
  projects: [
    { name: "desktop", testIgnore: /mobile/ },
    {
      name: "mobile", testMatch: /mobile/,
      use: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    },
  ],
});
