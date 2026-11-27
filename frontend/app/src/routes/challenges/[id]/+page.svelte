<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="detail-head">
	<div>
		<a class="back-link" href="/challenges">← Back to challenges</a>
		<h1>{data.challenge.title}</h1>
		<p class="muted">{data.challenge.description ?? 'No description'}</p>
		<p class="muted">
			Visibility: <strong>{data.challenge.visibility}</strong> · Target:
			<strong>{data.challenge.targetCount}</strong> ·
			{data.challenge.startDate.slice(0, 10)} → {data.challenge.endDate.slice(0, 10)}
		</p>
	</div>
	<form method="POST" action="?/leave" use:enhance>
		<button class="btn-outline" type="submit">Leave challenge</button>
	</form>
</section>

{#if form?.error}
	<div class="alert-error" role="alert">{form.error}</div>
{/if}
{#if form?.successMessage}
	<div class="alert-success" role="status">{form.successMessage}</div>
{/if}

<div class="grid-two">
	<section class="panel">
		<h2>Join challenge</h2>
		{#if data.activities.length === 0}
			<p class="muted">Create an active activity before joining.</p>
		{:else}
			<form method="POST" action="?/join" use:enhance class="stack-form">
				<label class="field">
					<span>Link activity</span>
					<select name="activityId" required>
						{#each data.activities as activity (activity.id)}
							<option value={activity.id}>{activity.name}</option>
						{/each}
					</select>
				</label>
				<button class="btn-primary" type="submit">Join challenge</button>
			</form>
		{/if}

		<h3>Invite participant</h3>
		<p class="muted">Enter the target user UUID (no directory lookup endpoint is exposed).</p>
		<form method="POST" action="?/invite" use:enhance class="stack-form">
			<label class="field">
				<span>Invited user UUID</span>
				<input type="text" name="invitedUserId" required placeholder="00000000-0000-0000-0000-000000000000" />
			</label>
			<button class="btn-outline" type="submit">Send invite</button>
		</form>
	</section>

	<section class="panel">
		<h2>Leaderboard</h2>
		{#if data.leaderboard.length === 0}
			<p class="muted">No leaderboard entries yet.</p>
		{:else}
			<ol class="board">
				{#each data.leaderboard as row (row.userId)}
					<li>
						<span>{row.userId}</span>
						<strong>{row.completedCount}</strong>
					</li>
				{/each}
			</ol>
		{/if}

		<h3>Participants ({data.participants.length})</h3>
		<ul class="participant-list">
			{#each data.participants as p (p.userId)}
				<li>{p.userId}</li>
			{/each}
		</ul>
	</section>
</div>

<style>
	.detail-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		margin-bottom: var(--hl-space-4);
	}

	.back-link {
		font-size: 0.875rem;
		color: var(--hl-color-text-muted);
	}

	.grid-two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-4);
	}

	@media (max-width: 760px) {
		.grid-two {
			grid-template-columns: 1fr;
		}
	}

	.panel {
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
		padding: var(--hl-space-4);
	}

	.stack-form {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-1);
	}

	.field input,
	.field select {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-sm);
		font: inherit;
	}

	.btn-primary {
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		border: none;
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.btn-outline {
		border: 1px solid var(--hl-color-border);
		background: var(--hl-color-surface);
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		cursor: pointer;
	}

	.board {
		padding-left: 1.25rem;
	}

	.board li {
		display: flex;
		justify-content: space-between;
		padding-block: 0.25rem;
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
