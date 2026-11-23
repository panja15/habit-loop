import { logger, buildLogMeta } from "../utils/logger.js";

export const validate = (schema, source = "body") => {
  return async (req, res, next) => {
    let parsed;
    try {
      parsed = await schema.parseAsync(req[source]);
    } catch (error) {
      const errorMessage =
        error.errors?.[0]?.message || "Validation failed";
      const details =
        error.errors?.map((err) => ({
          field: err.path.join("."),
          message: err.message,
        })) || [];

      logger.warn({
        ...buildLogMeta(req),
        statusCode: 400,
        message: `Request validation failed on ${req.method} ${req.originalUrl || req.url}: ${errorMessage}`,
        details,
      });

      return res.status(400).json({
        success: false,
        message: errorMessage,
        errors: details,
      });
    }

    try {
      if (source === "body") {
        req.body = parsed;
      } else if (source === "query" || source === "params") {
        Object.defineProperty(req, source, {
          value: parsed,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      } else {
        req[source] = parsed;
      }
      next();
    } catch (assignError) {
      next(assignError);
    }
  };
};
