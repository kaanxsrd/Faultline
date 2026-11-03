import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a running instance with the demo data:
 *
 *   bun run db:seed && bun run build && bun run --cwd apps/web start   # or `bun run dev`
 *   bun run test:e2e
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile/ },
    {
      name: "phone",
      use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" },
      testMatch: /mobile/,
    },
  ],
});
