import crypto from "node:crypto";
import { config } from "../config/index.js";
import { logger, buildLogMeta } from "../utils/logger.js";

const timingSafeTokenCheck = (providedToken, expectedToken) => {
  if (!providedToken || !expectedToken) return false;
  try {
    const providedBuf = Buffer.from(providedToken);
    const expectedBuf = Buffer.from(expectedToken);
    if (providedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  } catch {
    return false;
  }
};

export const requireServiceToken = (req, res, next) => {
  const serviceToken = req.headers["x-service-token"];
  if (!timingSafeTokenCheck(serviceToken, config.INTERNAL_SERVICE_TOKEN)) {
    logger.warn({
      ...buildLogMeta(req),
      statusCode: 401,
      message: "Authentication denied: Missing or invalid x-service-token header",
    });
    return res.status(401).json({
      success: false,
      message: "Invalid or missing service token",
      errorCode: "UNAUTHORIZED",
    });
  }
  next();
};
