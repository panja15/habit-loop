import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      NODE_ENV: "test",
      DB_SCHEMA: "activity_test_schema",
      PORT: "3092",
      JWT_ACCESS_SECRET: "test_access_secret_12345678901234567890",
      JWT_INTERNAL_SECRET: "test_internal_secret_12345678901234567890",
      INTERNAL_SERVICE_TOKEN: "test_internal_service_token_secret",
    },
    setupFiles: ["./test/setup.js"],
    threads: false,
    fileParallelism: false,
  },
});
