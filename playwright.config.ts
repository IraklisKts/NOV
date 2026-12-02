import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// Local runs read Supabase keys from .env.local (CI writes the same file).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const isCI = Boolean(process.env.CI);

/**
 * End-to-end tests against the local Supabase stack with SYNTHETIC seed data.
 * Run `npm run db:reset` first for a clean, predictable dataset.
 */
export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: isCI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    locale: "el-GR",
    timezoneId: "Europe/Athens",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: "**/attendance.spec.ts" },
  ],
  webServer: {
    command: isCI ? "npm run build && npm run start" : "npm run dev",
    url: "http://localhost:3000/login",
    reuseExistingServer: !isCI,
    timeout: 300_000,
  },
});
