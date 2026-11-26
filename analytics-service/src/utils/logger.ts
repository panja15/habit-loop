import winston from "winston";
import { Request } from "express";
import { config } from "../config/index.js";

const { combine, timestamp, printf } = winston.format;

export interface LogMeta {
  method?: string | null;
  path?: string | null;
  correlationId?: string | null;
  userId?: string | null;
  tenantId?: string | null;
  statusCode?: number | null;
  message?: string;
  [key: string]: unknown;
}

export const buildLogMeta = (req?: Request | null, extra: Record<string, unknown> = {}): LogMeta => ({
  method: req?.method ?? null,
  path: req?.originalUrl ?? req?.url ?? null,
  correlationId:
    (req as any)?.correlationId ??
    req?.headers?.["x-correlation-id"] ??
    req?.headers?.["x-request-id"] ??
    null,
  userId: (req as any)?.user?.sub ?? (extra?.userId as string) ?? null,
  tenantId: (req as any)?.user?.tenantId ?? (extra?.tenantId as string) ?? null,
  ...extra,
});

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "password_hash",
  "token",
  "refreshtoken",
  "accesstoken",
  "jwt",
  "secret",
  "authorization",
  "auth",
  "cookie",
  "client_secret",
]);

const BEARER_REGEX = /Bearer\s+([^\s,;]+)/gi;

export const redactSecrets = (data: unknown, seen = new WeakSet()): unknown => {
  if (data === null || data === undefined) return data;

  if (typeof data === "string") {
    return data.replace(BEARER_REGEX, "Bearer [REDACTED]");
  }

  if (typeof data !== "object") return data;

  if (seen.has(data as object)) return "[Circular]";
  seen.add(data as object);

  if (Array.isArray(data)) {
    return data.map((item) => redactSecrets(item, seen));
  }

  const redacted: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase().replace(/[^a-z0-9]/g, ""))) {
      redacted[key] = "[REDACTED]";
    } else {
      redacted[key] = redactSecrets(value, seen);
    }
  }
  return redacted;
};

const customFormat = printf(({ level, message, timestamp, ...meta }) => {
  const safeMeta = redactSecrets(meta) as Record<string, unknown>;
  const logObj = {
    timestamp,
    service: config.SERVICE_NAME,
    level,
    message,
    ...safeMeta,
  };
  return JSON.stringify(logObj);
});

export const logger = winston.createLogger({
  level: config.LOG_LEVEL || "info",
  format: combine(timestamp(), customFormat),
  transports: [
    new winston.transports.Console(),
    ...(config.LOG_FILE_PATH
      ? [new winston.transports.File({ filename: config.LOG_FILE_PATH })]
      : []),
  ],
});
