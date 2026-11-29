import crypto from "node:crypto";
import { buildLogMeta, logger } from "../utils/logger.js";

export const correlationIdMiddleware = async (req, res, next) => {
  try {
    const correlationId =
      req.headers["x-correlation-id"] ||
      req.headers["x-request-id"] ||
      crypto.randomUUID();

    req.correlationId = correlationId;
    res.setHeader("x-correlation-id", correlationId);
    next();
  } catch (error) {
    logger.error({
      message: `Failed to set correlation ID: ${error.message}`,
      statusCode: 500,
    });
    next(error);
  }
};

export const requestResponseLogger = async (req, res, next) => {
  try {
    const startTime = Date.now();

    logger.info({
      ...buildLogMeta(req),
      message: `REQUEST APIOperation: ${req.method} ${req.originalUrl || req.url}`,
    });

    res.on("finish", () => {
      try {
        const durationMs = Date.now() - startTime;
        logger.info({
          method: req.method,
          path: req.originalUrl || req.url,
          correlationId: req.correlationId,
          statusCode: res.statusCode,
          durationMs,
          userId: req.user?.sub ?? null,
          message: `RESPONSE APIOperation: ${req.method} ${req.originalUrl || req.url} completed with status ${res.statusCode} in ${durationMs}ms`,
        });
      } catch (logErr) {
        console.error("Error logging request completion:", logErr);
      }
    });

    next();
  } catch (error) {
    logger.error({
      message: `Error in request-response logger: ${error.message}`,
      statusCode: 500,
    });
    next(error);
  }
};
