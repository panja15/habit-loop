import { logger } from "../utils/logger.js";

export const errorHandler = (err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.isOperational ? err.message : "Internal Server Error";

  logger.error({
    correlationId: req?.correlationId,
    statusCode,
    method: req?.method,
    path: req?.originalUrl || req?.url,
    userId: req?.user?.userId || null,
    tenantId: req?.user?.tenantId || null,
    message: `API Error: ${err.message}`,
    stack: process.env.NODE_ENV !== "production" ? err.stack : undefined,
  });

  const responseBody = {
    status: `${statusCode}`.startsWith("4") ? "fail" : "error",
    message,
  };

  if (err.details) {
    responseBody.details = err.details;
  }

  res.status(statusCode).json(responseBody);
};
