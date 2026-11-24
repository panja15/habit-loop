import jwt from "jsonwebtoken";
import { config } from "../config/index.js";
import { AppError } from "./appError.js";

export const verifyAccessToken = (token) => {
  try {
    return jwt.verify(token, config.JWT_ACCESS_SECRET);
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      throw new AppError("Access token has expired", 401);
    }
    if (error.name === "JsonWebTokenError") {
      throw new AppError("Invalid access token", 401);
    }
    throw new AppError("Authentication failed", 401);
  }
};

export const verifyInternalToken = (token) => {
  try {
    return jwt.verify(token, config.JWT_INTERNAL_SECRET);
  } catch (error) {
    throw new AppError("Invalid or expired internal service token", 401);
  }
};
