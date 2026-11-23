import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    testTimeout: 30000,
    hookTimeout: 30000,
    env: {
      NODE_ENV: "test",
      DB_SCHEMA: "integration_test_schema",
      PORT: "3093",
      JWT_ACCESS_SECRET: "test_access_secret_12345678901234567890",
      JWT_INTERNAL_SECRET: "test_internal_secret_12345678901234567890",
      INTEGRATION_SECRET_ENCRYPTION_KEY:
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS: "300",
      ACTIVITY_SERVICE_URL: "http://localhost:3092",
      ACTIVITY_INTERNAL_SERVICE_TOKEN: "test_internal_service_token_secret",
      PROCESSING_STATE_TABLE: "test_integration_event_processing_state",
    },
    setupFiles: ["./tests/setup.js"],
    threads: false,
    fileParallelism: false,
  },
});
