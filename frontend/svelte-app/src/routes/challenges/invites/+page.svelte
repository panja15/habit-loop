<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section>
	<a class="back-link" href="/challenges">Back to challenges</a>
	<h1>Challenge invites</h1>

	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}
	{#if form?.successMessage}
		<div class="alert alert-success" role="status">{form.successMessage}</div>
	{/if}

	{#if data.unavailable}
		<div class="empty-panel" role="status">
			<h2>Invites are unavailable right now</h2>
			<p class="muted">We could not load challenge invites from the server. Please try again in a moment.</p>
			<button type="button" class="btn btn-primary" onclick={() => void invalidateAll()}>
				Retry
			</button>
		</div>
	{:else if data.invites.length === 0}
		<div class="empty-panel">
			<h2>No pending invites</h2>
			<p class="muted">When a teammate invites you to a challenge, it will appear here.</p>
			<a class="btn btn-outline" href="/challenges">Browse challenges</a>
		</div>
	{:else}
		<ul class="invite-list">
			{#each data.invites as invite (invite.id)}
				<li class="invite-row">
					<div>
						<strong>{invite.challengeTitle ?? invite.challengeId}</strong>
						<div class="muted">Status: {invite.status}</div>
					</div>
					{#if invite.status === 'pending'}
						<div class="actions">
							<form method="POST" action="?/accept" use:enhance>
								<input type="hidden" name="inviteId" value={invite.id} />
								<button class="btn btn-primary" type="submit">Accept invite</button>
							</form>
							<form method="POST" action="?/reject" use:enhance>
								<input type="hidden" name="inviteId" value={invite.id} />
								<button class="btn btn-outline" type="submit">Decline</button>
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
		display: inline-block;
		margin-bottom: var(--hl-space-2);
		font-size: 0.875rem;
		color: var(--hl-text-muted);
	}

	.invite-list {
		list-style: none;
		padding: 0;
		margin: 0;
		border-top: 1px solid var(--hl-border);
	}

	.invite-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--hl-space-3);
		padding: var(--hl-space-4) var(--hl-space-2);
		border-bottom: 1px solid var(--hl-border);
		flex-wrap: wrap;
	}

	.actions {
		display: flex;
		gap: var(--hl-space-2);
	}

	.empty-panel {
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}
</style>
