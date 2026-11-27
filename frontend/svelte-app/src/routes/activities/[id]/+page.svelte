<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>

<section class="detail-head">
	<div>
		<a class="back-link" href="/activities">← Back to activities</a>
		<h1>{data.activity.name}</h1>
		<p class="muted">{data.activity.description ?? 'No description provided.'}</p>
	</div>
	<form method="POST" action="?/archive" use:enhance>
		<button class="btn-danger" type="submit" disabled={data.activity.status === 'archived'}>
			{data.activity.status === 'archived' ? 'Archived' : 'Archive activity'}
		</button>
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
		<h2>Log progress</h2>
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
				<input type="text" name="notes" placeholder="Felt energetic" />
			</label>
			<button class="btn-primary" type="submit">Save log</button>
		</form>

		<h3>Recent logs</h3>
		{#if data.logs.length === 0}
			<p class="muted">No logs yet.</p>
		{:else}
			<ul class="log-list">
				{#each data.logs as log (log.id)}
					<li>
						<strong>{log.status}</strong> — <span class="muted">{log.occurredAt}</span>
						{#if log.notes}
							<div class="muted">{log.notes}</div>
						{/if}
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
			<button class="btn-primary" type="submit">Update schedule</button>
		</form>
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

	.btn-danger {
		background: var(--hl-color-danger);
		color: var(--hl-color-surface);
		border: none;
		padding: 0.5rem 0.9rem;
		border-radius: var(--hl-radius-sm);
		cursor: pointer;
	}

	.log-list {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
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
