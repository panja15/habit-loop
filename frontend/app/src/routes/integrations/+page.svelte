<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="page-header">
	<div>
		<h1>Integrations</h1>
		<p class="muted">Connect partner webhooks and map external events to HabitLoop activities.</p>
	</div>
</section>

{#if form?.error}
	<div class="alert-error" role="alert">{form.error}</div>
{/if}

{#if form?.oneTimeSecret}
	<div class="secret-banner" role="alert">
		<strong>Save your webhook secret now — it will not be shown again:</strong>
		<code>{form.oneTimeSecret}</code>
		{#if form.createdIntegration}
			<a href={`/integrations/${form.createdIntegration.id}`}>Configure links →</a>
		{/if}
	</div>
{/if}

<div class="grid-two">
	<section>
		<h2>Connected partners</h2>
		{#if data.integrations.length === 0}
			<p class="muted">No integrations configured yet.</p>
		{:else}
			<div class="tile-stack">
				{#each data.integrations as integration (integration.id)}
					<hl-partner-tile
						provider={integration.provider}
						name={integration.name}
						status={integration.status === 'inactive' || integration.status === 'revoked'
							? integration.status
							: 'active'}
						onhlManage={() => {
							window.location.href = `/integrations/${integration.id}`;
						}}
					></hl-partner-tile>
				{/each}
			</div>
		{/if}
	</section>

	<section class="panel">
		<h2>Add integration</h2>
		<form method="POST" action="?/create" use:enhance class="stack-form">
			<label class="field">
				<span>Provider</span>
				<select name="provider">
					<option value="mock">Mock</option>
					<option value="strava">Strava</option>
					<option value="fitbit">Fitbit</option>
					<option value="apple_health">Apple Health</option>
					<option value="google_fit">Google Fit</option>
				</select>
			</label>
			<label class="field">
				<span>Display name</span>
				<input type="text" name="name" required placeholder="My Strava Sync" />
			</label>
			<button class="btn-primary" type="submit">Create integration</button>
		</form>
	</section>
</div>

<style>
	.page-header {
		margin-bottom: var(--hl-space-4);
	}

	.grid-two {
		display: grid;
		grid-template-columns: 1.2fr 1fr;
		gap: var(--hl-space-5);
	}

	@media (max-width: 780px) {
		.grid-two {
			grid-template-columns: 1fr;
		}
	}

	.tile-stack {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.panel {
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
		padding: var(--hl-space-4);
		align-self: start;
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
		padding: 0.55rem 1rem;
		border-radius: var(--hl-radius-sm);
		font-weight: 600;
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

	.secret-banner code {
		font-family: monospace;
		padding: 0.4rem 0.6rem;
		background: var(--hl-color-bg);
		border-radius: var(--hl-radius-sm);
		word-break: break-all;
	}

	.alert-error {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-danger);
		color: var(--hl-color-danger);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-3);
	}

	.muted {
		color: var(--hl-color-text-muted);
	}
</style>
