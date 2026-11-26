import type { Request, Response, NextFunction } from "express";
import { ZodError, type ZodSchema } from "zod";
import AppError from "../utils/appError.js";

export type RequestSource = "body" | "query" | "params";

export const validate = <T>(schema: ZodSchema<T>, source: RequestSource = "body") => {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawValue: unknown = req[source];
      const parsed = await schema.parseAsync(rawValue);
      if (source === "body") {
        req.body = parsed;
      } else if (source === "params") {
        req.params = parsed as Record<string, string>;
      } else {
        Object.defineProperty(req, "query", {
          value: parsed,
          writable: true,
          enumerable: true,
          configurable: true,
        });
      }
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const message = error.issues
          .map((issue) => {
            const path = issue.path.join(".");
            return path ? `${path}: ${issue.message}` : issue.message;
          })
          .join(", ");
        next(new AppError(message, 400, "VALIDATION_ERROR", error.flatten()));
        return;
      }
      next(error);
    }
  };
};
