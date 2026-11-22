import crypto from "node:crypto";
import { buildLogMeta, logger } from "../utils/logger.js";

export const correlationIdMiddleware = async (req, res, next) => {
  const correlationId =
    req.headers["x-correlation-id"] ||
    req.headers["x-request-id"] ||
    crypto.randomUUID();

  req.correlationId = correlationId;
  res.setHeader("x-correlation-id", correlationId);
  next();
};

export const requestResponseLogger = async (req, res, next) => {
  const startTime = Date.now();

  logger.info({
    ...buildLogMeta(req),
    message: `REQUEST APIOperation: ${req.method} ${req.originalUrl || req.url}`,
  });

  res.on("finish", () => {
    const durationMs = Date.now() - startTime;
    logger.info({
      method: req.method,
      path: req.originalUrl || req.url,
      correlationId: req.correlationId,
      statusCode: res.statusCode,
      durationMs,
      userId: req.user?.id || req.user?.sub || null,
      tenantId: req.user?.tenantId || null,
      message: `RESPONSE APIOperation: ${req.method} ${req.originalUrl || req.url} completed with status ${res.statusCode} in ${durationMs}ms`,
    });
  });

  next();
};
