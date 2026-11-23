import winston from "winston";

import { config } from "../config/index.js";

const { combine, timestamp, printf } = winston.format;

export const buildLogMeta = (req, extra = {}) => ({
  method: req?.method ?? null,
  path: req?.originalUrl ?? req?.url ?? null,
  correlationId:
    req?.correlationId ??
    req?.headers?.["x-correlation-id"] ??
    req?.headers?.["x-request-id"] ??
    null,
  userId: req?.user?.sub ?? req?.user?.id ?? extra?.userId ?? null,
  tenantId: req?.user?.tenantId ?? extra?.tenantId ?? null,
  ...extra,
});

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
  "jwt_access_secret",
  "jwt_refresh_secret",
  "jwt_internal_secret",
  "integration_secret",
  "webhook_secret",
  "webhooksecret",
  "webhooksecretencrypted",
  "x-habitloop-signature",
  "x-service-token",
  "authorization",
  "auth",
  "cookie",
  "set-cookie",
  "db_password",
  "dbpassword",
  "database_password",
  "client_secret",
  "clientsecret",
]);

const JWT_REGEX =
  /eyJ[a-zA-Z0-9_-]{10,}\.eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]+/g;
const BEARER_REGEX = /Bearer\s+([^\s,;]+)/gi;
const URI_PASSWORD_REGEX = /(:[\w.-]+@)/g;

export const redactSecrets = (data, seen = new WeakSet()) => {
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

  const redacted = {};
  for (const [key, value] of Object.entries(data)) {
    const normalizedKey = key.toLowerCase().replace(/[-_]/g, "");
    if (
      SENSITIVE_KEYS.has(key.toLowerCase()) ||
      SENSITIVE_KEYS.has(normalizedKey)
    ) {
      redacted[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      redacted[key] = redactSecrets(value, seen);
    } else if (typeof value === "string") {
      redacted[key] = redactSecrets(value, seen);
    } else {
      redacted[key] = value;
    }
  }

  return redacted;
};

// Circular-safe JSON stringifier
const safeStringify = (obj) => {
  const seen = new WeakSet();
  return JSON.stringify(obj, (key, value) => {
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) {
        return "[Circular]";
      }
      seen.add(value);
    }
    return value;
  });
};

export const logger = winston.createLogger({
  level: config.LOG_LEVEL,
  defaultMeta: { service: config.SERVICE_NAME },
  format: combine(
    timestamp(),
    printf((info) => {
      const redactedInfo = redactSecrets(info);
      return safeStringify({
        timestamp: redactedInfo.timestamp || new Date().toISOString(),
        level: redactedInfo.level,
        service: redactedInfo.service ?? config.SERVICE_NAME,
        correlationId: redactedInfo.correlationId ?? null,
        statusCode: redactedInfo.statusCode ?? null,
        method: redactedInfo.method ?? null,
        path: redactedInfo.path ?? null,
        durationMs: redactedInfo.durationMs ?? null,
        userId: redactedInfo.userId ?? null,
        tenantId: redactedInfo.tenantId ?? null,
        message: redactedInfo.message ?? null,
        ...(redactedInfo.errorCode ? { errorCode: redactedInfo.errorCode } : {}),
        ...(redactedInfo.details ? { details: redactedInfo.details } : {}),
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
