import { z } from "zod";

const isValidTimezone = (tz) => {
  if (!tz) return true;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const scheduleInputSchema = z
  .object({
    frequency: z.enum(["daily", "weekly", "custom"], {
      required_error: "Frequency is required",
    }),
    daysOfWeek: z
      .array(
        z.number().int().min(1, "Weekday must be between 1 and 7").max(7, "Weekday must be between 1 and 7"),
      )
      .nullable()
      .optional(),
    timeOfDay: z
      .string()
      .regex(/^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/, "timeOfDay must be in 24-hour HH:mm format")
      .nullable()
      .optional(),
    timezone: z
      .string()
      .refine(isValidTimezone, "Invalid IANA timezone name")
      .nullable()
      .optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be in YYYY-MM-DD format"),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be in YYYY-MM-DD format")
      .nullable()
      .optional(),
  })
  .strict("Unexpected field in schedule object")
  .superRefine((val, ctx) => {
    // 1. daysOfWeek validation
    if (val.frequency === "daily") {
      if (val.daysOfWeek && val.daysOfWeek.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "daysOfWeek must be omitted or null when frequency is daily",
          path: ["daysOfWeek"],
        });
      }
    } else if (val.frequency === "weekly" || val.frequency === "custom") {
      if (!val.daysOfWeek || val.daysOfWeek.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `daysOfWeek is required and cannot be empty for ${val.frequency} frequency`,
          path: ["daysOfWeek"],
        });
      } else {
        const unique = new Set(val.daysOfWeek);
        if (unique.size !== val.daysOfWeek.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "daysOfWeek cannot contain duplicate weekdays",
            path: ["daysOfWeek"],
          });
        }
      }
    }

    // 2. timezone validation when timeOfDay is set
    if (val.timeOfDay && !val.timezone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "timezone is required when timeOfDay is specified",
        path: ["timezone"],
      });
    }

    // 3. date ordering
    if (val.startDate && val.endDate) {
      if (val.endDate < val.startDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "endDate must be on or after startDate",
          path: ["endDate"],
        });
      }
    }
  });

export const upsertScheduleSchema = scheduleInputSchema;

export const scheduleParamsSchema = z
  .object({
    id: z.string().uuid("Invalid activity ID format"),
  })
  .strict();
