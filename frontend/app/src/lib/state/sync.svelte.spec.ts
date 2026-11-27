import { describe, expect, it, vi } from 'vitest';
import { DashboardSyncState } from './sync.svelte';
import type { DashboardPayload } from '../../routes/api/dashboard/+server';

const sampleDashboard: DashboardPayload = {
	summary: { totalCompleted: 5, totalMissed: 1, completionRate: 0.83, activeStreaks: 1 },
	streaks: [{ activityId: 'act-1', currentStreak: 3, longestStreak: 5 }],
	trends: [{ date: '2026-11-26', completedCount: 2, missedCount: 0 }],
	activities: [{ id: 'act-1', name: 'Morning Run', status: 'active' }],
	recentLogs: [],
	syncedAt: '2026-11-27T00:00:00.000Z',
	degraded: []
};

describe('DashboardSyncState', () => {
	it('applies optimistic completion updates and syncs via /api/dashboard', async () => {
		const sync = new DashboardSyncState(sampleDashboard);
		sync.optimisticLog('act-1', 'completed');

		expect(sync.data?.summary.totalCompleted).toBe(6);
		expect(sync.data?.recentLogs[0]?.activityName).toBe('Morning Run');
		expect(sync.syncStatus).toBe('syncing');

		const fetchMock = vi.fn<typeof fetch>(async () => {
			return new Response(
				JSON.stringify({
					...sampleDashboard,
					summary: { ...sampleDashboard.summary, totalCompleted: 6 }
				}),
				{ status: 200, headers: { 'content-type': 'application/json' } }
			);
		});

		await sync.refresh(fetchMock);
		expect(sync.syncStatus).toBe('idle');
		expect(sync.data?.summary.totalCompleted).toBe(6);
	});
});
