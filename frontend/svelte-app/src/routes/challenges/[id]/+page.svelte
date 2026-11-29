<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="detail-head">
	<div>
		<a class="back-link" href="/challenges">Back to challenges</a>
		<h1>{data.challenge.title}</h1>
		<p class="muted">{data.challenge.description ?? 'No description added.'}</p>
		<p class="muted tnum">
			Visibility: <strong>{data.challenge.visibility}</strong> · Target:
			<strong>{data.challenge.targetCount}</strong> ·
			{data.challenge.startDate.slice(0, 10)} to {data.challenge.endDate.slice(0, 10)}
		</p>
	</div>
	<form method="POST" action="?/leave" use:enhance>
		<button class="btn btn-outline" type="submit">Leave challenge</button>
	</form>
</section>

{#if form?.error}
	<div class="alert alert-error" role="alert">{form.error}</div>
{/if}
{#if form?.successMessage}
	<div class="alert alert-success" role="status">{form.successMessage}</div>
{/if}

<div class="grid-two">
	<section class="panel">
		<h2>Join challenge</h2>
		{#if data.activities.length === 0}
			<p class="muted">Add an active habit before joining a challenge.</p>
		{:else}
			<form method="POST" action="?/join" use:enhance class="stack-form">
				<label class="field">
					<span>Link habit</span>
					<select name="activityId" required>
						{#each data.activities as activity (activity.id)}
							<option value={activity.id}>{activity.name}</option>
						{/each}
					</select>
				</label>
				<button class="btn btn-primary" type="submit">Join challenge</button>
			</form>
		{/if}

		<h3 class="subhead">Invite participant</h3>
		<p class="muted">Enter the target user UUID (user lookup is not exposed by the backend).</p>
		<form method="POST" action="?/invite" use:enhance class="stack-form">
			<label class="field">
				<span>Invited user UUID</span>
				<input type="text" name="invitedUserId" required placeholder="00000000-0000-0000-0000-000000000000" />
			</label>
			<button class="btn btn-secondary" type="submit">Send invite</button>
		</form>
	</section>

	<section class="panel">
		<h2>Leaderboard</h2>
		{#if data.leaderboard.length === 0}
			<p class="muted">No completions logged in this challenge yet.</p>
		{:else}
			<ol class="board tnum">
				{#each data.leaderboard as row (row.userId)}
					<li class:you-row={row.userId === data.currentUserId}>
						<span>
							{row.userId === data.currentUserId ? 'You' : row.userId}
							{#if row.userId === data.currentUserId}
								<span class="you-badge">You</span>
							{/if}
						</span>
						<strong>{row.completedCount}</strong>
					</li>
				{/each}
			</ol>
		{/if}

		<h3 class="subhead">Participants ({data.participants.length})</h3>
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
		gap: var(--hl-space-4);
		flex-wrap: wrap;
		margin-bottom: var(--hl-space-4);
	}

	.back-link {
		display: inline-block;
		margin-bottom: var(--hl-space-2);
		font-size: 0.875rem;
		color: var(--hl-text-muted);
	}

	.grid-two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-4);
		align-items: start;
	}

	@media (max-width: 760px) {
		.grid-two {
			grid-template-columns: 1fr;
		}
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

	.board {
		padding-left: 1.25rem;
		margin: 0;
	}

	.board li {
		display: flex;
		justify-content: space-between;
		padding: var(--hl-space-2);
		border-bottom: 1px solid var(--hl-border);
	}

	.board li.you-row {
		background: var(--hl-info-bg);
		border-radius: var(--hl-radius-xs);
		font-weight: 600;
	}

	.you-badge {
		margin-left: 0.4rem;
		font-size: 0.72rem;
		padding: 0.1rem 0.45rem;
		border-radius: var(--hl-radius-xs);
		background: var(--hl-primary);
		color: var(--hl-primary-fg);
	}

	.participant-list {
		list-style: none;
		padding: 0;
		margin: 0;
		color: var(--hl-text-muted);
		font-size: 0.875rem;
	}
</style>
