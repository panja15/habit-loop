import { config } from "../config/index.js";
import { logger, buildLogMeta } from "../utils/logger.js";
import { verifyToken } from "../utils/token.js";

const PRE_TENANT_ALLOWED_PATHS = new Set([
  "/select-tenant",
  "/tenants",
  "/tenant-invites/accept",
]);

export const authenticate = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: "Authentication denied: Missing or malformed Authorization header",
      });
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const token = authorization.slice(7);
    let payload;

    try {
      payload = await verifyToken(
        token,
        config.JWT_ACCESS_SECRET,
        req.correlationId,
      );
    } catch {
      return res.status(401).json({
        message: "Invalid or expired access token",
      });
    }

    if (!payload.sub || payload.tokenType === "refresh") {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message:
          "Authentication denied: Access token missing subject claim or is a refresh token",
      });
      return res.status(401).json({
        message: "Invalid access token",
      });
    }

    const normalizedPath = req.path.replace(/\/+$/, "") || "/";
    const allowsPreTenant = PRE_TENANT_ALLOWED_PATHS.has(normalizedPath);
    if (!allowsPreTenant && (!payload.tenantId || !payload.role)) {
      logger.warn({
        ...buildLogMeta(req),
        userId: payload.sub,
        statusCode: 401,
        message:
          "Authentication denied: Token missing tenantId or role claims for tenant-scoped route",
      });
      return res.status(401).json({
        message: "Invalid access token",
      });
    }

    req.user = {
      sub: payload.sub,
      tenantId: payload.tenantId,
      role: payload.role,
    };

    next();
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: 500,
      message: `Unexpected error during authentication middleware: ${error.message}`,
    });
    next(error);
  }
};
