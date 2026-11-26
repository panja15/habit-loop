import { z } from "zod";
import {
  RECOMMENDATION_STATUSES,
} from "../models/recommendation.model.js";

export const recommendationIdParamSchema = z
  .object({
    id: z.string().uuid("Invalid recommendation ID format"),
  })
  .strict("Unexpected route parameter");

export const listRecommendationsQuerySchema = z
  .object({
    status: z.enum(RECOMMENDATION_STATUSES).optional().default("pending"),
    activityId: z.string().uuid("Invalid activityId format").optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  })
  .strict("Unexpected query parameter");

export const refreshRecommendationsBodySchema = z
  .object({
    activityId: z.string().uuid("Invalid activityId format").optional(),
  })
  .strict("Unexpected field in request body")
  .default({});

export const activityLoggedEventSchema = z
  .object({
    eventId: z.string().uuid(),
    eventType: z.literal("ActivityLogged"),
    schemaVersion: z.string().min(1),
    tenantId: z.string().uuid(),
    userId: z.string().uuid(),
    activityId: z.string().uuid(),
    logId: z.string().uuid(),
    status: z.enum(["completed", "missed"]),
    occurredAt: z.string().datetime({ offset: true }),
    source: z.enum(["manual", "integration"]),
  })
  .passthrough();

export type ListRecommendationsQuery = z.infer<typeof listRecommendationsQuerySchema>;
export type RefreshRecommendationsBody = z.infer<typeof refreshRecommendationsBodySchema>;
export type ActivityLoggedEvent = z.infer<typeof activityLoggedEventSchema>;
