import { Request, Response, NextFunction } from "express";
import { config } from "../config/index.js";
import { logger, buildLogMeta } from "../utils/logger.js";
import { verifyToken, TokenPayload } from "../utils/token.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        sub: string;
        tenantId: string;
        role: "admin" | "member" | string;
      };
    }
  }
}

export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: "Authentication denied: Missing or malformed Authorization header",
      });
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const token = authorization.slice(7);
    let payload: TokenPayload;

    try {
      payload = await verifyToken(token, config.JWT_ACCESS_SECRET);
    } catch {
      res.status(401).json({
        success: false,
        message: "Invalid or expired access token",
      });
      return;
    }

    if (!payload.sub || payload.tokenType === "refresh") {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: "Authentication denied: Access token missing subject claim or is a refresh token",
      });
      res.status(401).json({
        success: false,
        message: "Invalid access token",
      });
      return;
    }

    if (!payload.tenantId || !payload.role) {
      logger.warn({
        ...buildLogMeta(req),
        userId: payload.sub,
        statusCode: 401,
        message: "Authentication denied: Token missing tenantId or role claims",
      });
      res.status(401).json({
        success: false,
        message: "Invalid access token",
      });
      return;
    }

    req.user = {
      sub: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role as string,
    };

    next();
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      message: "Authentication middleware error",
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({
      success: false,
      message: "Internal authentication error",
    });
  }
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 403,
        message: `Forbidden: User role '${req.user?.role}' does not match allowed roles [${allowedRoles.join(", ")}]`,
      });
      res.status(403).json({
        success: false,
        message: "Access forbidden: insufficient permissions",
      });
      return;
    }
    next();
  };
};
