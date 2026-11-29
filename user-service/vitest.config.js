import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      NODE_ENV: "test",
      DB_SCHEMA: "test_schema",
      PORT: "3099",
      JWT_ACCESS_SECRET: "test_access_secret_12345678901234567890",
      JWT_REFRESH_SECRET: "test_refresh_secret_12345678901234567890",
      JWT_ACCESS_EXPIRES_IN: "15m",
      JWT_REFRESH_EXPIRES_IN: "7d",
    },
    setupFiles: ["./test/setup.js"],
    threads: false,
    fileParallelism: false,
  },
});
