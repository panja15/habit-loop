import winston from "winston";
import { config } from "../config/index.js";

const SENSITIVE_FIELDS = [
  "password",
  "token",
  "secret",
  "authorization",
  "jwt",
  "cookie",
  "creditcard",
  "cardnumber",
  "cvv",
  "ssn",
];

const maskSensitiveData = winston.format((info) => {
  const seen = new WeakSet();

  const sanitize = (obj) => {
    if (obj === null || typeof obj !== "object") {
      return obj;
    }
    if (seen.has(obj)) {
      return "[Circular]";
    }
    seen.add(obj);

    if (Array.isArray(obj)) {
      return obj.map((item) => sanitize(item));
    }

    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      if (
        SENSITIVE_FIELDS.some((field) => key.toLowerCase().includes(field))
      ) {
        sanitized[key] = "[REDACTED]";
      } else if (typeof value === "object" && value !== null) {
        sanitized[key] = sanitize(value);
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  };

  return sanitize(info);
});

export const logger = winston.createLogger({
  level: config.LOG_LEVEL || "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    maskSensitiveData(),
    winston.format.json()
  ),
  defaultMeta: {
    service: config.SERVICE_NAME,
  },
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({
      filename: config.LOG_FILE_PATH,
    }),
  ],
});
