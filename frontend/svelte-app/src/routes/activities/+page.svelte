<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<section class="page-header">
	<div>
		<h1>Activities</h1>
		<p class="muted">Manage your habits, schedules, and completion logs.</p>
	</div>
	<a class="btn-primary" href="/activities/new">New activity</a>
</section>

<nav class="tabs" aria-label="Activity status">
	<a href="/activities?status=active" class:active={data.status === 'active'}>Active</a>
	<a href="/activities?status=archived" class:active={data.status === 'archived'}>Archived</a>
</nav>

{#if data.activities.length === 0}
	<p class="muted">No {data.status} activities found.</p>
{:else}
	<ul class="activity-list">
		{#each data.activities as activity (activity.id)}
			<li class="activity-card">
				<div>
					<h2><a href={`/activities/${activity.id}`}>{activity.name}</a></h2>
					<p class="muted">{activity.description ?? 'No description'}</p>
				</div>
				<div class="meta">
					<span class="badge">{activity.category ?? 'General'}</span>
					<a class="btn-outline" href={`/activities/${activity.id}`}>Open</a>
				</div>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: var(--hl-space-4);
	}

	.tabs {
		display: flex;
		gap: var(--hl-space-2);
		margin-bottom: var(--hl-space-4);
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

	.activity-list {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.activity-card {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: var(--hl-space-4);
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
	}

	.activity-card h2 {
		margin: 0 0 var(--hl-space-1);
		font-size: 1.1rem;
	}

	.meta {
		display: flex;
		align-items: center;
		gap: var(--hl-space-2);
	}

	.badge {
		font-size: 0.75rem;
		padding: 0.2rem 0.5rem;
		border-radius: 999px;
		background: var(--hl-color-bg);
		border: 1px solid var(--hl-color-border);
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
		border: 1px solid var(--hl-color-border);
		padding: 0.4rem 0.75rem;
		border-radius: var(--hl-radius-sm);
		text-decoration: none;
		color: var(--hl-color-text);
	}

	.muted {
		color: var(--hl-color-text-muted);
	}
</style>
