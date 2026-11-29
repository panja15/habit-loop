import { z } from 'zod';

export const userSummarySchema = z.object({
	totalCompleted: z.number().default(0),
	totalMissed: z.number().default(0),
	completionRate: z.number().default(0),
	activeStreaks: z.number().default(0)
});

export const userStreakSchema = z.object({
	activityId: z.string(),
	activityName: z.string().optional(),
	currentStreak: z.number().default(0),
	longestStreak: z.number().default(0),
	lastLoggedAt: z.string().nullable().optional()
});

export const dailyTrendSchema = z.object({
	date: z.string(),
	completedCount: z.number().default(0),
	missedCount: z.number().default(0)
});

export const leaderboardItemSchema = z.object({
	userId: z.string(),
	completedCount: z.number().default(0),
	rank: z.number().optional()
});

export const userSummaryResponseSchema = z.object({
	success: z.literal(true),
	data: userSummarySchema
});

export const userStreaksResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(userStreakSchema)
});

export const userTrendsResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(dailyTrendSchema)
});

export const leaderboardResponseSchema = z.object({
	success: z.literal(true),
	data: z.array(leaderboardItemSchema)
});

export const timingSummarySchema = z.object({
	activityId: z.string().optional(),
	totalCompleted: z.number().default(0),
	byHour: z.record(z.string(), z.number()).default({}),
	byWeekday: z.record(z.string(), z.number()).default({}),
	topHours: z
		.array(z.object({ hour: z.number(), completed: z.number() }))
		.default([]),
	topWeekdays: z
		.array(z.object({ weekday: z.number(), completed: z.number() }))
		.default([])
});

export const tenantSummarySchema = z.object({
	totalCompleted: z.number().default(0),
	totalMissed: z.number().default(0),
	completionRate: z.number().default(0),
	activeDays: z.number().default(0),
	trends: z.array(dailyTrendSchema).default([])
});

export const timingSummaryResponseSchema = z.object({
	success: z.literal(true),
	data: timingSummarySchema
});

export const tenantSummaryResponseSchema = z.object({
	success: z.literal(true),
	data: tenantSummarySchema
});

export type UserSummary = z.infer<typeof userSummarySchema>;
export type UserStreak = z.infer<typeof userStreakSchema>;
export type DailyTrend = z.infer<typeof dailyTrendSchema>;
export type LeaderboardItem = z.infer<typeof leaderboardItemSchema>;
export type TimingSummary = z.infer<typeof timingSummarySchema>;
export type TenantSummary = z.infer<typeof tenantSummarySchema>;
