<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
</script>

<section class="form-card">
	<a class="back-link" href="/activities">Back to activities</a>
	<h1>Add habit</h1>
	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	<form method="POST" use:enhance class="stack-form">
		<label class="field">
			<span>Habit name</span>
			<input type="text" name="name" required value={form?.name ?? ''} />
		</label>

		<label class="field">
			<span>Category</span>
			<input type="text" name="category" placeholder="fitness, focus, mindfulness" value={form?.category ?? ''} />
		</label>

		<label class="field">
			<span>Description</span>
			<textarea name="description" rows="3">{form?.description ?? ''}</textarea>
		</label>

		<fieldset class="schedule-box">
			<legend>Optional schedule</legend>
			<div class="row">
				<label class="field">
					<span>Frequency</span>
					<select name="frequency">
						<option value="">None</option>
						<option value="daily">Daily</option>
						<option value="weekly">Weekly</option>
					</select>
				</label>
				<label class="field">
					<span>Start date</span>
					<input type="date" name="startDate" />
				</label>
			</div>
			<div class="row">
				<label class="field">
					<span>Time of day (UTC)</span>
					<input type="time" name="timeOfDay" />
				</label>
				<label class="field">
					<span>Timezone</span>
					<input type="text" name="timezone" value="UTC" />
				</label>
			</div>
		</fieldset>

		<div class="actions">
			<button class="btn btn-primary" type="submit">Add habit</button>
			<a class="btn btn-outline" href="/activities">Cancel</a>
		</div>
	</form>
</section>

<style>
	.form-card {
		max-width: 600px;
		margin: 0 auto;
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}

	.back-link {
		display: inline-block;
		margin-bottom: var(--hl-space-2);
		font-size: 0.875rem;
		color: var(--hl-text-muted);
	}

	.stack-form {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.schedule-box {
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-sm);
		padding: var(--hl-space-3);
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
		background: var(--hl-surface-muted);
	}

	.schedule-box legend {
		font-weight: 600;
		font-size: 0.875rem;
		padding-inline: var(--hl-space-1);
	}

	.row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-3);
	}

	@media (max-width: 540px) {
		.row {
			grid-template-columns: 1fr;
		}
	}

	.actions {
		display: flex;
		gap: var(--hl-space-3);
	}
</style>
