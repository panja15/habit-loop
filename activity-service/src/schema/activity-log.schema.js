import { z } from "zod";

const isNotTooFarInFuture = (val) => {
  const date = new Date(val);
  if (isNaN(date.getTime())) return false;
  // Not more than 5 minutes in the future
  const maxFuture = Date.now() + 5 * 60 * 1000;
  return date.getTime() <= maxFuture;
};

export const recordManualLogSchema = z
  .object({
    status: z.enum(["completed", "missed"], {
      required_error: "Status is required (completed or missed)",
    }),
    occurredAt: z
      .string({ required_error: "occurredAt timestamp is required" })
      .refine((val) => !isNaN(new Date(val).getTime()), "occurredAt must be a valid ISO 8601 timestamp")
      .refine(isNotTooFarInFuture, "occurredAt timestamp cannot be more than 5 minutes in the future"),
    notes: z
      .string()
      .max(1000, "Notes must not exceed 1000 characters")
      .optional()
      .nullable(),
    source: z
      .string()
      .optional()
      .refine((val) => val === undefined || val === "manual", {
        message: "Source cannot be set to integration on this endpoint",
      }),
  })
  .strict("Unexpected field in request body");

export const recordInternalLogSchema = z
  .object({
    tenantId: z.string().uuid("Invalid tenant ID format"),
    userId: z.string().uuid("Invalid user ID format"),
    activityId: z.string().uuid("Invalid activity ID format"),
    status: z.enum(["completed", "missed"], {
      required_error: "Status is required",
    }),
    occurredAt: z
      .string({ required_error: "occurredAt timestamp is required" })
      .refine((val) => !isNaN(new Date(val).getTime()), "occurredAt must be a valid ISO 8601 timestamp")
      .refine(isNotTooFarInFuture, "occurredAt timestamp cannot be more than 5 minutes in the future"),
    source: z.literal("integration", {
      required_error: "source must be 'integration'",
    }),
    externalEventId: z
      .string({ required_error: "externalEventId is required for integration logs" })
      .min(1, "externalEventId cannot be empty")
      .max(200, "externalEventId must not exceed 200 characters"),
    notes: z
      .string()
      .max(1000, "Notes must not exceed 1000 characters")
      .optional()
      .nullable(),
  })
  .strict("Unexpected field in request body");

export const logHistoryQuerySchema = z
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
    status: z.enum(["completed", "missed"]).optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
  })
  .strict("Unexpected query parameter");
