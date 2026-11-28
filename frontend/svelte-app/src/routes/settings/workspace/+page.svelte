<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let copied = $state(false);

	async function copyInviteLink(link: string): Promise<void> {
		if (typeof navigator !== 'undefined' && navigator.clipboard) {
			await navigator.clipboard.writeText(link);
			copied = true;
			setTimeout(() => {
				copied = false;
			}, 2500);
		}
	}
</script>

<section class="page-header">
	<div>
		<h1>Workspace settings</h1>
		<p class="muted">Manage workspace members, roles, and email-bound invites.</p>
	</div>
	<a class="btn btn-outline" href="/select-tenant">All workspaces</a>
</section>

{#if form?.error}
	<div class="alert alert-error" role="alert">{form.error}</div>
{/if}
{#if form?.successMessage}
	<div class="alert alert-success" role="status">{form.successMessage}</div>
{/if}
{#if form?.inviteLink}
	<div class="invite-banner" role="alert">
		<strong>Invite link for {form.invitedEmail} (shown once):</strong>
		<code>{form.inviteLink}</code>
		<button
			type="button"
			class="btn btn-outline"
			onclick={() => form?.inviteLink && void copyInviteLink(form.inviteLink)}
		>
			{copied ? 'Copied' : 'Copy invite link'}
		</button>
	</div>
{/if}

<div class="grid-two">
	<section class="panel">
		<h2>Members ({data.members.length})</h2>
		<ul class="ledger-list">
			{#each data.members as member (member.userId)}
				<li class="ledger-row">
					<div class="member-info">
						<strong>{member.email}</strong>
						<span class="muted meta-line">
							{member.userId === data.currentUserId ? 'You · ' : ''}{member.role}
						</span>
					</div>
					<div class="row-actions">
						<form method="POST" action="?/updateRole" use:enhance class="inline-form">
							<input type="hidden" name="userId" value={member.userId} />
							<select name="role" aria-label={`Role for ${member.email}`} value={member.role}>
								<option value="member">Member</option>
								<option value="admin">Admin</option>
							</select>
							<button class="btn btn-outline" type="submit">Update role</button>
						</form>
						<form method="POST" action="?/removeMember" use:enhance>
							<input type="hidden" name="userId" value={member.userId} />
							<button class="btn btn-danger" type="submit">Remove</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>
	</section>

	<section class="panel">
		<h2>Invite member</h2>
		<form method="POST" action="?/invite" use:enhance class="stack-form">
			<label class="field">
				<span>Email address</span>
				<input type="email" name="email" required placeholder="teammate@example.com" />
			</label>
			<label class="field">
				<span>Role</span>
				<select name="role">
					<option value="member">Member</option>
					<option value="admin">Admin</option>
				</select>
			</label>
			<button class="btn btn-primary" type="submit">Create invite link</button>
		</form>

		<h3 class="subhead">Pending invites ({data.invites.length})</h3>
		{#if data.invites.length === 0}
			<p class="muted">No pending invites.</p>
		{:else}
			<ul class="ledger-list">
				{#each data.invites as invite (invite.id)}
					<li class="ledger-row">
						<div>
							<strong>{invite.email}</strong>
							<div class="muted meta-line tnum">
								{invite.role} · Expires {invite.expiresAt.slice(0, 10)}
							</div>
						</div>
						<form method="POST" action="?/revokeInvite" use:enhance>
							<input type="hidden" name="inviteId" value={invite.id} />
							<button class="btn btn-outline" type="submit">Revoke</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.page-header {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: var(--hl-space-3);
		flex-wrap: wrap;
		margin-bottom: var(--hl-space-4);
	}

	.page-header h1 {
		margin-bottom: var(--hl-space-1);
	}

	.page-header p {
		margin: 0;
	}

	.grid-two {
		display: grid;
		grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
		gap: var(--hl-space-4);
		align-items: start;
	}

	@media (max-width: 860px) {
		.grid-two {
			grid-template-columns: 1fr;
		}
	}

	.ledger-list {
		list-style: none;
		padding: 0;
		margin: 0;
		border-top: 1px solid var(--hl-border);
	}

	.ledger-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--hl-space-3);
		padding-block: var(--hl-space-3);
		border-bottom: 1px solid var(--hl-border);
		flex-wrap: wrap;
	}

	.member-info {
		display: flex;
		flex-direction: column;
	}

	.meta-line {
		font-size: 0.8125rem;
	}

	.row-actions,
	.inline-form {
		display: flex;
		align-items: center;
		gap: var(--hl-space-2);
		flex-wrap: wrap;
	}

	.inline-form select {
		padding: 0.4rem 0.6rem;
		border-radius: var(--hl-radius-xs);
		border: 1px solid var(--hl-border);
		background: var(--hl-surface);
		color: var(--hl-text);
		font: inherit;
	}

	.stack-form {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.subhead {
		margin-top: var(--hl-space-5);
		margin-bottom: var(--hl-space-2);
	}

	.invite-banner {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--hl-space-2);
		padding: var(--hl-space-4);
		border: 2px solid var(--hl-info-fg);
		background: var(--hl-info-bg);
		color: var(--hl-info-fg);
		border-radius: var(--hl-radius-md);
		margin-bottom: var(--hl-space-4);
	}

	.invite-banner code {
		font-family: var(--hl-font-mono);
		padding: 0.45rem 0.65rem;
		background: var(--hl-surface);
		color: var(--hl-text);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-xs);
		word-break: break-all;
	}
</style>
