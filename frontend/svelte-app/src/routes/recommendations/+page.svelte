<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="page-header">
	<div>
		<h1>Recommendations</h1>
		<p class="muted tnum">
			Schedule adjustments based on your recent completion cadence.
			{#if data.meta.lastGeneratedAt}
				Last generated: {data.meta.lastGeneratedAt.slice(0, 19).replace('T', ' ')} UTC
			{/if}
		</p>
	</div>
	<form method="POST" action="?/refresh" use:enhance>
		<button class="btn btn-primary" type="submit">Refresh suggestions</button>
	</form>
</section>

{#if data.meta.stale}
	<div class="alert alert-warn" role="status">
		Suggestions may be outdated compared to recent logs. Refresh suggestions to regenerate.
	</div>
{/if}

{#if form?.error}
	<div class="alert alert-error" role="alert">
		{form.error}
		{#if 'outdated' in form && form.outdated}
			<span> Use Refresh suggestions above to generate an updated schedule.</span>
		{/if}
	</div>
{/if}
{#if form?.successMessage}
	<div class="alert alert-success" role="status">{form.successMessage}</div>
{/if}

{#if data.recommendations.length === 0}
	<div class="empty-panel">
		<h2>No {data.status} suggestions</h2>
		<p class="muted">
			Log more habit completions or click Refresh suggestions to check for schedule improvements.
		</p>
	</div>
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
					<div class="diff-box">
						<h3>Current schedule</h3>
						<pre>{JSON.stringify(rec.currentSchedule ?? null, null, 2)}</pre>
					</div>
					<div class="diff-box diff-proposed">
						<h3>Proposed schedule</h3>
						<pre>{JSON.stringify(rec.proposedSchedule ?? null, null, 2)}</pre>
					</div>
				</div>

				{#if rec.evidence}
					<details class="evidence-box">
						<summary>Supporting evidence</summary>
						<pre>{JSON.stringify(rec.evidence, null, 2)}</pre>
					</details>
				{/if}

				{#if rec.status === 'pending'}
					<div class="actions">
						<form method="POST" action="?/apply" use:enhance>
							<input type="hidden" name="id" value={rec.id} />
							<button class="btn btn-primary" type="submit">Apply proposed schedule</button>
						</form>
						<form method="POST" action="?/dismiss" use:enhance>
							<input type="hidden" name="id" value={rec.id} />
							<button class="btn btn-outline" type="submit">Dismiss</button>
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

	.rec-list {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-4);
	}

	.rec-card {
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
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
		gap: var(--hl-space-2);
	}

	.rec-head h2 {
		margin: 0;
	}

	.badge {
		font-size: 0.75rem;
		font-weight: 600;
		padding: 0.2rem 0.55rem;
		border-radius: var(--hl-radius-xs);
		background: var(--hl-surface-muted);
		color: var(--hl-text-muted);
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

	.diff-box {
		background: var(--hl-surface-muted);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-xs);
		padding: var(--hl-space-3);
	}

	.diff-proposed {
		border-color: var(--hl-primary);
	}

	.diff-box h3 {
		margin: 0 0 var(--hl-space-2);
		font-size: 0.875rem;
	}

	pre {
		margin: 0;
		font-family: var(--hl-font-mono);
		overflow-x: auto;
		font-size: 0.8rem;
		color: var(--hl-text);
	}

	.evidence-box summary {
		cursor: pointer;
		font-weight: 600;
		font-size: 0.875rem;
		color: var(--hl-primary);
		margin-bottom: var(--hl-space-2);
	}

	.actions {
		display: flex;
		gap: var(--hl-space-2);
		flex-wrap: wrap;
	}

	.empty-panel {
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}
</style>
