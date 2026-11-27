<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
</script>

<section class="auth-card" aria-labelledby="register-heading">
	<h1 id="register-heading">Create your HabitLoop account</h1>
	<p class="subtitle">Start a workspace or join an existing tenant.</p>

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
			<input
				type="password"
				name="password"
				required
				minlength="8"
				autocomplete="new-password"
			/>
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
			<span>Workspace / Tenant name (optional)</span>
			<input type="text" name="tenantName" value={form?.tenantName ?? ''} />
		</label>

		<button class="btn-primary" type="submit">Create account</button>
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
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-lg);
		box-shadow: var(--hl-shadow-sm);
	}

	h1 {
		margin: 0 0 var(--hl-space-2);
		font-size: 1.5rem;
	}

	.subtitle {
		margin: 0 0 var(--hl-space-4);
		color: var(--hl-color-text-muted);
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

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-1);
	}

	.field input {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-sm);
		font: inherit;
	}

	.btn-primary {
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		border: none;
		border-radius: var(--hl-radius-sm);
		padding: 0.6rem 1rem;
		font-weight: 600;
		cursor: pointer;
	}

	.alert-error {
		padding: var(--hl-space-3);
		border-radius: var(--hl-radius-sm);
		border: 1px solid var(--hl-color-danger);
		color: var(--hl-color-danger);
		margin-bottom: var(--hl-space-3);
	}

	.auth-footer {
		margin-top: var(--hl-space-4);
		font-size: 0.9rem;
		color: var(--hl-color-text-muted);
	}
</style>
