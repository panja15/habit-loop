import { v4 as uuidv4 } from "uuid";
import { logger } from "../utils/logger.js";

export const correlationIdMiddleware = (req, res, next) => {
  const correlationId = req.headers["x-correlation-id"] || uuidv4();
  req.correlationId = correlationId;
  res.setHeader("x-correlation-id", correlationId);
  next();
};

export const requestResponseLogger = async (req, res, next) => {
  const startTime = Date.now();

  logger.info({
    correlationId: req.correlationId,
    method: req.method,
    path: req.originalUrl || req.url,
    userId: req.user?.userId || req.user?.id || null,
    tenantId: req.user?.tenantId || null,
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
      userId: req.user?.userId || req.user?.id || null,
      tenantId: req.user?.tenantId || null,
      message: `RESPONSE APIOperation: ${req.method} ${req.originalUrl || req.url} completed with status ${res.statusCode} in ${durationMs}ms`,
    });
  });

  next();
};
