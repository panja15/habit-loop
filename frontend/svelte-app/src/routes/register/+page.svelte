<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
</script>

<section class="auth-card" aria-labelledby="register-heading">
	<div class="auth-brand">
		<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
			<circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2.5" opacity="0.25" />
			<path
				d="M12 3a9 9 0 1 1-6.36 2.64"
				stroke="currentColor"
				stroke-width="2.5"
				stroke-linecap="round"
			/>
		</svg>
		<span>HabitLoop</span>
	</div>

	<h1 id="register-heading">Create your HabitLoop account</h1>
	<p class="subtitle">Start a workspace to track habits, streaks, and team challenges.</p>

	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	<form method="POST" use:enhance class="auth-form">
		<label class="field">
			<span>Email</span>
			<input type="email" name="email" required autocomplete="email" value={form?.email ?? ''} />
		</label>

		<label class="field">
			<span>Password (8+ characters)</span>
			<input type="password" name="password" required minlength="8" autocomplete="new-password" />
		</label>

		<div class="row">
			<label class="field">
				<span>First name</span>
				<input type="text" name="firstName" value={form?.firstName ?? ''} />
			</label>
			<label class="field">
				<span>Last name</span>
				<input type="text" name="lastName" value={form?.lastName ?? ''} />
			</label>
		</div>

		<label class="field">
			<span>Workspace name</span>
			<input type="text" name="tenantName" required placeholder="e.g. Personal Loop" value={form?.tenantName ?? ''} />
		</label>

		<button class="btn btn-primary" type="submit">Create account</button>
	</form>

	<p class="auth-footer">
		Already have an account? <a href="/login">Sign in</a>
	</p>
</section>

<style>
	.auth-card {
		max-width: 480px;
		margin: var(--hl-space-6) auto;
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-lg);
		box-shadow: var(--hl-shadow-sm);
	}

	.auth-brand {
		display: inline-flex;
		align-items: center;
		gap: var(--hl-space-2);
		font-weight: 700;
		color: var(--hl-primary);
		margin-bottom: var(--hl-space-3);
	}

	h1 {
		margin-bottom: var(--hl-space-2);
		font-size: 1.5rem;
	}

	.subtitle {
		margin: 0 0 var(--hl-space-4);
		color: var(--hl-text-muted);
	}

	.auth-form {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-3);
	}

	@media (max-width: 480px) {
		.row {
			grid-template-columns: 1fr;
		}
	}

	.auth-footer {
		margin: var(--hl-space-4) 0 0;
		font-size: 0.9rem;
		color: var(--hl-text-muted);
	}
</style>
