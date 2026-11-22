import { z } from "zod";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

export const createScheduleSchema = z
  .object({
    frequency: z.enum(["daily", "weekly", "custom"], {
      errorMap: () => ({
        message: "Frequency must be 'daily', 'weekly', or 'custom'",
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
    startDate: z
      .string({ required_error: "startDate is required" })
      .regex(dateRegex, "startDate must be in YYYY-MM-DD format"),
    endDate: z
      .string()
      .regex(dateRegex, "endDate must be in YYYY-MM-DD format")
      .optional()
      .nullable(),
    reminderTime: z
      .string()
      .regex(timeRegex, "reminderTime must be in HH:mm or HH:mm:ss format")
      .optional()
      .nullable(),
  })
  .refine(
    (data) => {
      if (data.frequency === "weekly" || data.frequency === "custom") {
        return Array.isArray(data.daysOfWeek) && data.daysOfWeek.length > 0;
      }
      return true;
    },
    {
      message: "daysOfWeek is required for weekly and custom schedules",
      path: ["daysOfWeek"],
    },
  )
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return new Date(data.endDate) >= new Date(data.startDate);
      }
      return true;
    },
    {
      message: "endDate cannot be before startDate",
      path: ["endDate"],
    },
  );

export const updateScheduleSchema = z
  .object({
    frequency: z.enum(["daily", "weekly", "custom"]).optional(),
    daysOfWeek: z
      .array(
        z
          .number()
          .int()
          .min(0, "Day must be between 0 and 6")
          .max(6, "Day must be between 0 and 6"),
      )
      .optional()
      .nullable(),
    startDate: z
      .string()
      .regex(dateRegex, "startDate must be in YYYY-MM-DD format")
      .optional(),
    endDate: z
      .string()
      .regex(dateRegex, "endDate must be in YYYY-MM-DD format")
      .optional()
      .nullable(),
    reminderTime: z
      .string()
      .regex(timeRegex, "reminderTime must be in HH:mm or HH:mm:ss format")
      .optional()
      .nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const scheduleParamsSchema = z
  .object({
    id: z.string().uuid("Invalid habit ID; must be a valid UUID"),
    scheduleId: z.string().uuid("Invalid schedule ID; must be a valid UUID").optional(),
  })
  .strict("Unexpected route parameter");

export const scheduleIdParamSchema = z
  .object({
    id: z.string().uuid("Invalid habit ID; must be a valid UUID"),
    scheduleId: z.string().uuid("Invalid schedule ID; must be a valid UUID"),
  })
  .strict("Unexpected route parameter");

