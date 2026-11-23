import jwt from "jsonwebtoken";
import { config } from "../config/index.js";
import { logger, buildLogMeta } from "../utils/logger.js";
import AppError from "../utils/appError.js";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const authenticate = async (req, res, next) => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: "Authorization header is missing or malformed",
      });
      return res.status(401).json({
        success: false,
        message: "Authorization header is missing or malformed",
        errorCode: "UNAUTHORIZED",
      });
    }

    const token = authorization.slice(7).trim();

    let decodedHeader;
    try {
      decodedHeader = jwt.decode(token, { complete: true });
    } catch {
      return res.status(401).json({
        success: false,
        message: "Malformed token header",
        errorCode: "INVALID_TOKEN",
      });
    }

    if (!decodedHeader || decodedHeader.header?.alg !== "HS256") {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: `Disallowed or invalid JWT algorithm: ${decodedHeader?.header?.alg}`,
      });
      return res.status(401).json({
        success: false,
        message: "Invalid token algorithm; only HS256 is accepted",
        errorCode: "INVALID_ALGORITHM",
      });
    }

    let payload;
    try {
      payload = jwt.verify(token, config.JWT_ACCESS_SECRET, {
        algorithms: ["HS256"],
      });
    } catch (err) {
      const isExpired = err.name === "TokenExpiredError";
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: `JWT verification failed: ${err.message}`,
      });
      return res.status(401).json({
        success: false,
        message: isExpired ? "Token has expired" : "Invalid or corrupted token",
        errorCode: isExpired ? "TOKEN_EXPIRED" : "INVALID_TOKEN",
      });
    }

    const userId = payload.sub || payload.userId;
    const tenantId = payload.tenantId;
    const role = payload.role || "member";

    if (!userId || !UUID_REGEX.test(userId)) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: "Token missing valid user ID (UUID) claim",
      });
      return res.status(401).json({
        success: false,
        message: "Token missing valid user ID claim",
        errorCode: "INVALID_TOKEN_CLAIMS",
      });
    }

    if (!tenantId || !UUID_REGEX.test(tenantId)) {
      logger.warn({
        ...buildLogMeta(req),
        statusCode: 401,
        message: "Token missing valid tenant ID (UUID) claim",
      });
      return res.status(401).json({
        success: false,
        message: "Token missing valid tenant ID claim",
        errorCode: "INVALID_TOKEN_CLAIMS",
      });
    }

    req.user = {
      id: userId,
      sub: userId,
      userId,
      tenantId,
      role,
    };
    req.rawToken = token;

    next();
  } catch (error) {
    logger.error({
      ...buildLogMeta(req),
      statusCode: 500,
      message: `Authentication error: ${error.message}`,
    });
    next(new AppError("Authentication failed", 500, "AUTH_ERROR"));
  }
};
