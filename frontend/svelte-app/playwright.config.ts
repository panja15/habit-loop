import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: process.env.BASE_URL || "http://127.0.0.1:4173",
    channel: "msedge",
    trace: "on-first-retry",
  },
});
