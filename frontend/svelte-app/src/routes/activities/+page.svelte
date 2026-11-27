<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<section class="page-header">
	<div>
		<h1>Activities</h1>
		<p class="muted">Manage your habits, schedules, and completion logs.</p>
	</div>
	<a class="btn btn-primary" href="/activities/new">Add habit</a>
</section>

<nav class="tabs" aria-label="Activity status">
	<a href="/activities?status=active" class:active={data.status === 'active'}>Active</a>
	<a href="/activities?status=archived" class:active={data.status === 'archived'}>Archived</a>
</nav>

{#if data.activities.length === 0}
	<div class="empty-panel">
		<h2>No {data.status} habits</h2>
		<p class="muted">
			{data.status === 'active'
				? 'Add your first habit to start tracking completions and streaks.'
				: 'Archived habits will appear here when you retire them.'}
		</p>
		{#if data.status === 'active'}
			<a class="btn btn-primary" href="/activities/new">Add habit</a>
		{/if}
	</div>
{:else}
	<ul class="activity-list">
		{#each data.activities as activity (activity.id)}
			<li class="activity-row">
				<div class="activity-info">
					<h2><a href={`/activities/${activity.id}`}>{activity.name}</a></h2>
					<p class="muted">{activity.description ?? 'No description added.'}</p>
				</div>
				<div class="meta">
					<span class="badge">{activity.category ?? 'General'}</span>
					<a class="btn btn-outline" href={`/activities/${activity.id}`}>Open habit</a>
				</div>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: var(--hl-space-3);
		flex-wrap: wrap;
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
		margin-bottom: var(--hl-space-4);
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

	.activity-list {
		list-style: none;
		padding: 0;
		margin: 0;
		border-top: 1px solid var(--hl-border);
	}

	.activity-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--hl-space-4);
		padding: var(--hl-space-4) var(--hl-space-2);
		border-bottom: 1px solid var(--hl-border);
		flex-wrap: wrap;
	}

	.activity-info h2 {
		margin: 0 0 var(--hl-space-1);
		font-size: 1.0625rem;
	}

	.activity-info h2 a {
		text-decoration: none;
		color: var(--hl-text);
	}

	.activity-info h2 a:hover {
		color: var(--hl-primary);
		text-decoration: underline;
	}

	.activity-info p {
		margin: 0;
		font-size: 0.875rem;
	}

	.meta {
		display: flex;
		align-items: center;
		gap: var(--hl-space-2);
	}

	.badge {
		font-size: 0.75rem;
		font-weight: 600;
		padding: 0.2rem 0.55rem;
		border-radius: var(--hl-radius-xs);
		background: var(--hl-surface-muted);
		color: var(--hl-text-muted);
	}

	.empty-panel {
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}
</style>
