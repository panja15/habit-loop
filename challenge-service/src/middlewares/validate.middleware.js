import { logger } from "../utils/logger.js";
import { ZodError } from "zod";

export const validate = (schema, source = "body") => {
  return (req, res, next) => {
    try {
      const dataToValidate = req[source];
      const parsed = schema.parse(dataToValidate);
      req[source] = parsed;
      next();
    } catch (err) {
      if (err instanceof ZodError || err.errors || err.issues) {
        const issues = err.errors || err.issues || [];
        const details = issues.map((e) => ({
          field: (e.path || []).join("."),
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
        return res.status(400).json({
          status: "fail",
          message: "Validation failed",
          details,
        });
      }
      next(err);
    }
  };
};
