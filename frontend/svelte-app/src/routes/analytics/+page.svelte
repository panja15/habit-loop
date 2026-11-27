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
		<p class="muted">Completion trends and streaks aggregated in UTC.</p>
	</div>
	<nav class="tabs" aria-label="Trend granularity">
		<a href="/analytics?granularity=day" class:active={data.granularity === 'day'}>Daily (UTC)</a>
		<a href="/analytics?granularity=week" class:active={data.granularity === 'week'}>Weekly (UTC)</a>
	</nav>
</section>

<div class="alert alert-info" role="note">
	Time-of-day timing breakdown and tenant-wide rollup endpoints are not exposed by the analytics service.
</div>

<section class="chart-section">
	<hl-chart-widget
		type={data.granularity === 'week' ? 'bar' : 'line'}
		title={data.granularity === 'week' ? 'Weekly completions vs missed (UTC)' : 'Daily completions vs missed (UTC)'}
		labels={chartLabels}
		series={chartSeries}
		empty-text="No trend data recorded yet."
	></hl-chart-widget>
</section>

<section class="panel">
	<h2>Streaks by habit</h2>
	{#if data.streaks.length === 0}
		<p class="muted">No streak records yet. Complete a habit to start a streak.</p>
	{:else}
		<div class="table-wrap">
			<table class="streak-table tnum">
				<thead>
					<tr>
						<th>Habit</th>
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
		</div>
	{/if}
</section>

<style>
	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		flex-wrap: wrap;
		gap: var(--hl-space-3);
		margin-bottom: var(--hl-space-4);
	}

	.page-header h1 {
		margin-bottom: var(--hl-space-1);
	}

	.page-header p {
		margin: 0;
	}

	.tabs {
		display: flex;
		gap: var(--hl-space-2);
	}

	.tabs a {
		padding: 0.4rem 0.85rem;
		border-radius: var(--hl-radius-sm);
		border: 1px solid var(--hl-border);
		background: var(--hl-surface);
		text-decoration: none;
		font-weight: 600;
		font-size: 0.875rem;
		color: var(--hl-text);
	}

	.tabs a.active {
		background: var(--hl-primary);
		color: var(--hl-primary-fg);
		border-color: var(--hl-primary);
	}

	.chart-section {
		margin-bottom: var(--hl-space-5);
	}

	.table-wrap {
		overflow-x: auto;
	}

	.streak-table {
		width: 100%;
		border-collapse: collapse;
	}

	.streak-table th,
	.streak-table td {
		text-align: left;
		padding: var(--hl-space-2) var(--hl-space-3);
		border-bottom: 1px solid var(--hl-border);
	}

	.streak-table thead th {
		background: var(--hl-surface-muted);
		font-size: 0.8125rem;
		color: var(--hl-text-muted);
	}
</style>
