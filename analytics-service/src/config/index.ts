import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || ".env.development" });
dotenv.config();

const configSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(3005),
  SERVICE_NAME: z.string().default("analytics-service"),
  SERVICE_HOST: z.string().default("localhost"),
  SERVICE_HEALTH_URL: z.string().default("http://localhost:3005/health"),

  LOG_LEVEL: z.string().default("info"),
  LOG_FILE_PATH: z.string().default("logs/app.log"),

  DISCOVERY_SERVICE_HOST: z.string().default("localhost"),
  DISCOVERY_SERVICE_PORT: z.string().default("8500"),
  HEALTH_CHECK_INTERVAL: z.string().default("10s"),

  RABBITMQ_URL: z.string().default("amqp://guest:guest@localhost:5672"),
  RABBITMQ_EXCHANGE: z.string().default("habitloop.events"),
  RABBITMQ_DLX_EXCHANGE: z.string().default("habitloop.events.dlx"),
  RABBITMQ_QUEUE: z.string().default("analytics-service.events"),
  RABBITMQ_DLQ: z.string().default("analytics-service.events.dlq"),

  DYNAMODB_ENDPOINT: z.string().optional(),
  DYNAMODB_REGION: z.string().default("us-east-1"),
  DYNAMODB_TABLE_NAME: z.string().default("habitloop_analytics"),
  AWS_ACCESS_KEY_ID: z.string().default("local"),
  AWS_SECRET_ACCESS_KEY: z.string().default("local"),

  JWT_ACCESS_SECRET: z.string().default("replace_with_a_long_random_secret"),
  JWT_INTERNAL_SECRET: z.string().default("replace_with_another_long_random_secret"),
});

export const config = configSchema.parse(process.env);
export type Config = z.infer<typeof configSchema>;
