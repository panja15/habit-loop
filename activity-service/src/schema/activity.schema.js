import { z } from "zod";
import { scheduleInputSchema } from "./activity-schedule.schema.js";

export const createActivitySchema = z
  .object({
    name: z
      .string({ required_error: "Name is required" })
      .trim()
      .min(1, "Name cannot be empty")
      .max(120, "Name must not exceed 120 characters"),
    description: z
      .string()
      .max(2000, "Description must not exceed 2000 characters")
      .optional()
      .nullable(),
    category: z
      .string()
      .max(60, "Category must not exceed 60 characters")
      .optional()
      .nullable(),
    schedule: scheduleInputSchema.optional().nullable(),
  })
  .strict("Unexpected field in request body");

export const updateActivitySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name cannot be empty")
      .max(120, "Name must not exceed 120 characters")
      .optional(),
    description: z
      .string()
      .max(2000, "Description must not exceed 2000 characters")
      .optional()
      .nullable(),
    category: z
      .string()
      .max(60, "Category must not exceed 60 characters")
      .optional()
      .nullable(),
  })
  .strict("Unexpected field in request body")
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.category !== undefined,
    {
      message: "At least one field (name, description, or category) must be provided for update",
    },
  );

export const activityIdParamSchema = z
  .object({
    id: z.string().uuid("Invalid activity ID format"),
  })
  .strict("Unexpected route parameter");

export const listActivitiesQuerySchema = z
  .object({
    page: z
      .string()
      .optional()
      .transform((val) => (val ? parseInt(val, 10) : 1))
      .refine((val) => !isNaN(val) && val >= 1, "Page must be an integer >= 1"),
    limit: z
      .string()
      .optional()
      .transform((val) => (val ? parseInt(val, 10) : 20))
      .refine(
        (val) => !isNaN(val) && val >= 1 && val <= 100,
        "Limit must be an integer between 1 and 100",
      ),
    status: z.enum(["active", "archived"]).optional(),
  })
  .strict("Unexpected query parameter");
