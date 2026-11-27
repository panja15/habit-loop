<script lang="ts">
	import { enhance } from '$app/forms';
	import { browser } from '$app/environment';
	import { untrack } from 'svelte';
	import type { ActionData, PageData } from './$types';
	import DailyLoopRing from '$lib/components/DailyLoopRing.svelte';
	import { DashboardSyncState } from '$lib/state/sync.svelte';
	import { getToastState } from '$lib/state/toast.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const toast = getToastState();
	const sync = new DashboardSyncState(untrack(() => data.dashboard));

	let logFormEl = $state<HTMLFormElement | null>(null);
	let pendingActivityId = $state('');
	let pendingStatus = $state<'completed' | 'missed'>('completed');

	$effect(() => {
		if (!browser) return;
		return sync.start();
	});

	$effect(() => {
		if (form?.error) {
			toast.push('error', form.error);
		}
	});

	const dashboard = $derived(sync.data ?? data.dashboard);

	const streakMap = $derived(
		new Map(dashboard.streaks.map((s) => [s.activityId, s.currentStreak]))
	);

	const chartLabels = $derived(dashboard.trends.slice(-7).map((t) => t.date));
	const chartSeries = $derived([
		{
			name: 'Completed (UTC)',
			values: dashboard.trends.slice(-7).map((t) => t.completedCount)
		}
	]);

	function handleActivityLog(activityId: string, event: Event): void {
		const customEvent = event as CustomEvent<{
			status?: 'completed' | 'missed';
		}>;
		const status = customEvent.detail?.status ?? 'completed';
		pendingActivityId = activityId;
		pendingStatus = status;
		sync.optimisticLog(activityId, status);
		queueMicrotask(() => {
			logFormEl?.requestSubmit();
		});
	}
</script>

<section class="dashboard-header">
	<div>
		<h1>Dashboard</h1>
		<p class="sync-meta">
			Sync status:
			<strong>
				{sync.syncStatus === 'syncing'
					? 'Syncing...'
					: sync.syncStatus === 'error'
						? 'Retrying'
						: 'Up to date'}
			</strong>
			<span class="tnum">· Last synced {dashboard.syncedAt.slice(0, 19).replace('T', ' ')} UTC</span>
		</p>
	</div>
	<div class="header-actions">
		<a class="btn btn-primary" href="/activities/new">Add habit</a>
		<button type="button" class="btn btn-outline" onclick={() => void sync.refresh()}>
			Sync now
		</button>
	</div>
</section>

<div class="sr-only" aria-live="polite">{sync.ariaAnnouncement}</div>

{#if dashboard.degraded.length > 0}
	<div class="alert alert-warn" role="status">
		Analytics data is temporarily unavailable ({dashboard.degraded.join(', ')}). Habit logging still works normally.
	</div>
{/if}

<DailyLoopRing
	completed={dashboard.summary.totalCompleted}
	missed={dashboard.summary.totalMissed}
	activeStreaks={dashboard.summary.activeStreaks}
	completionRate={dashboard.summary.completionRate}
/>

<form
	bind:this={logFormEl}
	method="POST"
	action="?/log"
	use:enhance={() => {
		return async ({ result, update }) => {
			await update();
			if (result.type === 'success') {
				toast.push('success', 'Completion recorded. Updating analytics...');
				sync.triggerFastSync();
			} else {
				void sync.refresh();
			}
		};
	}}
	class="sr-only"
>
	<input type="hidden" name="activityId" value={pendingActivityId} />
	<input type="hidden" name="status" value={pendingStatus} />
</form>

<section class="dashboard-columns">
	<div class="col-habits">
		<div class="section-head">
			<h2>Today's habits</h2>
			<a class="section-link" href="/activities">All habits</a>
		</div>
		{#if dashboard.activities.length === 0}
			<div class="empty-panel">
				<h3>No active habits yet</h3>
				<p class="muted">Add your first habit to start tracking your daily loop.</p>
				<a class="btn btn-primary" href="/activities/new">Add habit</a>
			</div>
		{:else}
			<div class="card-stack">
				{#each dashboard.activities as activity (activity.id)}
					<div class="activity-row">
						<hl-activity-summary
							name={activity.name}
							category={activity.category ?? 'General'}
							status={activity.status === 'archived' ? 'archived' : 'active'}
							streak={streakMap.get(activity.id) ?? 0}
							schedule-text={activity.schedule
								? `${activity.schedule.frequency}${activity.schedule.timeOfDay ? ` · ${activity.schedule.timeOfDay}` : ''}`
								: 'No schedule set'}
							onhlLog={(e: CustomEvent<{ status: 'completed' | 'missed' }>) =>
								handleActivityLog(activity.id, e)}
							onhlOpen={() => {
								window.location.href = `/activities/${activity.id}`;
							}}
						></hl-activity-summary>
						<noscript>
							<form method="POST" action="?/log" class="noscript-log">
								<input type="hidden" name="activityId" value={activity.id} />
								<button class="btn btn-primary" type="submit" name="status" value="completed">
									Log completion
								</button>
								<button class="btn btn-secondary" type="submit" name="status" value="missed">
									Mark missed
								</button>
								<a href={`/activities/${activity.id}`}>Details</a>
							</form>
						</noscript>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<div class="col-cadence">
		<div class="section-head">
			<h2>7-day cadence (UTC)</h2>
			<a class="section-link" href="/analytics">Full analytics</a>
		</div>
		<hl-chart-widget
			type="bar"
			title="Completions by day (UTC)"
			labels={chartLabels}
			series={chartSeries}
			empty-text="Record a habit completion to see your 7-day cadence."
		></hl-chart-widget>

		<div class="ledger-block">
			<h2>Recent log ledger</h2>
			{#if dashboard.recentLogs.length === 0}
				<p class="muted">No completions or misses recorded yet.</p>
			{:else}
				<ul class="ledger-list">
					{#each dashboard.recentLogs as log (log.id)}
						<li class="ledger-row">
							<div class="ledger-main">
								<strong>{log.activityName}</strong>
								<span class="ledger-time tnum">{log.occurredAt.slice(0, 16).replace('T', ' ')} UTC</span>
							</div>
							<div class="ledger-badges">
								{#if log.source && log.source !== 'manual'}
									<span class="device-badge">{log.source}</span>
								{/if}
								<span class={`status-badge status-${log.status}`}>
									{log.status === 'completed' ? 'Completed' : 'Missed'}
								</span>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</div>
</section>

<style>
	.dashboard-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: var(--hl-space-4);
		flex-wrap: wrap;
		margin-bottom: var(--hl-space-4);
	}

	.dashboard-header h1 {
		margin-bottom: var(--hl-space-1);
	}

	.sync-meta {
		margin: 0;
		font-size: 0.875rem;
		color: var(--hl-text-muted);
	}

	.header-actions {
		display: flex;
		gap: var(--hl-space-2);
		flex-wrap: wrap;
	}

	.dashboard-columns {
		display: grid;
		grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
		gap: var(--hl-space-6);
		align-items: start;
	}

	@media (max-width: 900px) {
		.dashboard-columns {
			grid-template-columns: 1fr;
			gap: var(--hl-space-5);
		}
	}

	.section-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--hl-space-3);
		margin-bottom: var(--hl-space-3);
	}

	.section-head h2 {
		margin: 0;
	}

	.section-link {
		font-size: 0.875rem;
		font-weight: 600;
		text-decoration: none;
	}

	.section-link:hover {
		text-decoration: underline;
	}

	.card-stack {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.empty-panel {
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}

	.empty-panel h3 {
		margin-bottom: var(--hl-space-2);
	}

	.empty-panel p {
		margin: 0 0 var(--hl-space-4);
	}

	.ledger-block {
		margin-top: var(--hl-space-5);
	}

	.ledger-block h2 {
		margin-bottom: var(--hl-space-3);
	}

	.ledger-list {
		list-style: none;
		padding: 0;
		margin: 0;
		border-top: 1px solid var(--hl-border);
	}

	.ledger-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--hl-space-3);
		padding-block: var(--hl-space-3);
		border-bottom: 1px solid var(--hl-border);
	}

	.ledger-main {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		min-width: 0;
	}

	.ledger-time {
		font-size: 0.8125rem;
		color: var(--hl-text-muted);
	}

	.ledger-badges {
		display: flex;
		align-items: center;
		gap: var(--hl-space-2);
		flex-shrink: 0;
	}

	.device-badge {
		font-size: 0.75rem;
		font-weight: 600;
		padding: 0.15rem 0.5rem;
		border-radius: var(--hl-radius-xs);
		background: var(--hl-surface-muted);
		color: var(--hl-text-muted);
	}

	.status-badge {
		font-size: 0.75rem;
		font-weight: 600;
		padding: 0.15rem 0.55rem;
		border-radius: var(--hl-radius-xs);
	}

	.status-completed {
		background: var(--hl-success-bg);
		color: var(--hl-success-fg);
	}

	.status-missed {
		background: var(--hl-danger-bg);
		color: var(--hl-danger-fg);
	}

	.noscript-log {
		display: flex;
		gap: var(--hl-space-2);
		margin-top: var(--hl-space-2);
	}
</style>
