import { defineConfig, devices } from "@playwright/test";

/**
 * VECTORA — configuration Playwright
 * Lancement : npx playwright install --with-deps && npx playwright test
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],

  use: {
    baseURL: "http://127.0.0.1:8787",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },

  projects: [
    {
      name: "desktop-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "android-pixel5",
      use: { ...devices["Pixel 5"] },
    },
    {
      name: "tablette-ipad",
      // Le descripteur « iPad » de Playwright vise WebKit par défaut.
      // On force Chromium : c'est le seul navigateur installé en CI.
      use: { ...devices["iPad (gen 7)"], browserName: "chromium" },
    },
  ],

  webServer: {
    command: "npm run dev -- --port 8787",
    url: "http://127.0.0.1:8787",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
