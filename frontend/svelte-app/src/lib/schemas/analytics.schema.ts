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

export type UserSummary = z.infer<typeof userSummarySchema>;
export type UserStreak = z.infer<typeof userStreakSchema>;
export type DailyTrend = z.infer<typeof dailyTrendSchema>;
export type LeaderboardItem = z.infer<typeof leaderboardItemSchema>;
