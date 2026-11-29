import {
	leaderboardResponseSchema,
	tenantSummaryResponseSchema,
	timingSummaryResponseSchema,
	userStreaksResponseSchema,
	userSummaryResponseSchema,
	userTrendsResponseSchema,
	type DailyTrend,
	type LeaderboardItem,
	type TenantSummary,
	type TimingSummary,
	type UserStreak,
	type UserSummary
} from '$lib/schemas/analytics.schema';
import { gatewayFetch } from './client';

export async function getUserSummary(
	userId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<UserSummary> {
	const res = await gatewayFetch({
		path: `/api/v1/analytics/users/${encodeURIComponent(userId)}/summary`,
		accessToken,
		correlationId,
		schema: userSummaryResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function getUserStreaks(
	userId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<UserStreak[]> {
	const res = await gatewayFetch({
		path: `/api/v1/analytics/users/${encodeURIComponent(userId)}/streaks`,
		accessToken,
		correlationId,
		schema: userStreaksResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function getUserTrends(
	userId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<DailyTrend[]> {
	const res = await gatewayFetch({
		path: `/api/v1/analytics/users/${encodeURIComponent(userId)}/trends`,
		accessToken,
		correlationId,
		schema: userTrendsResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function getChallengeLeaderboard(
	challengeId: string,
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<LeaderboardItem[]> {
	const res = await gatewayFetch({
		path: `/api/v1/analytics/challenges/${encodeURIComponent(challengeId)}/leaderboard`,
		accessToken,
		correlationId,
		schema: leaderboardResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function getUserTiming(
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<TimingSummary> {
	const res = await gatewayFetch({
		path: '/api/v1/analytics/timing',
		accessToken,
		correlationId,
		schema: timingSummaryResponseSchema,
		fetchImpl
	});
	return res.data;
}

export async function getTenantSummary(
	accessToken: string,
	correlationId?: string,
	fetchImpl?: typeof fetch
): Promise<TenantSummary> {
	const res = await gatewayFetch({
		path: '/api/v1/analytics/tenant/summary',
		accessToken,
		correlationId,
		schema: tenantSummaryResponseSchema,
		fetchImpl
	});
	return res.data;
}
