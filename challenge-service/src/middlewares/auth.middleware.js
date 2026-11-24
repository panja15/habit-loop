import { verifyAccessToken, verifyInternalToken } from "../utils/token.js";
import { AppError } from "../utils/appError.js";
import { config } from "../config/index.js";

export const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(
      new AppError("Authentication required. Please provide a valid Bearer token.", 401)
    );
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = verifyAccessToken(token);

    if (!decoded.sub || !decoded.tenantId) {
      return next(
        new AppError("Invalid token payload: missing sub or tenantId.", 401)
      );
    }

    req.user = {
      userId: decoded.sub,
      tenantId: decoded.tenantId,
      role: decoded.role || "user",
      email: decoded.email,
    };

    next();
  } catch (error) {
    next(error);
  }
};

export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError("Authentication required.", 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError("Forbidden: insufficient permissions for this operation.", 403)
      );
    }

    next();
  };
};

export const authenticateInternal = (req, res, next) => {
  const internalSecret = req.headers["x-internal-service"];
  if (internalSecret && internalSecret === config.INTERNAL_SERVICE_TOKEN) {
    return next();
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(new AppError("Unauthorized internal service request.", 401));
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = verifyInternalToken(token);
    req.internalService = decoded;
    next();
  } catch (error) {
    next(error);
  }
};
