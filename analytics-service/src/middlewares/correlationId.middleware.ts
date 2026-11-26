import { Request, Response, NextFunction } from "express";
import { v4 as uuidv4 } from "uuid";

declare global {
  namespace Express {
    interface Request {
      correlationId?: string;
    }
  }
}

export const correlationId = (req: Request, res: Response, next: NextFunction): void => {
  const incomingId =
    req.headers["x-correlation-id"] ||
    req.headers["x-request-id"];

  const id = Array.isArray(incomingId)
    ? incomingId[0]
    : (incomingId as string) || uuidv4();

  req.correlationId = id;
  res.setHeader("x-correlation-id", id);
  next();
};
