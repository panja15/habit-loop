import { z } from "zod";

export const createChallengeSchema = z
  .object({
    title: z.string().min(1, "Title is required").max(255),
    description: z.string().max(2000).optional(),
    visibility: z.enum(["private", "public"]).default("private"),
    targetCount: z.number().int().positive("Target count must be a positive integer"),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be YYYY-MM-DD"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be YYYY-MM-DD"),
    timezone: z.string().min(1).default("UTC"),
  })
  .strict()
  .refine(
    (data) => {
      return new Date(data.endDate) >= new Date(data.startDate);
    },
    {
      message: "End date must be on or after start date",
      path: ["endDate"],
    }
  );

export const updateChallengeSchema = z
  .object({
    title: z.string().min(1).max(255).optional(),
    description: z.string().max(2000).optional(),
    visibility: z.enum(["private", "public"]).optional(),
    targetCount: z.number().int().positive().optional(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    timezone: z.string().min(1).optional(),
  })
  .strict();

export const createInviteSchema = z
  .object({
    invitedUserId: z.string().uuid("invitedUserId must be a valid UUID"),
    expiresAt: z.string().datetime().optional(),
  })
  .strict();

export const joinChallengeSchema = z
  .object({
    activityId: z.string().uuid("activityId must be a valid UUID"),
  })
  .strict();
