<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="detail-head">
	<div>
		<a class="back-link" href="/integrations">← Back to integrations</a>
		<h1>{data.integration.name}</h1>
		<p class="muted">
			Provider: <strong>{data.integration.provider}</strong> · Status:
			<strong>{data.integration.status}</strong>
		</p>
	</div>
	<div class="head-actions">
		<form method="POST" action="?/rotateSecret" use:enhance>
			<button class="btn-outline" type="submit">Rotate secret</button>
		</form>
		<form method="POST" action="?/revoke" use:enhance>
			<button class="btn-danger" type="submit">Revoke</button>
		</form>
	</div>
</section>

{#if form?.error}
	<div class="alert-error" role="alert">{form.error}</div>
{/if}
{#if form?.successMessage}
	<div class="alert-success" role="status">{form.successMessage}</div>
{/if}
{#if form?.rotatedSecret}
	<div class="secret-banner" role="alert">
		<strong>New webhook secret (shown once):</strong>
		<code>{form.rotatedSecret}</code>
	</div>
{/if}

<div class="grid-two">
	<section class="panel">
		<h2>Activity links</h2>
		{#if data.links.length === 0}
			<p class="muted">No activity links configured.</p>
		{:else}
			<ul class="list">
				{#each data.links as link (link.id)}
					<li class="list-row">
						<div>
							<strong>{link.eventType}</strong>
							<div class="muted">
								Activity: {link.activityId} · Account: {link.externalAccountId}
							</div>
						</div>
						<form method="POST" action="?/deleteLink" use:enhance>
							<input type="hidden" name="linkId" value={link.id} />
							<button class="btn-outline" type="submit">Remove</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}

		<h3>Link an activity</h3>
		<form method="POST" action="?/addLink" use:enhance class="stack-form">
			<label class="field">
				<span>Activity</span>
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
			<button class="btn-primary" type="submit">Add link</button>
		</form>
	</section>

	<section class="panel">
		<h2>Recent webhook events</h2>
		{#if data.events.length === 0}
			<p class="muted">No webhook events received yet.</p>
		{:else}
			<ul class="list">
				{#each data.events as ev (ev.id)}
					<li class="list-row">
						<span>{ev.eventType ?? 'webhook'}</span>
						<span class="muted">{ev.status ?? 'received'} · {ev.receivedAt ?? ev.createdAt ?? ''}</span>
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
		gap: var(--hl-space-3);
		margin-bottom: var(--hl-space-4);
	}

	.head-actions {
		display: flex;
		gap: var(--hl-space-2);
	}

	.back-link {
		font-size: 0.875rem;
		color: var(--hl-color-text-muted);
	}

	.grid-two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-4);
	}

	@media (max-width: 780px) {
		.grid-two {
			grid-template-columns: 1fr;
		}
	}

	.panel {
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
		padding: var(--hl-space-4);
	}

	.list {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
	}

	.list-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: var(--hl-space-2);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-sm);
	}

	.stack-form {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-1);
	}

	.field input,
	.field select {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-sm);
		font: inherit;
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
		padding: 0.45rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		cursor: pointer;
	}

	.btn-danger {
		background: var(--hl-color-danger);
		color: var(--hl-color-surface);
		border: none;
		padding: 0.45rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		cursor: pointer;
	}

	.secret-banner {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
		padding: var(--hl-space-4);
		border: 2px solid var(--hl-color-warning);
		background: var(--hl-color-surface);
		border-radius: var(--hl-radius-md);
		margin-bottom: var(--hl-space-4);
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
