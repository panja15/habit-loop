<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="detail-head">
	<div>
		<a class="back-link" href="/integrations">Back to integrations</a>
		<h1>{data.integration.name}</h1>
		<p class="muted">
			Provider: <strong>{data.integration.provider}</strong> · Status:
			<strong>{data.integration.status}</strong>
		</p>
	</div>
	<div class="head-actions">
		<form method="POST" action="?/rotateSecret" use:enhance>
			<button class="btn btn-outline" type="submit">Rotate secret</button>
		</form>
		<form method="POST" action="?/revoke" use:enhance>
			<button class="btn btn-danger" type="submit">Revoke integration</button>
		</form>
	</div>
</section>

{#if form?.error}
	<div class="alert alert-error" role="alert">{form.error}</div>
{/if}
{#if form?.successMessage}
	<div class="alert alert-success" role="status">{form.successMessage}</div>
{/if}
{#if form?.rotatedSecret}
	<div class="secret-banner" role="alert">
		<strong>New webhook secret (save now — shown once):</strong>
		<code>{form.rotatedSecret}</code>
	</div>
{/if}

<div class="grid-two">
	<section class="panel">
		<h2>Activity links</h2>
		{#if data.links.length === 0}
			<p class="muted">No habits linked to this partner yet.</p>
		{:else}
			<ul class="ledger-list">
				{#each data.links as link (link.id)}
					<li class="ledger-row">
						<div>
							<strong>{link.eventType}</strong>
							<div class="muted meta-line">
								Habit: {link.activityId} · Account: {link.externalAccountId}
							</div>
						</div>
						<form method="POST" action="?/deleteLink" use:enhance>
							<input type="hidden" name="linkId" value={link.id} />
							<button class="btn btn-outline" type="submit">Remove</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}

		<h3 class="subhead">Link a habit</h3>
		<form method="POST" action="?/addLink" use:enhance class="stack-form">
			<label class="field">
				<span>Habit</span>
				<select name="activityId" required>
					{#each data.activities as activity (activity.id)}
						<option value={activity.id}>{activity.name}</option>
					{/each}
				</select>
			</label>
			<label class="field">
				<span>External account ID</span>
				<input type="text" name="externalAccountId" required placeholder="athlete-123" />
			</label>
			<label class="field">
				<span>Event type</span>
				<input type="text" name="eventType" required placeholder="activity.created" />
			</label>
			<button class="btn btn-primary" type="submit">Add link</button>
		</form>
	</section>

	<section class="panel">
		<h2>Recent webhook events</h2>
		{#if data.events.length === 0}
			<p class="muted">No webhook events received yet.</p>
		{:else}
			<ul class="ledger-list">
				{#each data.events as ev (ev.id)}
					<li class="ledger-row">
						<strong>{ev.eventType ?? 'webhook'}</strong>
						<span class="muted tnum meta-line">
							{ev.status ?? 'received'} · {ev.receivedAt ?? ev.createdAt ?? ''}
						</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.detail-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--hl-space-4);
		flex-wrap: wrap;
		margin-bottom: var(--hl-space-4);
	}

	.head-actions {
		display: flex;
		gap: var(--hl-space-2);
		flex-wrap: wrap;
	}

	.back-link {
		display: inline-block;
		margin-bottom: var(--hl-space-2);
		font-size: 0.875rem;
		color: var(--hl-text-muted);
	}

	.grid-two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-4);
		align-items: start;
	}

	@media (max-width: 780px) {
		.grid-two {
			grid-template-columns: 1fr;
		}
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
		gap: var(--hl-space-2);
		padding-block: var(--hl-space-3);
		border-bottom: 1px solid var(--hl-border);
	}

	.meta-line {
		font-size: 0.8125rem;
	}

	.subhead {
		margin-top: var(--hl-space-5);
		margin-bottom: var(--hl-space-2);
	}

	.stack-form {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.secret-banner {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
		padding: var(--hl-space-4);
		border: 2px solid var(--hl-warn-fg);
		background: var(--hl-warn-bg);
		color: var(--hl-warn-fg);
		border-radius: var(--hl-radius-md);
		margin-bottom: var(--hl-space-4);
	}

	.secret-banner code {
		font-family: var(--hl-font-mono);
		padding: 0.45rem 0.65rem;
		background: var(--hl-surface);
		color: var(--hl-text);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-xs);
		word-break: break-all;
	}
</style>
