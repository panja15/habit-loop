import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const recordActivityLogSchema = z.object({
  status: z.enum(["completed", "missed"], {
    errorMap: () => ({
      message: "Status must be either 'completed' or 'missed'",
    }),
  }),
  activityDate: z
    .string({ required_error: "activityDate is required" })
    .regex(dateRegex, "activityDate must be in YYYY-MM-DD format"),
  completedAt: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), {
      message: "completedAt must be a valid ISO 8601 date string",
    })
    .optional()
    .nullable(),
  source: z.enum(["manual", "wearable"]).default("manual"),
});

export const logHistoryQuerySchema = z.object({
  startDate: z
    .string()
    .regex(dateRegex, "startDate must be in YYYY-MM-DD format")
    .optional(),
  endDate: z
    .string()
    .regex(dateRegex, "endDate must be in YYYY-MM-DD format")
    .optional(),
  status: z.enum(["completed", "missed"]).optional(),
  source: z.enum(["manual", "wearable"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

