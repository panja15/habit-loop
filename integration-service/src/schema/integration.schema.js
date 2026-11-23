import { z } from "zod";

export const createIntegrationSchema = z.object({
  provider: z.enum(["mock", "strava", "fitbit", "apple_health", "google_fit"]),
  name: z.string().trim().min(1).max(255),
  metadata: z.record(z.any()).optional().default({}),
});

export const updateIntegrationSchema = z
  .object({
    status: z.enum(["active", "inactive", "revoked"]).optional(),
    name: z.string().trim().min(1).max(255).optional(),
    metadata: z.record(z.any()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update",
  });

export const integrationIdParamSchema = z.object({
  id: z.string().uuid("Integration ID must be a valid UUID"),
});

export const createLinkSchema = z.object({
  activityId: z.string().uuid("Activity ID must be a valid UUID"),
  externalAccountId: z.string().trim().min(1, "externalAccountId is required"),
  eventType: z.string().trim().min(1, "eventType is required"),
});

export const linkParamsSchema = z.object({
  id: z.string().uuid("Integration ID must be a valid UUID"),
  linkId: z.string().uuid("Link ID must be a valid UUID"),
});

export const listIntegrationsQuerySchema = z.object({
  status: z.enum(["active", "inactive", "revoked"]).optional(),
});
