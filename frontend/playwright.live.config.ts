import { defineConfig, devices } from "@playwright/test";

// Smoke test of the deployed app (no local servers): pnpm test:live. LIVE_URL overrides the target.
export default defineConfig({
  testDir: "e2e",
  testMatch: ["golden-path.spec.ts", "landing.spec.ts"],
  timeout: 60_000,
  workers: 1,
  retries: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.LIVE_URL ?? "https://langgeng-lab.vercel.app", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
