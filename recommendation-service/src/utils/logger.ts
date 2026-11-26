import winston from "winston";
import type { Request } from "express";
import { config } from "../config/index.js";

const { combine, timestamp, printf } = winston.format;

export interface LogMeta {
  method: string | null;
  path: string | null;
  correlationId: string | null;
  userId: string | null;
  tenantId: string | null;
  statusCode?: number | null;
  message?: string;
  [key: string]: unknown;
}

export const buildLogMeta = (
  req?: Request | null,
  extra: Record<string, unknown> = {},
): LogMeta => {
  const headerCorrelation =
    req?.headers?.["x-correlation-id"] ?? req?.headers?.["x-request-id"];
  const normalizedHeaderCorrelation = Array.isArray(headerCorrelation)
    ? (headerCorrelation[0] ?? null)
    : (headerCorrelation ?? null);

  return {
    method: req?.method ?? null,
    path: req?.originalUrl ?? req?.url ?? null,
    correlationId: req?.correlationId ?? normalizedHeaderCorrelation,
    userId:
      req?.auth?.userId ??
      (typeof extra["userId"] === "string" ? extra["userId"] : null),
    tenantId:
      req?.auth?.tenantId ??
      (typeof extra["tenantId"] === "string" ? extra["tenantId"] : null),
    ...extra,
  };
};

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "password_hash",
  "newpassword",
  "oldpassword",
  "confirmpassword",
  "token",
  "refreshtoken",
  "accesstoken",
  "tokenhash",
  "token_hash",
  "sessiontoken",
  "jwt",
  "secret",
  "jwtaccesssecret",
  "jwtrefreshsecret",
  "jwtinternalsecret",
  "authorization",
  "auth",
  "cookie",
  "setcookie",
  "dbpassword",
  "databasepassword",
  "clientsecret",
  "rabbitmqurl",
]);

const JWT_REGEX =
  /eyJ[a-zA-Z0-9_-]{10,}\.eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]+/g;
const BEARER_REGEX = /Bearer\s+([^\s,;]+)/gi;
const URI_PASSWORD_REGEX = /(:[\w.-]+@)/g;

export const redactSecrets = (data: unknown, seen = new WeakSet<object>()): unknown => {
  if (data === null || data === undefined) {
    return data;
  }

  if (typeof data === "string") {
    return data
      .replace(BEARER_REGEX, "Bearer [REDACTED]")
      .replace(JWT_REGEX, "[REDACTED_JWT]")
      .replace(URI_PASSWORD_REGEX, ":[REDACTED]@");
  }

  if (typeof data !== "object") {
    return data;
  }

  if (seen.has(data)) {
    return "[Circular]";
  }
  seen.add(data);

  if (Array.isArray(data)) {
    return data.map((item) => redactSecrets(item, seen));
  }

  const redacted: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (SENSITIVE_KEYS.has(normalizedKey)) {
      redacted[key] = "[REDACTED]";
    } else {
      redacted[key] = redactSecrets(value, seen);
    }
  }
  return redacted;
};

const customFormat = printf((info) => {
  const { level, message, timestamp: ts, ...meta } = info;
  const safeMeta = redactSecrets(meta) as Record<string, unknown>;
  const safeMessage =
    typeof message === "string" ? redactSecrets(message) : message;
  const logObj = {
    timestamp: ts ?? new Date().toISOString(),
    service: config.SERVICE_NAME,
    level,
    message: safeMessage,
    ...safeMeta,
  };
  return JSON.stringify(logObj);
});

export const logger = winston.createLogger({
  level: config.LOG_LEVEL || "info",
  format: combine(timestamp(), customFormat),
  transports: [
    new winston.transports.Console({
      silent: config.NODE_ENV === "test",
    }),
    ...(config.LOG_FILE_PATH && config.NODE_ENV !== "test"
      ? [new winston.transports.File({ filename: config.LOG_FILE_PATH })]
      : []),
  ],
});
