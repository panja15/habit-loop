<script lang="ts">
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
</script>

<section class="onboarding-card" aria-labelledby="onboarding-heading">
	<h1 id="onboarding-heading">Welcome to HabitLoop</h1>
	<p>
		{#if data.email}
			Your account (<strong>{data.email}</strong>) is signed in, but no workspace is attached yet.
		{:else}
			Your account is signed in, but no workspace is attached yet.
		{/if}
	</p>
	<p class="muted">
		Ask an admin to invite you to their workspace, or create a new account with your own workspace name.
	</p>
	<div class="actions">
		<a class="btn btn-primary" href="/register">Create a workspace</a>
		<form method="POST" action="/logout">
			<button class="btn btn-outline" type="submit">Log out</button>
		</form>
	</div>
</section>

<style>
	.onboarding-card {
		max-width: 520px;
		margin: var(--hl-space-6) auto;
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-lg);
		box-shadow: var(--hl-shadow-sm);
	}

	.actions {
		display: flex;
		gap: var(--hl-space-3);
		margin-top: var(--hl-space-4);
		flex-wrap: wrap;
	}
</style>
