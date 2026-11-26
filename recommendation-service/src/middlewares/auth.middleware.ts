import type { Request, Response, NextFunction } from "express";
import { config } from "../config/index.js";
import { logger, buildLogMeta } from "../utils/logger.js";
import { verifyToken } from "../utils/token.js";
import type { AuthContext } from "../types/auth.types.js";

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization || !authorization.startsWith("Bearer ")) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: "Authentication denied: Missing or malformed Authorization header",
      });
      res.status(401).json({
        success: false,
        message: "Authentication required",
        errorCode: "UNAUTHORIZED",
      });
      return;
    }

    const token = authorization.slice(7).trim();
    if (!token) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
        errorCode: "UNAUTHORIZED",
      });
      return;
    }

    try {
      const payload = await verifyToken(token, config.JWT_ACCESS_SECRET);
      req.auth = {
        userId: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
      };
      next();
    } catch {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: "Authentication denied: Invalid or expired access token",
      });
      res.status(401).json({
        success: false,
        message: "Invalid or expired access token",
        errorCode: "UNAUTHORIZED",
      });
    }
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: 500,
      message: "Authentication middleware error",
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({
      success: false,
      message: "Internal authentication error",
      errorCode: "INTERNAL_SERVER_ERROR",
    });
  }
};

export function requireAuth(req: Request): AuthContext {
  if (!req.auth) {
    throw new Error("req.auth is missing; ensure authenticate middleware is applied");
  }
  return req.auth;
}
