import type { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";

export const correlationMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const incoming = req.headers["x-correlation-id"];
  let correlationId = Array.isArray(incoming) ? incoming[0] : incoming;

  if (!correlationId) {
    correlationId = uuidv4();
  }

  req.correlationId = correlationId;
  res.setHeader("x-correlation-id", correlationId);

  next();
};
