<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="detail-head">
	<div>
		<a class="back-link" href="/activities">Back to activities</a>
		<h1>{data.activity.name}</h1>
		<p class="muted">{data.activity.description ?? 'No description added.'}</p>
	</div>
	<form method="POST" action="?/archive" use:enhance>
		<button class="btn btn-danger" type="submit" disabled={data.activity.status === 'archived'}>
			{data.activity.status === 'archived' ? 'Archived' : 'Archive habit'}
		</button>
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
		<h2>Record log</h2>
		<form method="POST" action="?/log" use:enhance class="stack-form">
			<label class="field">
				<span>Status</span>
				<select name="status">
					<option value="completed">Completed</option>
					<option value="missed">Missed</option>
				</select>
			</label>
			<label class="field">
				<span>Notes (optional)</span>
				<input type="text" name="notes" placeholder="Steady pace, felt strong" />
			</label>
			<button class="btn btn-primary" type="submit">Record log</button>
		</form>

		<h3 class="subhead">Recent logs</h3>
		{#if data.logs.length === 0}
			<p class="muted">No logs recorded yet.</p>
		{:else}
			<ul class="ledger-list">
				{#each data.logs as log (log.id)}
					<li class="ledger-row">
						<div>
							<span class={`status-badge status-${log.status}`}>
								{log.status === 'completed' ? 'Completed' : 'Missed'}
							</span>
							{#if log.notes}
								<div class="muted note-text">{log.notes}</div>
							{/if}
						</div>
						<span class="muted tnum time-text">{log.occurredAt.slice(0, 16).replace('T', ' ')} UTC</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="panel">
		<h2>Schedule</h2>
		<form method="POST" action="?/updateSchedule" use:enhance class="stack-form">
			<label class="field">
				<span>Frequency</span>
				<select name="frequency" value={data.activity.schedule?.frequency ?? 'daily'}>
					<option value="daily">Daily</option>
					<option value="weekly">Weekly</option>
					<option value="custom">Custom</option>
				</select>
			</label>
			<label class="field">
				<span>Time of day</span>
				<input type="time" name="timeOfDay" value={data.activity.schedule?.timeOfDay ?? ''} />
			</label>
			<label class="field">
				<span>Timezone</span>
				<input type="text" name="timezone" value={data.activity.schedule?.timezone ?? 'UTC'} />
			</label>
			<label class="field">
				<span>Start date</span>
				<input
					type="date"
					name="startDate"
					required
					value={data.activity.schedule?.startDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)}
				/>
			</label>
			<button class="btn btn-primary" type="submit">Save schedule</button>
		</form>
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

	.ledger-list {
		list-style: none;
		padding: 0;
		margin: 0;
		border-top: 1px solid var(--hl-border);
	}

	.ledger-row {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: var(--hl-space-2);
		padding-block: var(--hl-space-2);
		border-bottom: 1px solid var(--hl-border);
	}

	.note-text,
	.time-text {
		font-size: 0.8125rem;
		margin-top: 0.2rem;
	}

	.status-badge {
		display: inline-block;
		font-size: 0.75rem;
		font-weight: 600;
		padding: 0.15rem 0.5rem;
		border-radius: var(--hl-radius-xs);
	}

	.status-completed {
		background: var(--hl-success-bg);
		color: var(--hl-success-fg);
	}

	.status-missed {
		background: var(--hl-danger-bg);
		color: var(--hl-danger-fg);
	}
</style>
