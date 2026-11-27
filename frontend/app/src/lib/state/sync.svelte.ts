import type { DashboardPayload } from '../../routes/api/dashboard/+server';

export type SyncStatus = 'idle' | 'syncing' | 'error';

export class DashboardSyncState {
	data = $state<DashboardPayload>();
	syncStatus = $state<SyncStatus>('idle');
	lastError = $state<string | null>(null);
	ariaAnnouncement = $state<string>('');

	private timer: ReturnType<typeof setTimeout> | null = null;
	private backoffMs = 15_000;
	private fastTicksRemaining = 0;
	private disposed = false;

	constructor(initial: DashboardPayload) {
		this.data = initial;
	}

	start(fetcher: typeof fetch = fetch): () => void {
		if (typeof document === 'undefined') {
			return () => {};
		}

		const onVisibility = () => {
			if (!document.hidden) {
				this.backoffMs = 15_000;
				void this.refresh(fetcher);
			} else {
				this.clearTimer();
			}
		};

		document.addEventListener('visibilitychange', onVisibility);
		this.scheduleNext(15_000, fetcher);

		return () => {
			this.disposed = true;
			this.clearTimer();
			document.removeEventListener('visibilitychange', onVisibility);
		};
	}

	private clearTimer(): void {
		if (this.timer !== null) {
			clearTimeout(this.timer);
			this.timer = null;
		}
	}

	private scheduleNext(delayMs: number, fetcher: typeof fetch): void {
		this.clearTimer();
		if (this.disposed) return;
		if (typeof document !== 'undefined' && document.hidden) return;
		this.timer = setTimeout(() => {
			void this.refresh(fetcher);
		}, delayMs);
	}

	optimisticLog(activityId: string, status: 'completed' | 'missed'): void {
		if (!this.data) return;
		const activity = this.data.activities.find((a) => a.id === activityId);
		const nowIso = new Date().toISOString();
		const nextSummary = {
			...this.data.summary,
			totalCompleted:
				status === 'completed'
					? this.data.summary.totalCompleted + 1
					: this.data.summary.totalCompleted,
			totalMissed:
				status === 'missed' ? this.data.summary.totalMissed + 1 : this.data.summary.totalMissed
		};
		this.data = {
			...this.data,
			summary: nextSummary,
			recentLogs: [
				{
					id: `optimistic-${Date.now()}`,
					activityId,
					activityName: activity?.name ?? 'Activity',
					status,
					occurredAt: nowIso
				},
				...this.data.recentLogs
			].slice(0, 10)
		};
		this.syncStatus = 'syncing';
		this.ariaAnnouncement = `Logged ${status} for ${activity?.name ?? 'activity'}, syncing analytics.`;
	}

	triggerFastSync(fetcher: typeof fetch = fetch): void {
		this.fastTicksRemaining = 6;
		this.scheduleNext(1_500, fetcher);
	}

	async refresh(fetcher: typeof fetch = fetch): Promise<void> {
		if (this.disposed) return;
		this.syncStatus = 'syncing';
		try {
			const res = await fetcher('/api/dashboard', { headers: { Accept: 'application/json' } });
			if (!res.ok) {
				throw new Error(`Sync failed (${res.status})`);
			}
			const payload = (await res.json()) as DashboardPayload;
			this.data = payload;
			this.syncStatus = 'idle';
			this.lastError = null;
			this.backoffMs = 15_000;
			this.ariaAnnouncement = 'Dashboard synced.';
		} catch (err) {
			this.syncStatus = 'error';
			this.lastError = err instanceof Error ? err.message : 'Sync failed';
			this.backoffMs = Math.min(this.backoffMs * 2, 120_000);
		} finally {
			if (this.fastTicksRemaining > 0) {
				this.fastTicksRemaining -= 1;
				this.scheduleNext(1_500, fetcher);
			} else {
				this.scheduleNext(this.backoffMs, fetcher);
			}
		}
	}
}
