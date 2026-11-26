import type { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";

export const correlationIdMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const incoming =
    req.headers["x-correlation-id"] ?? req.headers["x-request-id"];
  const id = Array.isArray(incoming)
    ? (incoming[0] ?? uuidv4())
    : (incoming ?? uuidv4());

  req.correlationId = id;
  res.setHeader("x-correlation-id", id);
  next();
};
