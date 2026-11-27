import { z } from 'zod';

export const providerSchema = z.enum(['mock', 'strava', 'fitbit', 'apple_health', 'google_fit']);

export const integrationSchema = z.object({
	id: z.string(),
	provider: providerSchema.or(z.string()),
	name: z.string(),
	status: z.enum(['active', 'inactive', 'revoked']).or(z.string()).default('active'),
	metadata: z.record(z.unknown()).optional(),
	createdAt: z.string().optional(),
	updatedAt: z.string().optional()
});

export const integrationWithSecretSchema = integrationSchema.extend({
	secret: z.string().optional(),
	webhookSecret: z.string().optional()
});

export const integrationLinkSchema = z.object({
	id: z.string(),
	activityId: z.string(),
	externalAccountId: z.string(),
	eventType: z.string(),
	createdAt: z.string().optional()
});

export const integrationEventSchema = z.object({
	id: z.string(),
	eventType: z.string().optional(),
	status: z.string().optional(),
	receivedAt: z.string().optional(),
	createdAt: z.string().optional()
});

export const integrationListResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(integrationSchema)
});

export const integrationDetailResponseSchema = z.object({
	success: z.literal(true),
	data: integrationSchema
});

export const integrationCreateResponseSchema = z.object({
	success: z.literal(true),
	data: integrationWithSecretSchema
});

export const rotateSecretResponseSchema = z.object({
	success: z.literal(true),
	data: z.object({
		secret: z.string()
	})
});

export const integrationLinksResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(integrationLinkSchema)
});

export const integrationLinkCreateResponseSchema = z.object({
	success: z.literal(true),
	data: integrationLinkSchema
});

export const integrationEventsResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(integrationEventSchema)
});

export const createIntegrationInputSchema = z.object({
	provider: providerSchema,
	name: z.string().trim().min(1, 'Name is required').max(100)
});

export const createIntegrationLinkInputSchema = z.object({
	activityId: z.string().uuid('Select a valid activity'),
	externalAccountId: z.string().trim().min(1, 'External account ID is required'),
	eventType: z.string().trim().min(1, 'Event type is required')
});

export type IntegrationProvider = z.infer<typeof providerSchema>;
export type Integration = z.infer<typeof integrationSchema>;
export type IntegrationWithSecret = z.infer<typeof integrationWithSecretSchema>;
export type IntegrationLink = z.infer<typeof integrationLinkSchema>;
export type IntegrationEvent = z.infer<typeof integrationEventSchema>;
export type CreateIntegrationInput = z.infer<typeof createIntegrationInputSchema>;
export type CreateIntegrationLinkInput = z.infer<typeof createIntegrationLinkInputSchema>;
