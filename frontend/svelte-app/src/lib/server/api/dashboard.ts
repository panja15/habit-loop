import { listActivities, listActivityLogs } from '$lib/server/api/activities';
import { getUserStreaks, getUserSummary, getUserTrends } from '$lib/server/api/analytics';
import { listChallenges } from '$lib/server/api/challenges';
import { listIntegrations } from '$lib/server/api/integrations';
import type { Activity, ActivityLog } from '$lib/schemas/activity.schema';
import type { DailyTrend, UserStreak, UserSummary } from '$lib/schemas/analytics.schema';

export interface DashboardRecentLog extends ActivityLog {
	activityName: string;
}

export interface DashboardChecklist {
	hasHabit: boolean;
	hasLog: boolean;
	hasIntegration: boolean;
	hasChallenge: boolean;
}

export interface DashboardPayload {
	summary: UserSummary;
	streaks: UserStreak[];
	trends: DailyTrend[];
	activities: Activity[];
	recentLogs: DashboardRecentLog[];
	activitySparklines?: Record<string, number[]>;
	checklist?: DashboardChecklist;
	syncedAt: string;
	degraded: string[];
}

export async function loadDashboardData(opts: {
	userId: string;
	accessToken: string;
	correlationId?: string;
}): Promise<DashboardPayload> {
	const degraded: string[] = [];

	const [activitiesRes, summaryRes, streaksRes, trendsRes, integrationsRes, challengesRes] =
		await Promise.allSettled([
			listActivities(opts.accessToken, { status: 'active', limit: 20 }, opts.correlationId),
			getUserSummary(opts.userId, opts.accessToken, opts.correlationId),
			getUserStreaks(opts.userId, opts.accessToken, opts.correlationId),
			getUserTrends(opts.userId, opts.accessToken, opts.correlationId),
			listIntegrations(opts.accessToken, undefined, opts.correlationId),
			listChallenges(opts.accessToken, opts.correlationId)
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
				{ limit: 14 },
				opts.correlationId
			);
			return logsRes.items.map((log) => ({
				...log,
				activityId: log.activityId ?? activity.id,
				activityName: activity.name
			}));
		})
	);

	const allFetchedLogs = logSettled.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));

	const last7Dates: string[] = [];
	for (let i = 6; i >= 0; i--) {
		last7Dates.push(new Date(Date.now() - i * 86400000).toISOString().slice(0, 10));
	}
	const activitySparklines: Record<string, number[]> = {};
	for (const activity of topActivities) {
		const completedDays = new Set(
			allFetchedLogs
				.filter((l) => l.activityId === activity.id && l.status === 'completed')
				.map((l) => l.occurredAt.slice(0, 10))
		);
		activitySparklines[activity.id] = last7Dates.map((d) => (completedDays.has(d) ? 1 : 0));
	}

	const recentLogs: DashboardRecentLog[] = allFetchedLogs
		.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
		.slice(0, 10);

	const integrations = integrationsRes.status === 'fulfilled' ? integrationsRes.value : [];
	const challenges = challengesRes.status === 'fulfilled' ? challengesRes.value : [];
	const checklist: DashboardChecklist = {
		hasHabit: activities.length > 0,
		hasLog: recentLogs.length > 0 || summary.totalCompleted > 0,
		hasIntegration: integrations.length > 0,
		hasChallenge: challenges.some((c) => c.isJoined) || challenges.length > 0
	};

	return {
		summary,
		streaks,
		trends,
		activities,
		recentLogs,
		activitySparklines,
		checklist,
		syncedAt: new Date().toISOString(),
		degraded
	};
}
