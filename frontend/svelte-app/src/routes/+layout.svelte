<script lang="ts">
	import '@fontsource-variable/plus-jakarta-sans';
	import '../styles/tokens.css';
	import '../styles/base.css';
	import { browser } from '$app/environment';
	import { page } from '$app/state';
	import { untrack, type Snippet } from 'svelte';
	import type { LayoutData } from './$types';
	import { createSessionState } from '$lib/state/session.svelte';
	import { createToastState } from '$lib/state/toast.svelte';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	const sessionState = createSessionState(
		untrack(() => data.session),
		untrack(() => data.correlationId)
	);
	const toastState = createToastState();

	$effect(() => {
		sessionState.sync(data.session, data.correlationId);
	});

	$effect(() => {
		if (browser) {
			void import('@tushar.panja15/habitloop-component/components').then((mod) => {
				if ('defineCustomElements' in mod && typeof mod.defineCustomElements === 'function') {
					mod.defineCustomElements();
				}
			});
		}
	});

	const navItems = [
		{ href: '/dashboard', label: 'Dashboard' },
		{ href: '/activities', label: 'Activities' },
		{ href: '/challenges', label: 'Challenges' },
		{ href: '/integrations', label: 'Integrations' },
		{ href: '/recommendations', label: 'Recommendations' },
		{ href: '/analytics', label: 'Analytics' }
	];
</script>

<svelte:head>
	<title>HabitLoop</title>
</svelte:head>

<a class="skip-link" href="#main-content">Skip to main content</a>

<div class="app-shell">
	{#if sessionState.hasTenant}
		<header class="top-nav">
			<div class="container nav-inner">
				<a class="brand" href="/dashboard">HabitLoop</a>
				<nav aria-label="Primary">
					<ul class="nav-list">
						{#each navItems as item (item.href)}
							<li>
								<a
									href={item.href}
									aria-current={page.url.pathname.startsWith(item.href) ? 'page' : undefined}
								>
									{item.label}
								</a>
							</li>
						{/each}
					</ul>
				</nav>
				<div class="nav-actions">
					{#if sessionState.activeTenant}
						<span class="tenant-pill">{sessionState.activeTenant.name}</span>
					{/if}
					<a class="switch-link" href="/select-tenant">Switch Tenant</a>
					<form method="POST" action="/logout">
						<button class="logout-btn" type="submit">Log out</button>
					</form>
				</div>
			</div>
		</header>
	{/if}

	<main id="main-content" class="container">
		{@render children()}
	</main>

	<div class="toast-region" aria-live="polite" aria-atomic="true">
		{#each toastState.items as toast (toast.id)}
			<div class={`toast toast-${toast.kind}`} role="status">
				<span>{toast.message}</span>
				<button type="button" aria-label="Dismiss notification" onclick={() => toastState.dismiss(toast.id)}>
					×
				</button>
			</div>
		{/each}
	</div>
</div>

<style>
	.skip-link {
		position: absolute;
		left: -9999px;
		top: 0;
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		padding: var(--hl-space-2) var(--hl-space-3);
		z-index: 100;
	}

	.skip-link:focus {
		left: var(--hl-space-2);
		top: var(--hl-space-2);
	}

	.app-shell {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	.top-nav {
		background: var(--hl-color-surface);
		border-bottom: 1px solid var(--hl-color-border);
	}

	.nav-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--hl-space-4);
		padding-block: var(--hl-space-3);
		flex-wrap: wrap;
	}

	.brand {
		font-weight: 700;
		font-size: 1.125rem;
		color: var(--hl-color-primary);
		text-decoration: none;
	}

	.nav-list {
		display: flex;
		gap: var(--hl-space-3);
		list-style: none;
		margin: 0;
		padding: 0;
		flex-wrap: wrap;
	}

	.nav-list a {
		text-decoration: none;
		color: var(--hl-color-text-muted);
		font-weight: 500;
		padding: var(--hl-space-1) var(--hl-space-2);
		border-radius: var(--hl-radius-sm);
	}

	.nav-list a[aria-current='page'] {
		color: var(--hl-color-primary);
		background: var(--hl-color-bg);
	}

	.nav-actions {
		display: flex;
		align-items: center;
		gap: var(--hl-space-2);
	}

	.tenant-pill {
		font-size: 0.75rem;
		padding: 0.2rem 0.5rem;
		border-radius: 999px;
		background: var(--hl-color-bg);
		border: 1px solid var(--hl-color-border);
	}

	.switch-link {
		font-size: 0.875rem;
		color: var(--hl-color-text-muted);
	}

	.logout-btn {
		background: transparent;
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-sm);
		padding: 0.35rem 0.75rem;
		cursor: pointer;
		color: var(--hl-color-text);
	}

	main {
		flex: 1;
		padding-block: var(--hl-space-5);
	}

	.toast-region {
		position: fixed;
		right: var(--hl-space-4);
		bottom: var(--hl-space-4);
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
		z-index: 50;
	}

	.toast {
		display: flex;
		align-items: center;
		gap: var(--hl-space-3);
		padding: var(--hl-space-3);
		border-radius: var(--hl-radius-md);
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		box-shadow: var(--hl-shadow-sm);
	}

	.toast-error {
		border-color: var(--hl-color-danger);
	}

	.toast-success {
		border-color: var(--hl-color-success);
	}
</style>
