import dotenv from "dotenv";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || ".env.development" });
dotenv.config();

export interface GatewayConfig {
  NODE_ENV: string;
  PORT: number;
  SERVICE_NAME: string;
  SERVICE_HOST: string;
  SERVICE_HEALTH_URL: string;

  LOG_LEVEL: string;
  LOG_FILE_PATH: string;

  JWT_SECRET: string;
  INTERNAL_SECRET: string;

  DISCOVERY_SERVICE_HOST: string;
  DISCOVERY_SERVICE_PORT: string;
  HEALTH_CHECK_INTERVAL: string;

  USER_SERVICE_NAME: string;
  USER_SERVICE_URL: string;

  ACTIVITY_SERVICE_NAME: string;
  ACTIVITY_SERVICE_URL: string;

  INTEGRATION_SERVICE_NAME: string;
  INTEGRATION_SERVICE_URL: string;

  CHALLENGE_SERVICE_NAME: string;
  CHALLENGE_SERVICE_URL: string;

  ANALYTICS_SERVICE_NAME: string;
  ANALYTICS_SERVICE_URL: string;

  RECOMMENDATION_SERVICE_NAME: string;
  RECOMMENDATION_SERVICE_URL: string;
}

export const config: GatewayConfig = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: Number(process.env.PORT) || 3000,
  SERVICE_NAME: process.env.SERVICE_NAME || "api-gateway",
  SERVICE_HOST: process.env.SERVICE_HOST || "localhost",
  SERVICE_HEALTH_URL: process.env.SERVICE_HEALTH_URL || "",

  LOG_LEVEL: process.env.LOG_LEVEL || "info",
  LOG_FILE_PATH: process.env.LOG_FILE_PATH || "logs/app.log",

  JWT_SECRET:
    process.env.JWT_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    "replace_with_long_random_secret",
  INTERNAL_SECRET:
    process.env.INTERNAL_SECRET ||
    process.env.JWT_INTERNAL_SECRET ||
    "replace_with_another_long_random_secret",

  DISCOVERY_SERVICE_HOST: process.env.DISCOVERY_SERVICE_HOST || "localhost",
  DISCOVERY_SERVICE_PORT: process.env.DISCOVERY_SERVICE_PORT || "8500",
  HEALTH_CHECK_INTERVAL: process.env.HEALTH_CHECK_INTERVAL || "10s",

  USER_SERVICE_NAME: process.env.USER_SERVICE_NAME || "user-service",
  USER_SERVICE_URL: process.env.USER_SERVICE_URL || "http://localhost:3001",

  ACTIVITY_SERVICE_NAME: process.env.ACTIVITY_SERVICE_NAME || "activity-service",
  ACTIVITY_SERVICE_URL:
    process.env.ACTIVITY_SERVICE_URL || "http://localhost:3002",

  INTEGRATION_SERVICE_NAME:
    process.env.INTEGRATION_SERVICE_NAME || "integration-service",
  INTEGRATION_SERVICE_URL:
    process.env.INTEGRATION_SERVICE_URL || "http://localhost:3003",

  CHALLENGE_SERVICE_NAME:
    process.env.CHALLENGE_SERVICE_NAME || "challenge-service",
  CHALLENGE_SERVICE_URL:
    process.env.CHALLENGE_SERVICE_URL || "http://localhost:3004",

  ANALYTICS_SERVICE_NAME:
    process.env.ANALYTICS_SERVICE_NAME || "analytics-service",
  ANALYTICS_SERVICE_URL:
    process.env.ANALYTICS_SERVICE_URL || "http://localhost:3005",

  RECOMMENDATION_SERVICE_NAME:
    process.env.RECOMMENDATION_SERVICE_NAME || "recommendation-service",
  RECOMMENDATION_SERVICE_URL:
    process.env.RECOMMENDATION_SERVICE_URL || "http://localhost:3006",
};
