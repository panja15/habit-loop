import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getUserStreaks, getUserSummary, getUserTrends } from '$lib/server/api/analytics';
import type { DailyTrend } from '$lib/schemas/analytics.schema';

function aggregateWeeklyTrends(trends: DailyTrend[]): Array<{ week: string; completed: number; missed: number }> {
	const buckets = new Map<string, { completed: number; missed: number }>();
	for (const point of trends) {
		const date = new Date(point.date);
		if (Number.isNaN(date.getTime())) continue;
		const day = date.getUTCDay();
		const diffToMonday = (day + 6) % 7;
		const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - diffToMonday));
		const weekKey = monday.toISOString().slice(0, 10);
		const existing = buckets.get(weekKey) ?? { completed: 0, missed: 0 };
		existing.completed += point.completedCount;
		existing.missed += point.missedCount;
		buckets.set(weekKey, existing);
	}
	return [...buckets.entries()]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([week, counts]) => ({ week, ...counts }));
}

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.session?.tenantId) {
		throw redirect(303, '/login');
	}
	const granularity = url.searchParams.get('granularity') === 'week' ? 'week' : 'day';

	const [summaryRes, streaksRes, trendsRes] = await Promise.allSettled([
		getUserSummary(locals.session.userId, locals.session.accessToken, locals.correlationId),
		getUserStreaks(locals.session.userId, locals.session.accessToken, locals.correlationId),
		getUserTrends(locals.session.userId, locals.session.accessToken, locals.correlationId)
	]);

	const summary =
		summaryRes.status === 'fulfilled'
			? summaryRes.value
			: { totalCompleted: 0, totalMissed: 0, completionRate: 0, activeStreaks: 0 };
	const streaks = streaksRes.status === 'fulfilled' ? streaksRes.value : [];
	const dailyTrends = trendsRes.status === 'fulfilled' ? trendsRes.value : [];
	const weeklyTrends = aggregateWeeklyTrends(dailyTrends);

	return {
		granularity,
		summary,
		streaks,
		dailyTrends,
		weeklyTrends
	};
};
