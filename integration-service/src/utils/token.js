import jwt from "jsonwebtoken";
import crypto from "node:crypto";

import { config } from "../config/index.js";
import { logger } from "./logger.js";

export const generateAccessToken = async (
  user,
  tenantId,
  role,
  correlationId = null,
) => {
  try {
    const token = jwt.sign(
      {
        sub: user.id,
        tenantId,
        role,
      },
      config.JWT_ACCESS_SECRET,
      { expiresIn: config.JWT_ACCESS_EXPIRES_IN || "15m" },
    );
    return token;
  } catch (error) {
    logger.error({
      correlationId,
      userId: user?.id,
      statusCode: 500,
      message: `Access token generation error: ${error.message}`,
    });
    throw error;
  }
};

export const generateRefreshToken = async (
  userId,
  tenantId,
  correlationId = null,
) => {
  try {
    const token = jwt.sign(
      {
        sub: userId,
        tenantId,
        tokenType: "refresh",
        jti: crypto.randomUUID(),
      },
      config.JWT_REFRESH_SECRET,
      { expiresIn: config.JWT_REFRESH_EXPIRES_IN || "7d" },
    );
    return token;
  } catch (error) {
    logger.error({
      correlationId,
      userId,
      statusCode: 500,
      message: `Refresh token generation error: ${error.message}`,
    });
    throw error;
  }
};

export const hashToken = (token) => {
  try {
    return crypto.createHash("sha256").update(token).digest("hex");
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Token hashing error: ${error.message}`,
    });
    throw error;
  }
};

export const verifyToken = async (token, secret, correlationId = null) => {
  try {
    const payload = jwt.verify(token, secret);
    return payload;
  } catch (error) {
    logger.warn({
      correlationId,
      statusCode: 401,
      message: `Token verification failed: ${error.message}`,
    });
    throw error;
  }
};
