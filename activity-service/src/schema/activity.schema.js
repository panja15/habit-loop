import { z } from "zod";

const timeOfDayRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const scheduleInputSchema = z.object({
  frequency: z.enum(["daily", "weekly", "custom"], {
    errorMap: () => ({
      message: "frequency must be one of: 'daily', 'weekly', 'custom'",
    }),
  }),
  daysOfWeek: z
    .array(
      z
        .number()
        .int()
        .min(0, "Day must be between 0 (Sunday) and 6 (Saturday)")
        .max(6, "Day must be between 0 (Sunday) and 6 (Saturday)"),
    )
    .optional()
    .nullable(),
  timeOfDay: z
    .string()
    .regex(timeOfDayRegex, "timeOfDay must be in HH:mm format (e.g., 08:30)")
    .optional()
    .nullable(),
  timezone: z.string().default("UTC"),
  startDate: z
    .string()
    .regex(dateRegex, "startDate must be in YYYY-MM-DD format"),
  endDate: z
    .string()
    .regex(dateRegex, "endDate must be in YYYY-MM-DD format")
    .optional()
    .nullable(),
});

export const createActivitySchema = z.object({
  name: z
    .string({ required_error: "Activity name is required" })
    .trim()
    .min(1, "Activity name cannot be empty")
    .max(255, "Activity name must be at most 255 characters"),
  description: z.string().trim().max(2000).optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),
  schedule: scheduleInputSchema.optional().nullable(),
});

export const updateActivitySchema = z
  .object({
    name: z.string().trim().min(1).max(255).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    category: z.string().trim().max(100).optional().nullable(),
    status: z.enum(["active", "archived"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const upsertScheduleSchema = scheduleInputSchema;

export const recordLogSchema = z.object({
  status: z.enum(["completed", "missed"], {
    errorMap: () => ({
      message: "Status must be either 'completed' or 'missed'",
    }),
  }),
  occurredAt: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), {
      message: "occurredAt must be a valid ISO 8601 date string",
    })
    .optional(),
  source: z.enum(["manual", "integration"]).default("manual"),
  externalEventId: z.string().trim().max(255).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

export const idParamSchema = z.object({
  id: z.string().uuid("Invalid activity ID format; must be a valid UUID"),
});

export const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["active", "archived", "all"]).default("active"),
  category: z.string().trim().optional(),
});

export const logQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["completed", "missed"]).optional(),
  source: z.enum(["manual", "integration"]).optional(),
});
