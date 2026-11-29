<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let copied = $state(false);

	function buildTestCurl(integrationId: string, provider: string, secret: string): string {
		const ts = Math.floor(Date.now() / 1000);
		return `curl -X POST http://localhost:3000/api/v1/integrations/webhooks/${provider} -H "Content-Type: application/json" -H "x-habitloop-integration-id: ${integrationId}" -H "x-habitloop-timestamp: ${ts}" -H "x-habitloop-signature: <hmac-sha256-of-${secret.slice(0, 8)}...>" -d '{"externalEventId":"test-1","externalAccountId":"demo-runner-01","eventType":"activity.created"}'`;
	}

	async function copyText(text: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			setTimeout(() => {
				copied = false;
			}, 2000);
		} catch {
			copied = false;
		}
	}
</script>

<section class="page-header">
	<div>
		<h1>Integrations</h1>
		<p class="muted">Connect partner webhooks and map external events to HabitLoop habits.</p>
	</div>
</section>

{#if form?.error}
	<div class="alert alert-error" role="alert">{form.error}</div>
{/if}

{#if form?.oneTimeSecret}
	<div class="secret-banner" role="alert">
		<strong>Save this webhook secret now. It will not be shown again:</strong>
		<code>{form.oneTimeSecret}</code>
		{#if form.createdIntegration}
			{@const cmd = buildTestCurl(form.createdIntegration.id, form.createdIntegration.provider, form.oneTimeSecret)}
			<div class="curl-box">
				<span class="muted">Test webhook command:</span>
				<code>{cmd}</code>
				<button type="button" class="btn btn-outline btn-xs" onclick={() => void copyText(cmd)}>
					{copied ? 'Copied' : 'Copy command'}
				</button>
			</div>
			<a class="btn btn-outline" href={`/integrations/${form.createdIntegration.id}`}>Configure activity links</a>
		{/if}
	</div>
{/if}

<div class="grid-two">
	<section>
		<h2>Connected partners</h2>
		{#if data.integrations.length === 0}
			<div class="empty-panel">
				<h3>No partner integrations yet</h3>
				<p class="muted">Create an integration on the right to generate a webhook secret.</p>
			</div>
		{:else}
			<div class="tile-stack">
				{#each data.integrations as integration (integration.id)}
					<hl-partner-tile
						provider={integration.provider}
						name={integration.name}
						last-event-at={integration.updatedAt ?? ''}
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

	<section class="panel-inset">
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
				<input type="text" name="name" required placeholder="Morning Run Sync" />
			</label>
			<button class="btn btn-primary" type="submit">Create integration</button>
		</form>
		<div class="next-box">
			<h3>What happens next</h3>
			<p class="muted">
				1. We generate a one-time HMAC secret for verifying incoming webhooks.
				2. Link an external account ID and event type to one of your habits.
				3. Matching webhook events automatically log habit completions and update your loop.
			</p>
		</div>
	</section>
</div>

<style>
	.page-header {
		margin-bottom: var(--hl-space-4);
	}

	.page-header h1 {
		margin-bottom: var(--hl-space-1);
	}

	.page-header p {
		margin: 0;
	}

	.grid-two {
		display: grid;
		grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
		gap: var(--hl-space-5);
		align-items: start;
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

	.stack-form {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.secret-banner {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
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

	.empty-panel {
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}

	.curl-box {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
		align-items: flex-start;
	}

	.next-box {
		margin-top: var(--hl-space-4);
		padding-top: var(--hl-space-3);
		border-top: 1px solid var(--hl-border);
	}

	.next-box h3 {
		font-size: 0.9375rem;
		margin-bottom: var(--hl-space-1);
	}

	.next-box p {
		margin: 0;
		font-size: 0.875rem;
	}

	.btn-xs {
		padding: 0.25rem 0.6rem;
		font-size: 0.75rem;
	}
</style>
