<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<section class="onboarding-card" aria-labelledby="onboarding-heading">
	<h1 id="onboarding-heading">No workspace attached yet</h1>
	<p>
		{#if data.email}
			Your account (<strong>{data.email}</strong>) is signed in, but does not belong to a HabitLoop tenant yet.
		{:else}
			Your account is signed in, but does not belong to a HabitLoop tenant yet.
		{/if}
	</p>
	<p class="muted">
		Ask an administrator to invite you, or register a new account with a workspace name.
	</p>
	<div class="actions">
		<a class="btn-secondary" href="/register">Register with a workspace</a>
		<form method="POST" action="/logout">
			<button class="btn-outline" type="submit">Sign out</button>
		</form>
	</div>
</section>

<style>
	.onboarding-card {
		max-width: 520px;
		margin: var(--hl-space-6) auto;
		padding: var(--hl-space-5);
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-lg);
	}

	.muted {
		color: var(--hl-color-text-muted);
	}

	.actions {
		display: flex;
		gap: var(--hl-space-3);
		margin-top: var(--hl-space-4);
	}

	.btn-secondary,
	.btn-outline {
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		border: 1px solid var(--hl-color-border);
		text-decoration: none;
		background: var(--hl-color-bg);
		color: var(--hl-color-text);
		cursor: pointer;
	}
</style>
