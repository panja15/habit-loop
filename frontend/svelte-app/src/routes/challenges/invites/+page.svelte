<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section>
	<a class="back-link" href="/challenges">← Back to challenges</a>
	<h1>Challenge invites</h1>

	{#if form?.error}
		<div class="alert-error" role="alert">{form.error}</div>
	{/if}
	{#if form?.successMessage}
		<div class="alert-success" role="status">{form.successMessage}</div>
	{/if}

	{#if data.invites.length === 0}
		<p class="muted">You have no pending challenge invites.</p>
	{:else}
		<ul class="invite-list">
			{#each data.invites as invite (invite.id)}
				<li class="invite-card">
					<div>
						<strong>{invite.challengeTitle ?? invite.challengeId}</strong>
						<div class="muted">Status: {invite.status}</div>
					</div>
					{#if invite.status === 'pending'}
						<div class="actions">
							<form method="POST" action="?/accept" use:enhance>
								<input type="hidden" name="inviteId" value={invite.id} />
								<button class="btn-primary" type="submit">Accept</button>
							</form>
							<form method="POST" action="?/reject" use:enhance>
								<input type="hidden" name="inviteId" value={invite.id} />
								<button class="btn-outline" type="submit">Reject</button>
							</form>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.back-link {
		font-size: 0.875rem;
		color: var(--hl-color-text-muted);
	}

	.invite-list {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.invite-card {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: var(--hl-space-4);
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
	}

	.actions {
		display: flex;
		gap: var(--hl-space-2);
	}

	.btn-primary {
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		border: none;
		padding: 0.45rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		cursor: pointer;
	}

	.btn-outline {
		border: 1px solid var(--hl-color-border);
		background: var(--hl-color-surface);
		padding: 0.45rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		cursor: pointer;
	}

	.alert-error {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-danger);
		color: var(--hl-color-danger);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-3);
	}

	.alert-success {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-success);
		color: var(--hl-color-success);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-3);
	}

	.muted {
		color: var(--hl-color-text-muted);
	}
</style>
