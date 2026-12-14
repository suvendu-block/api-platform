import { defineConfig, devices } from "@playwright/test";


export default defineConfig({
  testDir: "./test",
  // Test files share state created in earlier tests (created ids, tokens,
  // revocation order), so tests within a file must run sequentially in
  // one worker. Different files still run in parallel across workers.
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
