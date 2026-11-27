<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<section class="page-header">
	<div>
		<h1>Challenges</h1>
		<p class="muted">Join workspace or public habit challenges and track shared progress.</p>
	</div>
	<div class="header-actions">
		<a class="btn btn-outline" href="/challenges/invites">My invites</a>
		<a class="btn btn-primary" href="/challenges/new">Create challenge</a>
	</div>
</section>

<nav class="tabs" aria-label="Challenge filter">
	<a href="/challenges?tab=tenant" class:active={data.tab === 'tenant'}>Workspace</a>
	<a href="/challenges?tab=public" class:active={data.tab === 'public'}>Public</a>
	<a href="/challenges?tab=mine" class:active={data.tab === 'mine'}>Mine</a>
</nav>

{#if data.challenges.length === 0}
	<div class="empty-panel">
		<h2>No challenges in this view</h2>
		<p class="muted">Create a new challenge or switch filters to see public challenges.</p>
		<a class="btn btn-primary" href="/challenges/new">Create challenge</a>
	</div>
{:else}
	<div class="grid grid-cards">
		{#each data.challenges as challenge (challenge.id)}
			<hl-challenge-card
				title={challenge.title}
				description={challenge.description ?? ''}
				visibility={challenge.visibility === 'public' ? 'public' : 'private'}
				target-count={challenge.targetCount}
				progress={challenge.currentProgress ?? 0}
				joined={Boolean(challenge.isJoined)}
				start-date={challenge.startDate.slice(0, 10)}
				end-date={challenge.endDate.slice(0, 10)}
				onhlOpen={() => {
					window.location.href = `/challenges/${challenge.id}`;
				}}
			></hl-challenge-card>
		{/each}
	</div>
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

	.header-actions {
		display: flex;
		gap: var(--hl-space-2);
	}

	.tabs {
		display: flex;
		gap: var(--hl-space-2);
		margin-bottom: var(--hl-space-4);
		flex-wrap: wrap;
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

	.empty-panel {
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}
</style>
