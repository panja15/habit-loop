import type { Request, Response, NextFunction } from "express";
import { defaultLogMeta, logger } from "../utils/logger.js";

export const requestResponseLogger = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const start = Date.now();

  logger.info({
    ...defaultLogMeta(req),
    message: `REQUEST Gateway Operation: ${req.method} ${req.originalUrl}`,
  });

  res.on("finish", () => {
    logger.info({
      ...defaultLogMeta(req),
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
      message: `RESPONSE Gateway Operation: ${req.method} ${req.originalUrl}`,
    });
  });

  next();
};
