<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const chartLabels = $derived(
		data.granularity === 'week'
			? data.weeklyTrends.map((w) => w.week)
			: data.dailyTrends.map((d) => d.date)
	);

	const chartSeries = $derived([
		{
			name: 'Completed (UTC)',
			values:
				data.granularity === 'week'
					? data.weeklyTrends.map((w) => w.completed)
					: data.dailyTrends.map((d) => d.completedCount)
		},
		{
			name: 'Missed (UTC)',
			values:
				data.granularity === 'week'
					? data.weeklyTrends.map((w) => w.missed)
					: data.dailyTrends.map((d) => d.missedCount)
		}
	]);
</script>

<section class="page-header">
	<div>
		<h1>Analytics</h1>
		<p class="muted">Completion trends and streaks (all dates aggregated in UTC).</p>
	</div>
	<nav class="tabs" aria-label="Trend granularity">
		<a href="/analytics?granularity=day" class:active={data.granularity === 'day'}>Daily (UTC)</a>
		<a href="/analytics?granularity=week" class:active={data.granularity === 'week'}>Weekly (UTC)</a>
	</nav>
</section>

<div class="notice" role="note">
	Note: Time-of-day timing breakdown and tenant-wide rollup endpoints are not exposed by the analytics service and are omitted here.
</div>

<section class="chart-section">
	<hl-chart-widget
		type={data.granularity === 'week' ? 'bar' : 'line'}
		title={data.granularity === 'week' ? 'Weekly completions vs missed (UTC)' : 'Daily completions vs missed (UTC)'}
		labels={chartLabels}
		series={chartSeries}
		empty-text="No analytics trend points yet."
	></hl-chart-widget>
</section>

<section class="panel">
	<h2>Streaks by activity</h2>
	{#if data.streaks.length === 0}
		<p class="muted">No streak records yet.</p>
	{:else}
		<table class="streak-table">
			<thead>
				<tr>
					<th>Activity</th>
					<th>Current streak</th>
					<th>Longest streak</th>
					<th>Last logged (UTC)</th>
				</tr>
			</thead>
			<tbody>
				{#each data.streaks as streak (streak.activityId)}
					<tr>
						<td>{streak.activityName ?? streak.activityId}</td>
						<td>{streak.currentStreak}</td>
						<td>{streak.longestStreak}</td>
						<td>{streak.lastLoggedAt ?? '—'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</section>

<style>
	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--hl-space-3);
		margin-bottom: var(--hl-space-4);
	}

	.tabs {
		display: flex;
		gap: var(--hl-space-2);
	}

	.tabs a {
		padding: 0.4rem 0.8rem;
		border-radius: var(--hl-radius-sm);
		border: 1px solid var(--hl-color-border);
		text-decoration: none;
		color: var(--hl-color-text);
	}

	.tabs a.active {
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		border-color: var(--hl-color-primary);
	}

	.notice {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-sm);
		color: var(--hl-color-text-muted);
		margin-bottom: var(--hl-space-4);
	}

	.chart-section {
		margin-bottom: var(--hl-space-5);
	}

	.panel {
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
		padding: var(--hl-space-4);
	}

	.streak-table {
		width: 100%;
		border-collapse: collapse;
	}

	.streak-table th,
	.streak-table td {
		text-align: left;
		padding: var(--hl-space-2);
		border-bottom: 1px solid var(--hl-color-border);
	}

	.muted {
		color: var(--hl-color-text-muted);
	}
</style>
