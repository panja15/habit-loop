<script lang="ts">
	import { page } from '$app/state';
</script>

<section class="error-box" aria-labelledby="error-heading">
	<h1 id="error-heading" class="tnum">Error {page.status}</h1>
	<p class="muted">{page.error?.message ?? 'We could not load this page right now.'}</p>
	{#if page.url.pathname.startsWith('/challenges')}
		<a class="btn btn-primary" href="/challenges">Back to challenges</a>
	{:else}
		<a class="btn btn-primary" href="/dashboard">Return to dashboard</a>
	{/if}
</section>

<style>
	.error-box {
		max-width: 480px;
		margin: var(--hl-space-6) auto;
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-lg);
		text-align: center;
	}

	.error-box p {
		margin-inline: auto;
	}
</style>
