<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="page-header">
	<div>
		<h1>Recommendations</h1>
		<p class="muted">
			Schedule suggestions based on your completion patterns.
			{#if data.meta.lastGeneratedAt}
				Last generated: {data.meta.lastGeneratedAt}
			{/if}
		</p>
	</div>
	<form method="POST" action="?/refresh" use:enhance>
		<button class="btn-primary" type="submit">Refresh recommendations</button>
	</form>
</section>

{#if data.meta.stale}
	<div class="stale-banner" role="status">
		Recommendations may be stale relative to recent activity logs. Click Refresh to regenerate.
	</div>
{/if}

{#if form?.error}
	<div class="alert-error" role="alert">
		{form.error}
		{#if 'outdated' in form && form.outdated}
			<span> Use Refresh recommendations above to generate an updated suggestion.</span>
		{/if}
	</div>
{/if}
{#if form?.successMessage}
	<div class="alert-success" role="status">{form.successMessage}</div>
{/if}

{#if data.recommendations.length === 0}
	<p class="muted">No {data.status} recommendations right now.</p>
{:else}
	<div class="rec-list">
		{#each data.recommendations as rec (rec.id)}
			<article class="rec-card">
				<div class="rec-head">
					<h2>{rec.activityName ?? rec.activityId}</h2>
					<span class="badge">{rec.status}</span>
				</div>
				{#if rec.summary}
					<p>{rec.summary}</p>
				{/if}
				{#if rec.rationale}
					<p class="muted">{rec.rationale}</p>
				{/if}

				<div class="diff-grid">
					<div>
						<h3>Current schedule</h3>
						<pre>{JSON.stringify(rec.currentSchedule ?? null, null, 2)}</pre>
					</div>
					<div>
						<h3>Proposed schedule</h3>
						<pre>{JSON.stringify(rec.proposedSchedule ?? null, null, 2)}</pre>
					</div>
				</div>

				{#if rec.evidence}
					<details>
						<summary>Evidence</summary>
						<pre>{JSON.stringify(rec.evidence, null, 2)}</pre>
					</details>
				{/if}

				{#if rec.status === 'pending'}
					<div class="actions">
						<form method="POST" action="?/apply" use:enhance>
							<input type="hidden" name="id" value={rec.id} />
							<button class="btn-primary" type="submit">Apply proposed schedule</button>
						</form>
						<form method="POST" action="?/dismiss" use:enhance>
							<input type="hidden" name="id" value={rec.id} />
							<button class="btn-outline" type="submit">Dismiss</button>
						</form>
					</div>
				{/if}
			</article>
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

	.stale-banner {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-warning);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-4);
	}

	.rec-list {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-4);
	}

	.rec-card {
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
		padding: var(--hl-space-4);
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.rec-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.rec-head h2 {
		margin: 0;
	}

	.badge {
		font-size: 0.75rem;
		padding: 0.2rem 0.5rem;
		border-radius: 999px;
		background: var(--hl-color-bg);
		border: 1px solid var(--hl-color-border);
	}

	.diff-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-3);
	}

	@media (max-width: 700px) {
		.diff-grid {
			grid-template-columns: 1fr;
		}
	}

	pre {
		background: var(--hl-color-bg);
		padding: var(--hl-space-2);
		border-radius: var(--hl-radius-sm);
		overflow-x: auto;
		font-size: 0.8rem;
	}

	.actions {
		display: flex;
		gap: var(--hl-space-2);
	}

	.btn-primary {
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		border: none;
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.btn-outline {
		border: 1px solid var(--hl-color-border);
		background: var(--hl-color-surface);
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		cursor: pointer;
	}

	.alert-error {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-danger);
		color: var(--hl-color-danger);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-3);
	}

	.alert-success {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-success);
		color: var(--hl-color-success);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-3);
	}

	.muted {
		color: var(--hl-color-text-muted);
	}
</style>
