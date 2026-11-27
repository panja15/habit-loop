import { z } from 'zod';
import { scheduleSchema } from './activity.schema';

export const recommendationSchema = z.object({
	id: z.string(),
	activityId: z.string(),
	activityName: z.string().optional(),
	status: z.enum(['pending', 'applied', 'dismissed', 'expired']).or(z.string()).default('pending'),
	summary: z.string().optional(),
	rationale: z.string().optional(),
	evidence: z.record(z.unknown()).optional(),
	currentSchedule: scheduleSchema.nullable().optional(),
	proposedSchedule: scheduleSchema.nullable().optional(),
	confidence: z.number().optional(),
	createdAt: z.string().optional()
});

export const recommendationMetaSchema = z.object({
	stale: z.boolean().default(false),
	lastGeneratedAt: z.string().nullable().optional()
});

export const recommendationListResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(recommendationSchema),
	meta: recommendationMetaSchema.optional()
});

export const recommendationApplyResponseSchema = z.object({
	success: z.literal(true),
	message: z.string().optional(),
	data: z.object({
		recommendation: recommendationSchema,
		schedule: scheduleSchema.optional()
	})
});

export const recommendationDismissResponseSchema = z.object({
	success: z.literal(true),
	message: z.string().optional(),
	data: recommendationSchema
});

export type Recommendation = z.infer<typeof recommendationSchema>;
export type RecommendationMeta = z.infer<typeof recommendationMetaSchema>;
