import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listActivities, listActivityLogs } from '$lib/server/api/activities';
import { getUserStreaks, getUserSummary, getUserTrends } from '$lib/server/api/analytics';
import type { Activity, ActivityLog } from '$lib/schemas/activity.schema';
import type { DailyTrend, UserStreak, UserSummary } from '$lib/schemas/analytics.schema';

export interface DashboardRecentLog extends ActivityLog {
	activityName: string;
}

export interface DashboardPayload {
	summary: UserSummary;
	streaks: UserStreak[];
	trends: DailyTrend[];
	activities: Activity[];
	recentLogs: DashboardRecentLog[];
	syncedAt: string;
	degraded: string[];
}

export async function loadDashboardData(opts: {
	userId: string;
	accessToken: string;
	correlationId?: string;
}): Promise<DashboardPayload> {
	const degraded: string[] = [];

	const [activitiesRes, summaryRes, streaksRes, trendsRes] = await Promise.allSettled([
		listActivities(opts.accessToken, { status: 'active', limit: 20 }, opts.correlationId),
		getUserSummary(opts.userId, opts.accessToken, opts.correlationId),
		getUserStreaks(opts.userId, opts.accessToken, opts.correlationId),
		getUserTrends(opts.userId, opts.accessToken, opts.correlationId)
	]);

	const activities = activitiesRes.status === 'fulfilled' ? activitiesRes.value.items : [];
	if (activitiesRes.status === 'rejected') degraded.push('activities');

	const summary: UserSummary =
		summaryRes.status === 'fulfilled'
			? summaryRes.value
			: { totalCompleted: 0, totalMissed: 0, completionRate: 0, activeStreaks: 0 };
	if (summaryRes.status === 'rejected') degraded.push('summary');

	const streaks = streaksRes.status === 'fulfilled' ? streaksRes.value : [];
	if (streaksRes.status === 'rejected') degraded.push('streaks');

	const trends = trendsRes.status === 'fulfilled' ? trendsRes.value : [];
	if (trendsRes.status === 'rejected') degraded.push('trends');

	// Gap workaround: fan out logs across top 5 active activities in parallel
	const topActivities = activities.slice(0, 5);
	const logSettled = await Promise.allSettled(
		topActivities.map(async (activity) => {
			const logsRes = await listActivityLogs(
				activity.id,
				opts.accessToken,
				{ limit: 5 },
				opts.correlationId
			);
			return logsRes.items.map((log) => ({
				...log,
				activityId: log.activityId ?? activity.id,
				activityName: activity.name
			}));
		})
	);

	const recentLogs: DashboardRecentLog[] = logSettled
		.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
		.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
		.slice(0, 10);

	return {
		summary,
		streaks,
		trends,
		activities,
		recentLogs,
		syncedAt: new Date().toISOString(),
		degraded
	};
}

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.session?.tenantId) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}
	const payload = await loadDashboardData({
		userId: locals.session.userId,
		accessToken: locals.session.accessToken,
		correlationId: locals.correlationId
	});
	return json(payload);
};
