<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="form-card" aria-labelledby="join-ws-heading">
	<a class="back-link" href="/select-tenant">Back to workspaces</a>
	<h1 id="join-ws-heading">Join workspace with invite</h1>
	<p class="muted">Paste your invite code or open the invite link sent by a workspace admin.</p>

	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	<form method="POST" use:enhance class="stack-form">
		<label class="field">
			<span>Invite token</span>
			<input type="text" name="token" required value={form?.token ?? data.token ?? ''} />
		</label>

		<div class="actions">
			<button class="btn btn-primary" type="submit">Accept invite</button>
			<a class="btn btn-outline" href="/select-tenant">Cancel</a>
		</div>
	</form>
</section>

<style>
	.form-card {
		max-width: 520px;
		margin: var(--hl-space-5) auto;
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}

	.back-link {
		display: inline-block;
		margin-bottom: var(--hl-space-2);
		font-size: 0.875rem;
		color: var(--hl-text-muted);
	}

	.stack-form {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.actions {
		display: flex;
		gap: var(--hl-space-3);
	}
</style>
