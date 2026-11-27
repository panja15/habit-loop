<script lang="ts">
	import { enhance } from '$app/forms';
	import { browser } from '$app/environment';
	import { untrack } from 'svelte';
	import type { ActionData, PageData } from './$types';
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
		<p class="muted">
			Sync status:
			<strong>{sync.syncStatus === 'syncing' ? 'Syncing…' : sync.syncStatus === 'error' ? 'Retrying' : 'Up to date'}</strong>
			(last synced {dashboard.syncedAt})
		</p>
	</div>
	<div class="header-actions">
		<a class="btn-primary" href="/activities/new">New activity</a>
		<button type="button" class="btn-outline" onclick={() => void sync.refresh()}>
			Refresh now
		</button>
	</div>
</section>

<div class="sr-only" aria-live="polite">{sync.ariaAnnouncement}</div>

{#if dashboard.degraded.length > 0}
	<div class="degraded-banner" role="status">
		Some analytics sections are temporarily unavailable ({dashboard.degraded.join(', ')}).
	</div>
{/if}

<section class="kpi-grid" aria-label="Summary metrics">
	<article class="kpi-card">
		<span class="kpi-label">Completed</span>
		<strong class="kpi-value">{dashboard.summary.totalCompleted}</strong>
	</article>
	<article class="kpi-card">
		<span class="kpi-label">Missed</span>
		<strong class="kpi-value">{dashboard.summary.totalMissed}</strong>
	</article>
	<article class="kpi-card">
		<span class="kpi-label">Completion rate</span>
		<strong class="kpi-value">{Math.round(dashboard.summary.completionRate * 100)}%</strong>
	</article>
	<article class="kpi-card">
		<span class="kpi-label">Active streaks</span>
		<strong class="kpi-value">{dashboard.summary.activeStreaks}</strong>
	</article>
</section>

<form
	bind:this={logFormEl}
	method="POST"
	action="?/log"
	use:enhance={() => {
		return async ({ result, update }) => {
			await update();
			if (result.type === 'success') {
				toast.push('success', 'Activity logged. Syncing analytics…');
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

<section class="grid-two">
	<div>
		<div class="section-head">
			<h2>Active habits</h2>
			<a href="/activities">View all</a>
		</div>
		{#if dashboard.activities.length === 0}
			<p class="muted">No active activities yet. <a href="/activities/new">Create your first habit</a>.</p>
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
								? `${activity.schedule.frequency}${activity.schedule.timeOfDay ? ` @ ${activity.schedule.timeOfDay}` : ''}`
								: 'No schedule'}
							onhlLog={(e: CustomEvent<{ status: 'completed' | 'missed' }>) =>
								handleActivityLog(activity.id, e)}
							onhlOpen={() => {
								window.location.href = `/activities/${activity.id}`;
							}}
						></hl-activity-summary>
						<noscript>
							<form method="POST" action="?/log" class="noscript-log">
								<input type="hidden" name="activityId" value={activity.id} />
								<button type="submit" name="status" value="completed">Complete</button>
								<button type="submit" name="status" value="missed">Missed</button>
								<a href={`/activities/${activity.id}`}>Details</a>
							</form>
						</noscript>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<div class="side-col">
		<h2>7-day trend (UTC)</h2>
		<hl-chart-widget
			type="bar"
			title="Completions by day (UTC)"
			labels={chartLabels}
			series={chartSeries}
			empty-text="Log an activity to see your 7-day trend."
		></hl-chart-widget>

		<h2>Recent logs</h2>
		{#if dashboard.recentLogs.length === 0}
			<p class="muted">No recent logs recorded.</p>
		{:else}
			<ul class="log-list">
				{#each dashboard.recentLogs as log (log.id)}
					<li>
						<strong>{log.activityName}</strong> — {log.status}
						<span class="muted">({log.occurredAt})</span>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</section>

<style>
	.dashboard-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--hl-space-4);
		flex-wrap: wrap;
		margin-bottom: var(--hl-space-4);
	}

	.header-actions {
		display: flex;
		gap: var(--hl-space-2);
	}

	.btn-primary {
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		text-decoration: none;
		font-weight: 600;
	}

	.btn-outline {
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		cursor: pointer;
	}

	.degraded-banner {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-warning);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-4);
	}

	.kpi-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: var(--hl-space-3);
		margin-bottom: var(--hl-space-5);
	}

	.kpi-card {
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
		padding: var(--hl-space-4);
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-1);
	}

	.kpi-label {
		font-size: 0.85rem;
		color: var(--hl-color-text-muted);
	}

	.kpi-value {
		font-size: 1.5rem;
	}

	.grid-two {
		display: grid;
		grid-template-columns: 1.2fr 1fr;
		gap: var(--hl-space-5);
	}

	@media (max-width: 860px) {
		.grid-two {
			grid-template-columns: 1fr;
		}
	}

	.section-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.card-stack {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.log-list {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
	}

	.muted {
		color: var(--hl-color-text-muted);
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
	}
</style>
