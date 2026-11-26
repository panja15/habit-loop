import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import AppError from "../utils/appError.js";
import { config } from "../config/index.js";

export const isAuth = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  const authHeader = req.get("Authorization");

  if (!authHeader) {
    next(new AppError("Authorization header is missing", 401));
    return;
  }

  const token = authHeader.split(" ")[1];
  if (!token) {
    next(new AppError("Invalid or expired token!", 401));
    return;
  }

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET);
    if (typeof decoded === "string") {
      next(new AppError("Invalid or expired token!", 401));
      return;
    }

    req.user = {
      id: typeof decoded.sub === "string" ? decoded.sub : undefined,
      tenantId:
        typeof decoded["tenantId"] === "string"
          ? decoded["tenantId"]
          : undefined,
      role: typeof decoded["role"] === "string" ? decoded["role"] : undefined,
    };

    next();
  } catch {
    next(new AppError("Invalid or expired token!", 401));
  }
};
