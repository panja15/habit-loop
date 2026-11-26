import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || ".env.development" });
dotenv.config();

const configSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().int().positive().default(3006),
  SERVICE_NAME: z.string().default("recommendation-service"),
  SERVICE_HOST: z.string().default("localhost"),
  SERVICE_HEALTH_URL: z.string().default("http://localhost:3006/health"),

  LOG_LEVEL: z.string().default("info"),
  LOG_FILE_PATH: z.string().default("logs/app.log"),

  DISCOVERY_SERVICE_HOST: z.string().default("localhost"),
  DISCOVERY_SERVICE_PORT: z.string().default("8500"),
  HEALTH_CHECK_INTERVAL: z.string().default("10s"),

  DB_URL: z.string().optional(),
  DB_HOST: z.string().default("localhost"),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_NAME: z.string().default("habitloop_recommendations"),
  DB_USER: z.string().default("postgres"),
  DB_PASSWORD: z.string().default(""),
  DB_SCHEMA: z.string().optional(),
  DB_SSL: z
    .string()
    .optional()
    .transform((v) => v === "true"),

  RABBITMQ_URL: z.string().default("amqp://guest:guest@localhost:5672"),
  RABBITMQ_EXCHANGE: z.string().default("habitloop.events"),
  RABBITMQ_DLX_EXCHANGE: z.string().default("habitloop.events.dlx"),
  RABBITMQ_QUEUE: z.string().default("recommendation-service.activity-logged"),
  RABBITMQ_DLQ: z.string().default("recommendation-service.activity-logged.dlq"),
  RABBITMQ_PREFETCH: z.coerce.number().int().positive().default(10),
  RABBITMQ_MAX_RETRIES: z.coerce.number().int().min(0).default(3),

  ACTIVITY_SERVICE_URL: z.string().url().default("http://localhost:3002"),
  ANALYTICS_SERVICE_URL: z.string().url().default("http://localhost:3005"),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  UPSTREAM_CONCURRENCY: z.coerce.number().int().positive().default(5),
  MAX_ACTIVITIES: z.coerce.number().int().positive().default(50),

  JWT_ACCESS_SECRET: z.string().min(1).default("replace_with_a_long_random_secret"),
  JWT_ISSUER: z.string().optional(),
  JWT_AUDIENCE: z.string().optional(),

  REFRESH_COOLDOWN_SECONDS: z.coerce.number().int().min(0).default(60),
  RECOMMENDATION_TTL_DAYS: z.coerce.number().int().positive().default(14),
  REGEN_TTL_HOURS: z.coerce.number().int().positive().default(24),
  STALE_EVENT_THRESHOLD: z.coerce.number().int().positive().default(5),
  APPLY_LOCK_SECONDS: z.coerce.number().int().positive().default(30),

  MIN_COMPLETIONS: z.coerce.number().int().positive().default(10),
  TIMING_MIN_SHARE: z.coerce.number().min(0).max(1).default(0.3),
  TIMING_MIN_DIFF_HOURS: z.coerce.number().int().min(1).max(12).default(2),
  LOW_RATE: z.coerce.number().min(0).max(1).default(0.5),
  REDUCED_DAYS: z.coerce.number().int().min(1).max(6).default(4),
  MIN_RECENT_LOGS: z.coerce.number().int().positive().default(14),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    const invalidKeys = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${invalidKeys}`);
  }
  return parsed.data;
}

export const config: Config = loadConfig();
