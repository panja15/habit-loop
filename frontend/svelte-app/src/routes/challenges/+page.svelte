<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<section class="page-header">
	<div>
		<h1>Challenges</h1>
		<p class="muted">Join team or public habit challenges and track leaderboard progress.</p>
	</div>
	<div class="header-actions">
		<a class="btn-outline" href="/challenges/invites">My invites</a>
		<a class="btn-primary" href="/challenges/new">New challenge</a>
	</div>
</section>

<nav class="tabs" aria-label="Challenge filter">
	<a href="/challenges?tab=tenant" class:active={data.tab === 'tenant'}>Workspace</a>
	<a href="/challenges?tab=public" class:active={data.tab === 'public'}>Public</a>
	<a href="/challenges?tab=mine" class:active={data.tab === 'mine'}>Mine</a>
</nav>

{#if data.challenges.length === 0}
	<p class="muted">No challenges in this view yet.</p>
{:else}
	<div class="grid">
		{#each data.challenges as challenge (challenge.id)}
			<hl-challenge-card
				title={challenge.title}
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
		align-items: center;
		gap: var(--hl-space-3);
		flex-wrap: wrap;
		margin-bottom: var(--hl-space-4);
	}

	.header-actions {
		display: flex;
		gap: var(--hl-space-2);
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

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: var(--hl-space-4);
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
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		text-decoration: none;
		color: var(--hl-color-text);
	}

	.muted {
		color: var(--hl-color-text-muted);
	}
</style>
