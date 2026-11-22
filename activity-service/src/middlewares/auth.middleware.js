import jwt from "jsonwebtoken";
import { config } from "../config/index.js";
import AppError from "../utils/appError.js";
import { logger, buildLogMeta } from "../utils/logger.js";

/**
 * JWT Authentication Middleware
 * 1. Validates JWT signatures using JWT_ACCESS_SECRET.
 * 2. Rejects missing, invalid, and expired tokens.
 * 3. Extracts user ID (sub), tenant ID (tenantId), and role from verified token.
 * 4. Never trusts userId or tenantId supplied in request bodies.
 */
export const authenticate = (req, res, next) => {
  const authHeader = req.get("Authorization");

  if (!authHeader) {
    logger.warn({
      ...buildLogMeta(req),
      statusCode: 401,
      message: "Authorization header is missing",
    });
    return next(new AppError("Authorization header is missing", 401, "UNAUTHORIZED"));
  }

  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0] !== "Bearer") {
    logger.warn({
      ...buildLogMeta(req),
      statusCode: 401,
      message: "Malformed authorization header format. Expected Bearer <token>",
    });
    return next(new AppError("Malformed authorization header", 401, "INVALID_TOKEN_FORMAT"));
  }

  const token = parts[1];

  try {
    const decoded = jwt.verify(token, config.JWT_ACCESS_SECRET);

    const userId = decoded.sub || decoded.id;
    const tenantId = decoded.tenantId;

    if (!userId) {
      return next(new AppError("Token payload missing user identifier (sub)", 401, "INVALID_TOKEN_PAYLOAD"));
    }

    if (!tenantId) {
      return next(
        new AppError(
          "Token payload missing active tenantId. Please select an active tenant first.",
          403,
          "TENANT_CONTEXT_REQUIRED",
        ),
      );
    }

    req.user = {
      id: userId,
      sub: userId,
      tenantId: tenantId,
      role: decoded.role || "member",
    };

    next();
  } catch (error) {
    logger.warn({
      ...buildLogMeta(req),
      statusCode: 401,
      message: `JWT verification failed: ${error.message}`,
    });

    if (error.name === "TokenExpiredError") {
      return next(new AppError("Token has expired", 401, "TOKEN_EXPIRED"));
    }
    return next(new AppError("Invalid or corrupted token", 401, "INVALID_TOKEN"));
  }
};

export const isAuth = authenticate;
export default authenticate;

