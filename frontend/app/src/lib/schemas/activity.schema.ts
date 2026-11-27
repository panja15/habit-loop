import { z } from 'zod';

export const paginationSchema = z.object({
	total: z.number(),
	page: z.number(),
	limit: z.number(),
	totalPages: z.number()
});

export const scheduleSchema = z.object({
	id: z.string().optional(),
	frequency: z.enum(['daily', 'weekly', 'custom']).or(z.string()),
	daysOfWeek: z.array(z.number().int().min(0).max(6)).nullable().optional(),
	timeOfDay: z.string().nullable().optional(),
	timezone: z.string().nullable().optional(),
	startDate: z.string(),
	endDate: z.string().nullable().optional()
});

export const activitySchema = z.object({
	id: z.string(),
	name: z.string(),
	description: z.string().nullable().optional(),
	category: z.string().nullable().optional(),
	status: z.enum(['active', 'archived']).or(z.string()).default('active'),
	schedule: scheduleSchema.nullable().optional(),
	createdAt: z.string().optional(),
	updatedAt: z.string().optional()
});

export const activityLogSchema = z.object({
	id: z.string(),
	activityId: z.string().optional(),
	status: z.enum(['completed', 'missed']),
	occurredAt: z.string(),
	notes: z.string().nullable().optional(),
	source: z.string().optional(),
	createdAt: z.string().optional()
});

export const activityListResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(activitySchema),
	pagination: paginationSchema.optional()
});

export const activityDetailResponseSchema = z.object({
	success: z.literal(true),
	data: activitySchema
});

export const activityMutationResponseSchema = z.object({
	success: z.literal(true),
	message: z.string().optional(),
	data: activitySchema
});

export const scheduleMutationResponseSchema = z.object({
	success: z.literal(true),
	message: z.string().optional(),
	data: scheduleSchema
});

export const activityLogListResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(activityLogSchema),
	pagination: paginationSchema.optional()
});

export const activityLogCreateResponseSchema = z.object({
	success: z.literal(true),
	message: z.string().optional(),
	data: activityLogSchema
});

export const createActivityInputSchema = z.object({
	name: z.string().trim().min(1, 'Name is required').max(120),
	description: z.string().trim().max(500).optional(),
	category: z.string().trim().max(60).optional(),
	schedule: scheduleSchema.omit({ id: true }).optional()
});

export const updateScheduleInputSchema = z.object({
	frequency: z.enum(['daily', 'weekly', 'custom']),
	daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
	timeOfDay: z.string().trim().optional(),
	timezone: z.string().trim().optional(),
	startDate: z.string().min(1, 'Start date is required'),
	endDate: z.string().nullable().optional()
});

export const createLogInputSchema = z.object({
	status: z.enum(['completed', 'missed']),
	occurredAt: z.string().min(1),
	notes: z.string().trim().max(500).optional()
});

export type Activity = z.infer<typeof activitySchema>;
export type ActivitySchedule = z.infer<typeof scheduleSchema>;
export type ActivityLog = z.infer<typeof activityLogSchema>;
export type Pagination = z.infer<typeof paginationSchema>;
export type CreateActivityInput = z.infer<typeof createActivityInputSchema>;
export type UpdateScheduleInput = z.infer<typeof updateScheduleInputSchema>;
export type CreateLogInput = z.infer<typeof createLogInputSchema>;
