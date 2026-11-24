import { logger } from "../utils/logger.js";
import { AppError } from "../utils/appError.js";

export const validate = (schema, source = "body") => {
  return (req, res, next) => {
    try {
      const dataToValidate = req[source];
      const parsed = schema.parse(dataToValidate);
      req[source] = parsed;
      next();
    } catch (err) {
      if (err.errors) {
        const details = err.errors.map((e) => ({
          field: e.path.join("."),
          message: e.message,
        }));
        logger.warn({
          correlationId: req.correlationId,
          statusCode: 400,
          method: req.method,
          path: req.originalUrl || req.url,
          userId: req.user?.userId || null,
          tenantId: req.user?.tenantId || null,
          message: `Request validation failed on ${req.method} ${req.originalUrl || req.url}: Validation failed`,
          details,
        });
        return next(new AppError("Validation failed", 400, details));
      }
      next(err);
    }
  };
};
