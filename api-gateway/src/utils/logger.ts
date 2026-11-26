import winston from "winston";
import type { Request } from "express";

import { config } from "../config/index.js";

const { combine, timestamp, printf } = winston.format;

const SENSITIVE_KEYS = new Set([
  "password",
  "token",
  "refreshtoken",
  "accesstoken",
  "secret",
  "jwt_secret",
  "jwt_access_secret",
  "jwt_refresh_secret",
  "jwt_internal_secret",
  "internal_secret",
  "authorization",
  "x-internal-secret",
  "cookie",
]);

export function redactSecrets(
  data: unknown,
  seen: WeakSet<object> = new WeakSet<object>(),
): unknown {
  if (data === null || data === undefined) return data;
  if (typeof data !== "object") return data;

  if (seen.has(data)) return "[Circular]";
  seen.add(data);

  if (Array.isArray(data)) {
    return data.map((item) => redactSecrets(item, seen));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      sanitized[key] = redactSecrets(value, seen);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

function safeStringify(obj: Record<string, unknown>): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(obj, (_key, value: unknown) => {
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) {
        return "[Circular]";
      }
      seen.add(value);
    }
    return value;
  });
}

export interface GatewayLogMeta {
  method: string | null;
  path: string | null;
  correlationId: string | null;
  userId: string | null;
  tenantId: string | null;
}

export const defaultLogMeta = (req?: Partial<Request>): GatewayLogMeta => ({
  method: req?.method ?? null,
  path: req?.originalUrl ?? req?.url ?? null,
  correlationId: req?.correlationId ?? null,
  userId: req?.user?.id || req?.user?.sub || req?.user?.emp_code || null,
  tenantId: req?.user?.tenantId || null,
});

export const logger = winston.createLogger({
  level: config.LOG_LEVEL,
  defaultMeta: { service: config.SERVICE_NAME },
  format: combine(
    timestamp(),
    printf((info) => {
      const sanitized = redactSecrets(info) as Record<string, unknown>;
      return safeStringify({
        timestamp: sanitized["timestamp"] || new Date().toISOString(),
        level: sanitized["level"],
        service: sanitized["service"] ?? config.SERVICE_NAME,
        correlationId: sanitized["correlationId"] ?? null,
        statusCode: sanitized["statusCode"] ?? null,
        method: sanitized["method"] ?? null,
        path: sanitized["path"] ?? null,
        durationMs: sanitized["durationMs"] ?? null,
        userId: sanitized["userId"] ?? null,
        tenantId: sanitized["tenantId"] ?? null,
        message: sanitized["message"] ?? null,
        ...(sanitized["errorCode"]
          ? { errorCode: sanitized["errorCode"] }
          : {}),
      });
    }),
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({
      filename: config.LOG_FILE_PATH,
    }),
  ],
});
