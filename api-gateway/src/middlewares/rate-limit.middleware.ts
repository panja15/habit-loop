import type { Request, Response, NextFunction } from "express";
import { rateLimit } from "express-rate-limit";

import AppError from "../utils/appError.js";

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,

  handler: (_req: Request, _res: Response, next: NextFunction): void => {
    next(
      new AppError(
        "Too many requests. Please try again later.",
        429,
        "RATE_LIMIT_EXCEEDED",
      ),
    );
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number(process.env["AUTH_RATE_LIMIT_MAX"] || 20),
  standardHeaders: true,
  legacyHeaders: false,

  handler: (_req: Request, _res: Response, next: NextFunction): void => {
    next(
      new AppError(
        "Too many authentication or invite attempts. Please try again later.",
        429,
        "RATE_LIMIT_EXCEEDED",
      ),
    );
  },
});
