import dotenv from "dotenv";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || ".env.development" });
dotenv.config();

export const config = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: Number(process.env.PORT) || 3003,
  SERVICE_NAME: process.env.SERVICE_NAME || "integration-service",
  SERVICE_HOST: process.env.SERVICE_HOST || "localhost",
  SERVICE_HEALTH_URL: process.env.SERVICE_HEALTH_URL || "",

  LOG_LEVEL: process.env.LOG_LEVEL || "info",
  LOG_FILE_PATH: process.env.LOG_FILE_PATH || "logs/app.log",

  DISCOVERY_SERVICE_HOST: process.env.DISCOVERY_SERVICE_HOST || "localhost",
  DISCOVERY_SERVICE_PORT: process.env.DISCOVERY_SERVICE_PORT || "8500",
  HEALTH_CHECK_INTERVAL: process.env.HEALTH_CHECK_INTERVAL || "10s",

  DB_URL: process.env.DB_URL,
  DB_HOST: process.env.DB_HOST || "localhost",
  DB_PORT: process.env.DB_PORT || 5432,
  DB_NAME: process.env.DB_NAME || "postgres",
  DB_USER: process.env.DB_USER || "postgres",
  DB_PASSWORD: process.env.DB_PASSWORD,
  DB_SCHEMA: process.env.DB_SCHEMA || "integration_schema",

  JWT_ACCESS_SECRET:
    process.env.JWT_ACCESS_SECRET || "replace_with_a_long_random_secret",
  JWT_INTERNAL_SECRET:
    process.env.JWT_INTERNAL_SECRET ||
    "replace_with_another_long_random_secret",
  JWT_REFRESH_SECRET:
    process.env.JWT_REFRESH_SECRET || "replace_with_another_long_random_secret",
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || "7d",

  // AES-256-GCM 32-byte hex encryption key
  INTEGRATION_SECRET_ENCRYPTION_KEY:
    process.env.INTEGRATION_SECRET_ENCRYPTION_KEY ||
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS:
    Number(process.env.WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS) || 300,

  ACTIVITY_SERVICE_URL:
    process.env.ACTIVITY_SERVICE_URL || "http://localhost:3002",
  ACTIVITY_INTERNAL_SERVICE_TOKEN:
    process.env.ACTIVITY_INTERNAL_SERVICE_TOKEN || "dev_internal_service_token_secret",

  PROCESSING_STATE_TABLE:
    process.env.PROCESSING_STATE_TABLE || "integration_event_processing_state",
  DYNAMODB_ENDPOINT: process.env.DYNAMODB_ENDPOINT || undefined,
};
