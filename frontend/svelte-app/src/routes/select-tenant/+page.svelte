<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="tenant-card" aria-labelledby="tenant-heading">
	<h1 id="tenant-heading">Choose a workspace</h1>
	<p class="subtitle">Select the tenant context for this session.</p>

	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	{#if data.tenants.length === 0}
		<p>No workspaces are currently attached to your account.</p>
		<a href="/onboarding">Continue to onboarding</a>
	{:else}
		<ul class="tenant-list">
			{#each data.tenants as tenant (tenant.id)}
				<li>
					<form method="POST" use:enhance class="tenant-item">
						<input type="hidden" name="tenantId" value={tenant.id} />
						<input type="hidden" name="redirectTo" value={data.redirectTo} />
						<div>
							<strong>{tenant.name}</strong>
							<span class="role-badge">{tenant.role}</span>
						</div>
						<button type="submit" class="btn-select">
							{data.activeTenantId === tenant.id ? 'Current' : 'Open'}
						</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.tenant-card {
		max-width: 520px;
		margin: var(--hl-space-6) auto;
		padding: var(--hl-space-5);
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-lg);
	}

	h1 {
		margin: 0 0 var(--hl-space-2);
	}

	.subtitle {
		margin: 0 0 var(--hl-space-4);
		color: var(--hl-color-text-muted);
	}

	.tenant-list {
		list-style: none;
		padding: 0;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
	}

	.tenant-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
	}

	.role-badge {
		margin-left: var(--hl-space-2);
		font-size: 0.75rem;
		padding: 0.15rem 0.5rem;
		border-radius: 999px;
		background: var(--hl-color-bg);
	}

	.btn-select {
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		border: none;
		border-radius: var(--hl-radius-sm);
		padding: 0.45rem 0.9rem;
		cursor: pointer;
		font-weight: 600;
	}

	.alert-error {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-danger);
		color: var(--hl-color-danger);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-3);
	}
</style>
