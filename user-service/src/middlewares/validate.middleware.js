import { ZodError } from "zod";
import { logger, buildLogMeta } from "../utils/logger.js";
import AppError from "../utils/appError.js";

export const validate = (schema, source = "body") => {
  return async (req, res, next) => {
    try {
      const parsed = await schema.parseAsync(req[source]);
      req[source] = parsed;
      next();
    } catch (error) {

      if (error instanceof ZodError) {

        return next(
          new AppError(
            error.issues
              .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
              .join(", "),
            400,
            "VALIDATION_ERROR",
          ),
        );

      }
      next(error);
    }
  };
};
