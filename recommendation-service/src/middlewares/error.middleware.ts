import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import AppError from "../utils/appError.js";
import { logger, buildLogMeta } from "../utils/logger.js";

export const notFoundHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  next(
    new AppError(
      `Cannot find ${req.originalUrl} on this server`,
      404,
      "ROUTE_NOT_FOUND",
    ),
  );
};

export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (err instanceof AppError) {
    logger.warn({
      ...buildLogMeta(req),
      statusCode: err.statusCode,
      errorCode: err.errorCode,
      message: err.message,
    });
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      errorCode: err.errorCode,
      ...(err.details ? { errors: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    logger.warn({
      ...buildLogMeta(req),
      statusCode: 400,
      errorCode: "VALIDATION_ERROR",
      message: "Validation failed",
    });
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errorCode: "VALIDATION_ERROR",
      errors: err.flatten(),
    });
    return;
  }

  if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type: unknown }).type === "entity.parse.failed"
  ) {
    res.status(400).json({
      success: false,
      message: "Malformed JSON request body",
      errorCode: "INVALID_JSON",
    });
    return;
  }

  const errorMessage = err instanceof Error ? err.message : "Internal Server Error";
  const errorStack = err instanceof Error ? err.stack : undefined;

  logger.error({
    ...buildLogMeta(req),
    statusCode: 500,
    errorCode: "INTERNAL_SERVER_ERROR",
    message: errorMessage,
    stack: errorStack,
  });

  res.status(500).json({
    success: false,
    message: "Internal server error",
    errorCode: "INTERNAL_SERVER_ERROR",
  });
};
