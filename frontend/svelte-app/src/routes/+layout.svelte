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
	import {
		defineCustomElementHlActivitySummary,
		defineCustomElementHlChallengeCard,
		defineCustomElementHlChartWidget,
		defineCustomElementHlPartnerTile
	} from '@tushar.panja15/habitloop-component/components';

	if (browser) {
		defineCustomElementHlActivitySummary();
		defineCustomElementHlChallengeCard();
		defineCustomElementHlChartWidget();
		defineCustomElementHlPartnerTile();
	}

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	const sessionState = createSessionState(
		untrack(() => data.session),
		untrack(() => data.correlationId)
	);
	const toastState = createToastState();
	let mobileMenuOpen = $state(false);
	let switcherOpen = $state(false);
	let switcherAnnouncement = $state('');

	$effect(() => {
		sessionState.sync(data.session, data.correlationId);
		mobileMenuOpen = false;
		switcherOpen = false;
		if (data.session?.tenantId) {
			const active = data.session.tenants?.find((t) => t.id === data.session?.tenantId);
			if (active) {
				switcherAnnouncement = `Active workspace: ${active.name} (${data.session.role ?? active.role})`;
			}
		}
	});

	const navItems = [
		{ href: '/dashboard', label: 'Dashboard', icon: 'ring' },
		{ href: '/activities', label: 'Activities', icon: 'check' },
		{ href: '/challenges', label: 'Challenges', icon: 'flag' },
		{ href: '/integrations', label: 'Integrations', icon: 'plug' },
		{ href: '/recommendations', label: 'Recommendations', icon: 'spark' },
		{ href: '/analytics', label: 'Analytics', icon: 'chart' }
	] as const;

	const userInitial = $derived(
		(sessionState.session?.email?.[0] ?? sessionState.activeTenant?.name?.[0] ?? 'U').toUpperCase()
	);
</script>

<svelte:head>
	<title>HabitLoop</title>
</svelte:head>

<a class="skip-link" href="#main-content">Skip to main content</a>

<div class="app-shell">
	{#if sessionState.hasTenant}
		<header class="top-nav">
			<div class="container nav-inner">
				<div class="brand-row">
					<a class="brand" href="/dashboard">
						<svg
							class="brand-mark"
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							aria-hidden="true"
						>
							<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5" opacity="0.25" />
							<path
								d="M12 3a9 9 0 1 1-6.36 2.64"
								stroke="currentColor"
								stroke-width="2.5"
								stroke-linecap="round"
							/>
						</svg>
						<span>HabitLoop</span>
					</a>

					<button
						type="button"
						class="menu-toggle btn btn-outline"
						aria-expanded={mobileMenuOpen}
						aria-controls="primary-navigation"
						onclick={() => {
							mobileMenuOpen = !mobileMenuOpen;
						}}
					>
						{mobileMenuOpen ? 'Close' : 'Menu'}
					</button>
				</div>

				<div id="primary-navigation" class="nav-collapse" class:open={mobileMenuOpen}>
					<nav aria-label="Primary">
						<ul class="nav-list">
							{#each navItems as item (item.href)}
								<li>
									<a
										href={item.href}
										aria-current={page.url.pathname.startsWith(item.href) ? 'page' : undefined}
									>
										<svg class="nav-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											{#if item.icon === 'ring'}
												<circle cx="12" cy="12" r="9" />
												<path d="M12 7v5l3 2" />
											{:else if item.icon === 'check'}
												<path d="M9 11l3 3L22 4" />
												<path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
											{:else if item.icon === 'flag'}
												<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
												<line x1="4" y1="22" x2="4" y2="15" />
											{:else if item.icon === 'plug'}
												<path d="M12 22v-5" />
												<path d="M9 8V2" />
												<path d="M15 8V2" />
												<path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />
											{:else if item.icon === 'spark'}
												<circle cx="12" cy="12" r="9" />
												<path d="M12 8v4l2 2" />
											{:else}
												<line x1="18" y1="20" x2="18" y2="10" />
												<line x1="12" y1="20" x2="12" y2="4" />
												<line x1="6" y1="20" x2="6" y2="14" />
											{/if}
										</svg>
										<span>{item.label}</span>
									</a>
								</li>
							{/each}
						</ul>
					</nav>

					<div class="nav-actions">
						<span class="avatar-pill" title={sessionState.session?.email ?? 'Account'} aria-hidden="true">
							{userInitial}
						</span>
						{#if sessionState.activeTenant}
							<div class="ws-switcher">
								<button
									type="button"
									class="btn btn-outline btn-sm ws-trigger"
									aria-haspopup="menu"
									aria-expanded={switcherOpen}
									aria-controls="workspace-menu"
									onclick={() => {
										switcherOpen = !switcherOpen;
									}}
									onkeydown={(e) => {
										if (e.key === 'Escape') switcherOpen = false;
									}}
								>
									<span>{sessionState.activeTenant.name}</span>
									<span class="tenant-role">({sessionState.session?.role ?? sessionState.activeTenant.role})</span>
									<span aria-hidden="true">▾</span>
								</button>

								{#if switcherOpen}
									<div
										id="workspace-menu"
										class="ws-menu"
										role="menu"
										tabindex="-1"
										onkeydown={(e) => {
											if (e.key === 'Escape') switcherOpen = false;
										}}
									>
										<div class="ws-menu-label">Workspaces</div>
										{#each sessionState.session?.tenants ?? [] as t (t.id)}
											{#if t.id === sessionState.activeTenant.id}
												<div class="ws-item active" role="menuitem">
													<span>{t.name} ({t.role})</span>
													<span class="ws-current">Current</span>
												</div>
											{:else}
												<form method="POST" action="/select-tenant" class="ws-form">
													<input type="hidden" name="tenantId" value={t.id} />
													<input type="hidden" name="redirectTo" value="/dashboard" />
													<button type="submit" class="ws-item ws-btn" role="menuitem">
														<span>{t.name} ({t.role})</span>
														<span>Open</span>
													</button>
												</form>
											{/if}
										{/each}
										<div class="ws-divider"></div>
										<a class="ws-item" role="menuitem" href="/workspaces/new">Create workspace</a>
										<a class="ws-item" role="menuitem" href="/workspaces/join">Join with invite</a>
										{#if sessionState.session?.role === 'admin'}
											<a class="ws-item" role="menuitem" href="/settings/workspace">Workspace settings</a>
										{/if}
									</div>
								{/if}
							</div>
						{:else}
							<a class="switch-link" href="/select-tenant">Workspaces</a>
						{/if}
						<form method="POST" action="/logout">
							<button class="btn btn-outline btn-sm" type="submit">Log out</button>
						</form>
					</div>
				</div>
			</div>
		</header>
	{/if}

	<main id="main-content" class="container main-content">
		<div class="sr-only" aria-live="polite">{switcherAnnouncement}</div>
		{@render children()}
	</main>

	<div class="toast-region" aria-live="polite" aria-atomic="true">
		{#each toastState.items as toast (toast.id)}
			<div class={`toast toast-${toast.kind}`} role="status">
				<span>{toast.message}</span>
				<button
					type="button"
					class="toast-close"
					aria-label="Dismiss notification"
					onclick={() => toastState.dismiss(toast.id)}
				>
					×
				</button>
			</div>
		{/each}
	</div>
</div>

<style>
	.app-shell {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	.top-nav {
		background: var(--hl-surface);
		border-bottom: 1px solid var(--hl-border);
	}

	.nav-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--hl-space-4);
		padding-block: var(--hl-space-3);
	}

	.brand-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: var(--hl-space-2);
		font-weight: 700;
		font-size: 1.125rem;
		color: var(--hl-text);
		text-decoration: none;
		letter-spacing: -0.02em;
	}

	.brand-mark {
		color: var(--hl-primary);
	}

	.menu-toggle {
		display: none;
	}

	.nav-collapse {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex: 1;
		gap: var(--hl-space-4);
	}

	.nav-list {
		display: flex;
		gap: var(--hl-space-1);
		list-style: none;
		margin: 0;
		padding: 0;
		flex-wrap: nowrap;
	}

	.nav-list a {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		text-decoration: none;
		color: var(--hl-text-muted);
		font-weight: 500;
		font-size: 0.875rem;
		padding: 0.38rem 0.6rem;
		border-radius: var(--hl-radius-sm);
		white-space: nowrap;
		transition: background-color 140ms ease, color 140ms ease, transform 90ms ease;
	}

	.nav-list a:active {
		transform: scale(0.98);
	}

	.nav-icon {
		flex-shrink: 0;
		opacity: 0.85;
	}

	.avatar-pill {
		width: 28px;
		height: 28px;
		border-radius: 999px;
		background: var(--hl-info-bg);
		color: var(--hl-info-fg);
		font-size: 0.75rem;
		font-weight: 700;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--hl-border);
	}

	.nav-list a:hover {
		color: var(--hl-text);
		background: var(--hl-surface-muted);
	}

	.nav-list a[aria-current='page'] {
		color: var(--hl-primary);
		background: var(--hl-info-bg);
		font-weight: 600;
	}

	.nav-actions {
		display: flex;
		align-items: center;
		gap: var(--hl-space-2);
		flex-shrink: 0;
		white-space: nowrap;
	}

	.ws-switcher {
		position: relative;
	}

	.ws-menu {
		position: absolute;
		right: 0;
		top: calc(100% + 0.35rem);
		min-width: 240px;
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
		box-shadow: var(--hl-shadow-md);
		padding: var(--hl-space-2);
		z-index: 40;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	.ws-menu-label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--hl-text-muted);
		padding: 0.25rem 0.5rem;
	}

	.ws-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--hl-space-2);
		padding: 0.4rem 0.55rem;
		border-radius: var(--hl-radius-xs);
		font-size: 0.875rem;
		color: var(--hl-text);
		text-decoration: none;
		width: 100%;
		text-align: left;
	}

	.ws-btn {
		background: none;
		border: none;
		font: inherit;
		cursor: pointer;
	}

	.ws-item:hover {
		background: var(--hl-surface-muted);
	}

	.ws-item.active {
		background: var(--hl-info-bg);
		color: var(--hl-info-fg);
		font-weight: 600;
	}

	.ws-current {
		font-size: 0.75rem;
	}

	.ws-divider {
		height: 1px;
		background: var(--hl-border);
		margin: 0.25rem 0;
	}

	.tenant-role {
		font-weight: 500;
		color: var(--hl-text-muted);
	}

	.switch-link {
		font-size: 0.875rem;
		color: var(--hl-text-muted);
		text-decoration: none;
	}

	.switch-link:hover {
		color: var(--hl-primary);
		text-decoration: underline;
	}

	.btn-sm {
		padding: 0.38rem 0.75rem;
		font-size: 0.8125rem;
	}

	@media (max-width: 960px) {
		.nav-inner {
			flex-direction: column;
			align-items: stretch;
		}

		.menu-toggle {
			display: inline-flex;
		}

		.nav-collapse {
			display: none;
			flex-direction: column;
			align-items: stretch;
			padding-top: var(--hl-space-3);
			border-top: 1px solid var(--hl-border);
		}

		.nav-collapse.open {
			display: flex;
		}

		.nav-list {
			flex-direction: column;
		}

		.nav-actions {
			justify-content: space-between;
			padding-top: var(--hl-space-2);
			border-top: 1px solid var(--hl-border);
		}
	}

	.main-content {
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
		max-width: 360px;
	}

	.toast {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--hl-space-3);
		padding: 0.75rem 1rem;
		border-radius: var(--hl-radius-sm);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		box-shadow: var(--hl-shadow-md);
		font-size: 0.875rem;
	}

	.toast-error {
		border-left: 4px solid var(--hl-danger-fg);
	}

	.toast-success {
		border-left: 4px solid var(--hl-success-fg);
	}

	.toast-close {
		background: none;
		border: none;
		color: var(--hl-text-muted);
		font-size: 1.15rem;
		cursor: pointer;
		padding: 0 0.25rem;
		line-height: 1;
	}
</style>
