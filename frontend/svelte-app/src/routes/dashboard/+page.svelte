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

	let selectedDay = $state<string | null>(null);

	const cadenceDays = $derived.by(() => {
		const trendByDate = new Map(dashboard.trends.map((t) => [t.date, t]));
		const out: Array<{ date: string; label: string; completed: number; missed: number }> = [];
		for (let i = 6; i >= 0; i--) {
			const d = new Date(Date.now() - i * 86400000);
			const iso = d.toISOString().slice(0, 10);
			const trend = trendByDate.get(iso);
			const logCompleted = dashboard.recentLogs.filter(
				(l) => l.occurredAt.slice(0, 10) === iso && l.status === 'completed'
			).length;
			const logMissed = dashboard.recentLogs.filter(
				(l) => l.occurredAt.slice(0, 10) === iso && l.status === 'missed'
			).length;
			out.push({
				date: iso,
				label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
				completed: trend?.completedCount ?? logCompleted,
				missed: trend?.missedCount ?? logMissed
			});
		}
		return out;
	});

	const selectedDayDetail = $derived(
		selectedDay ? cadenceDays.find((d) => d.date === selectedDay) ?? null : null
	);

	const checklistDone = $derived(
		Boolean(
			dashboard.checklist?.hasHabit &&
				dashboard.checklist?.hasLog &&
				dashboard.checklist?.hasIntegration &&
				dashboard.checklist?.hasChallenge
		)
	);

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
					: sync.syncStatus === 'error' || dashboard.degraded.length > 0
						? 'Analytics unavailable, retrying'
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

{#if dashboard.checklist && !checklistDone}
	<section class="checklist-panel" aria-label="Getting started">
		<h2>Getting started</h2>
		<ul class="checklist-list">
			<li class:done={dashboard.checklist.hasHabit}>
				<a href="/activities/new">{dashboard.checklist.hasHabit ? '✓' : '○'} Create a habit</a>
			</li>
			<li class:done={dashboard.checklist.hasLog}>
				<a href="#today-habits">{dashboard.checklist.hasLog ? '✓' : '○'} Log it</a>
			</li>
			<li class:done={dashboard.checklist.hasIntegration}>
				<a href="/integrations">{dashboard.checklist.hasIntegration ? '✓' : '○'} Connect a device</a>
			</li>
			<li class:done={dashboard.checklist.hasChallenge}>
				<a href="/challenges">{dashboard.checklist.hasChallenge ? '✓' : '○'} Join a challenge</a>
			</li>
		</ul>
	</section>
{/if}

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
	<div class="col-habits" id="today-habits">
		<div class="section-head">
			<h2>Today's habits</h2>
			<a class="section-link" href="/activities">All habits</a>
		</div>
		{#if sync.syncStatus === 'syncing' && dashboard.activities.length === 0}
			<div class="card-stack" aria-busy="true" aria-label="Loading habits">
				<div class="skeleton-row"></div>
				<div class="skeleton-row"></div>
			</div>
		{:else if dashboard.activities.length === 0}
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
							sparkline={dashboard.activitySparklines?.[activity.id] ?? []}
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
		<div class="cadence-strip" role="group" aria-label="7-day cadence selector">
			{#each cadenceDays as day (day.date)}
				<button
					type="button"
					class="cadence-pill tnum"
					class:active={selectedDay === day.date}
					class:has-activity={day.completed > 0}
					aria-expanded={selectedDay === day.date}
					onclick={() => {
						selectedDay = selectedDay === day.date ? null : day.date;
					}}
				>
					<span class="cadence-day">{day.label}</span>
					<span class="cadence-dot">{day.completed}</span>
				</button>
			{/each}
		</div>
		{#if selectedDayDetail}
			<div
				class="cadence-popover"
				role="dialog"
				aria-label={`Details for ${selectedDayDetail.date}`}
				tabindex="-1"
				onkeydown={(e) => {
					if (e.key === 'Escape') selectedDay = null;
				}}
			>
				<div class="popover-head">
					<strong class="tnum">{selectedDayDetail.date} (UTC)</strong>
					<button
						type="button"
						class="btn btn-outline btn-xs"
						onclick={() => {
							selectedDay = null;
						}}
					>
						Close
					</button>
				</div>
				<p class="muted tnum">
					{selectedDayDetail.completed} completed · {selectedDayDetail.missed} missed
				</p>
			</div>
		{/if}
		<hl-chart-widget
			type="bar"
			c-title="Completions by day (UTC)"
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

	.checklist-panel {
		padding: var(--hl-space-4);
		background: var(--hl-surface-muted);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-5);
	}

	.checklist-panel h2 {
		font-size: 1rem;
		margin-bottom: var(--hl-space-2);
	}

	.checklist-list {
		display: flex;
		flex-wrap: wrap;
		gap: var(--hl-space-3);
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.checklist-list a {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		font-size: 0.875rem;
		font-weight: 600;
		text-decoration: none;
		color: var(--hl-text);
		padding: 0.25rem 0.6rem;
		border-radius: var(--hl-radius-xs);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
	}

	.checklist-list li.done a {
		color: var(--hl-success-fg);
		background: var(--hl-success-bg);
		border-color: transparent;
	}

	.cadence-strip {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: var(--hl-space-2);
		margin-bottom: var(--hl-space-3);
	}

	.cadence-pill {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
		padding: 0.45rem 0.25rem;
		border-radius: var(--hl-radius-sm);
		border: 1px solid var(--hl-border);
		background: var(--hl-surface);
		color: var(--hl-text);
		font: inherit;
		font-size: 0.75rem;
		cursor: pointer;
		transition: border-color 140ms ease, background-color 140ms ease, transform 90ms ease;
	}

	.cadence-pill:hover {
		border-color: var(--hl-primary);
	}

	.cadence-pill:active {
		transform: scale(0.97);
	}

	.cadence-pill.has-activity .cadence-dot {
		background: var(--hl-success-bg);
		color: var(--hl-success-fg);
	}

	.cadence-pill.active {
		border-color: var(--hl-primary);
		background: var(--hl-info-bg);
	}

	.cadence-day {
		color: var(--hl-text-muted);
		font-weight: 600;
	}

	.cadence-dot {
		min-width: 24px;
		height: 24px;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
		background: var(--hl-surface-muted);
	}

	.cadence-popover {
		padding: var(--hl-space-3);
		margin-bottom: var(--hl-space-3);
		background: var(--hl-surface);
		border: 1px solid var(--hl-primary);
		border-radius: var(--hl-radius-sm);
		box-shadow: var(--hl-shadow-md);
	}

	.cadence-popover p {
		margin: 0.35rem 0 0;
	}

	.popover-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--hl-space-2);
	}

	.btn-xs {
		padding: 0.2rem 0.55rem;
		font-size: 0.75rem;
	}

	.skeleton-row {
		height: 112px;
		border-radius: var(--hl-radius-sm);
		background: var(--hl-surface-muted);
		border: 1px solid var(--hl-border);
	}
</style>
