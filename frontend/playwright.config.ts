import { defineConfig, devices } from "@playwright/test";

// Runs against the static export (pnpm build first) and the real API, with no LLM key.
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  webServer: [
    { command: "node e2e/serve.mjs", port: 3100, env: { PORT: "3100" }, reuseExistingServer: true },
    {
      command: "uv run --directory ../backend uvicorn app.main:app --port 8100",
      url: "http://127.0.0.1:8100/v1/health",
      reuseExistingServer: true,
      env: {
        HMAC_SECRET: "e2e-only-secret-0123456789abcdef0123456789",
        ANTHROPIC_API_KEY: "",
        LANGGENG_CORS_ORIGINS: "http://localhost:3100",
      },
    },
  ],
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
