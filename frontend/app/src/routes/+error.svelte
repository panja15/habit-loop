<script lang="ts">
	import { page } from '$app/state';
</script>

<section class="error-box" aria-labelledby="error-heading">
	<h1 id="error-heading">Error {page.status}</h1>
	<p>{page.error?.message ?? 'Something went wrong.'}</p>
	<a class="btn-primary" href="/dashboard">Return to dashboard</a>
</section>

<style>
	.error-box {
		max-width: 480px;
		margin: var(--hl-space-6) auto;
		padding: var(--hl-space-5);
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-lg);
		text-align: center;
	}

	.btn-primary {
		display: inline-block;
		margin-top: var(--hl-space-3);
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		text-decoration: none;
	}
</style>
