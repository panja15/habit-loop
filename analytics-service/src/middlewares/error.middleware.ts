import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/api-error.js";
import { logger, buildLogMeta } from "../utils/logger.js";

export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void => {
  if (err instanceof ApiError) {
    logger.warn({
      ...buildLogMeta(req),
      statusCode: err.statusCode,
      message: err.message,
      details: err.details,
    });
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details ? { errors: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    logger.warn({
      ...buildLogMeta(req),
      statusCode: 400,
      message: "Validation Error",
      errors: err.flatten(),
    });
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: err.flatten(),
    });
    return;
  }

  const errorMessage = err instanceof Error ? err.message : "Internal Server Error";
  const errorStack = err instanceof Error ? err.stack : undefined;

  logger.error({
    ...buildLogMeta(req),
    statusCode: 500,
    message: errorMessage,
    stack: errorStack,
  });

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};
