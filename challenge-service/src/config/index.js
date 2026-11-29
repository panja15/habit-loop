import dotenv from "dotenv";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || ".env.development" });
dotenv.config();

export const config = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: Number(process.env.PORT) || 3004,
  SERVICE_NAME: process.env.SERVICE_NAME || "challenge-service",
  SERVICE_HOST: process.env.SERVICE_HOST || "localhost",
  SERVICE_HEALTH_URL: process.env.SERVICE_HEALTH_URL || "",

  LOG_LEVEL: process.env.LOG_LEVEL || "info",
  LOG_FILE_PATH: process.env.LOG_FILE_PATH || "logs/app.log",

  DISCOVERY_SERVICE_HOST: process.env.DISCOVERY_SERVICE_HOST || "localhost",
  DISCOVERY_SERVICE_PORT: process.env.DISCOVERY_SERVICE_PORT || "8500",
  HEALTH_CHECK_INTERVAL: process.env.HEALTH_CHECK_INTERVAL || "10s",

  DB_URL: process.env.DB_URL,
  DB_HOST: process.env.DB_HOST || "localhost",
  DB_PORT: Number(process.env.DB_PORT) || 5432,
  DB_NAME: process.env.DB_NAME || "postgres",
  DB_USER: process.env.DB_USER || "postgres",
  DB_PASSWORD: process.env.DB_PASSWORD,
  DB_SCHEMA: process.env.DB_SCHEMA || "challenge_schema",

  JWT_ACCESS_SECRET:
    process.env.JWT_ACCESS_SECRET || "replace_with_a_long_random_secret",
  JWT_INTERNAL_SECRET:
    process.env.JWT_INTERNAL_SECRET ||
    "replace_with_another_long_random_secret",
  INTERNAL_SERVICE_TOKEN:
    process.env.INTERNAL_SERVICE_TOKEN || "dev_internal_service_token_secret",

  ACTIVITY_SERVICE_URL:
    process.env.ACTIVITY_SERVICE_URL || "http://localhost:3002",

  RABBITMQ_URL:
    process.env.RABBITMQ_URL || "amqp://guest:guest@localhost:5672",
  EXCHANGE_NAME: process.env.EXCHANGE_NAME || "habitloop.events",
  DEAD_LETTER_EXCHANGE:
    process.env.DEAD_LETTER_EXCHANGE || "habitloop.events.dlx",
  QUEUE_NAME:
    process.env.QUEUE_NAME || "challenge-service.activity-logged",
  DEAD_LETTER_QUEUE:
    process.env.DEAD_LETTER_QUEUE || "challenge-service.activity-logged.dlq",
  EVENT_CONSUMER_ENABLED:
    process.env.EVENT_CONSUMER_ENABLED === "true" ||
    process.env.EVENT_CONSUMER_ENABLED === true,
  OUTBOX_RELAY_INTERVAL_MS:
    Number(process.env.OUTBOX_RELAY_INTERVAL_MS) || 5000,
};
