<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="tenant-card" aria-labelledby="tenant-heading">
	<div class="header-row">
		<div>
			<h1 id="tenant-heading">Choose a workspace</h1>
			<p class="subtitle">Select the workspace you want to open for this session.</p>
		</div>
		<div class="header-links">
			<a class="btn btn-outline" href="/workspaces/new">Create workspace</a>
			<a class="btn btn-outline" href="/workspaces/join">Join with invite</a>
		</div>
	</div>

	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	{#if data.tenants.length === 0}
		<p class="muted">No workspaces are attached to your account yet.</p>
		<a class="btn btn-primary" href="/onboarding">Continue to setup</a>
	{:else}
		<ul class="tenant-list">
			{#each data.tenants as tenant (tenant.id)}
				<li class="tenant-item">
					<div class="tenant-info">
						<strong>{tenant.name}</strong>
						<span class="role-badge">{tenant.role}</span>
					</div>
					{#if data.activeTenantId === tenant.id}
						<span class="current-status">Current</span>
					{:else}
						<form method="POST" use:enhance>
							<input type="hidden" name="tenantId" value={tenant.id} />
							<input type="hidden" name="redirectTo" value={data.redirectTo} />
							<button type="submit" class="btn btn-primary">Open</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.tenant-card {
		max-width: 620px;
		margin: var(--hl-space-6) auto;
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-lg);
		box-shadow: var(--hl-shadow-sm);
	}

	.header-row {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--hl-space-3);
		flex-wrap: wrap;
		margin-bottom: var(--hl-space-4);
	}

	.header-links {
		display: flex;
		gap: var(--hl-space-2);
		flex-wrap: wrap;
	}

	h1 {
		margin-bottom: var(--hl-space-1);
	}

	.subtitle {
		margin: 0;
		color: var(--hl-text-muted);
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
		gap: var(--hl-space-3);
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-sm);
		flex-wrap: wrap;
	}

	.tenant-info {
		display: flex;
		align-items: center;
		gap: var(--hl-space-2);
	}

	.role-badge {
		font-size: 0.75rem;
		font-weight: 600;
		padding: 0.15rem 0.5rem;
		border-radius: var(--hl-radius-xs);
		background: var(--hl-surface-muted);
		color: var(--hl-text-muted);
	}

	.current-status {
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--hl-success-fg);
		padding: 0.25rem 0.5rem;
	}
</style>
