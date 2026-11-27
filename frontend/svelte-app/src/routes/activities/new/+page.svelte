<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
</script>

<section class="form-card">
	<h1>New activity</h1>
	{#if form?.error}
		<div class="alert-error" role="alert">{form.error}</div>
	{/if}

	<form method="POST" use:enhance class="stack-form">
		<label class="field">
			<span>Name</span>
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
			<legend>Optional initial schedule</legend>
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
					<span>Time of day</span>
					<input type="time" name="timeOfDay" />
				</label>
				<label class="field">
					<span>Timezone</span>
					<input type="text" name="timezone" value="UTC" />
				</label>
			</div>
		</fieldset>

		<div class="actions">
			<button class="btn-primary" type="submit">Create activity</button>
			<a class="btn-outline" href="/activities">Cancel</a>
		</div>
	</form>
</section>

<style>
	.form-card {
		max-width: 600px;
		margin: 0 auto;
		padding: var(--hl-space-5);
		background: var(--hl-color-surface);
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-lg);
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
	.field textarea,
	.field select {
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-sm);
		font: inherit;
	}

	.schedule-box {
		border: 1px solid var(--hl-color-border);
		border-radius: var(--hl-radius-md);
		padding: var(--hl-space-3);
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-2);
	}

	.row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-3);
	}

	.actions {
		display: flex;
		gap: var(--hl-space-3);
	}

	.btn-primary {
		background: var(--hl-color-primary);
		color: var(--hl-color-surface);
		border: none;
		padding: 0.55rem 1rem;
		border-radius: var(--hl-radius-sm);
		font-weight: 600;
		cursor: pointer;
	}

	.btn-outline {
		border: 1px solid var(--hl-color-border);
		padding: 0.55rem 1rem;
		border-radius: var(--hl-radius-sm);
		text-decoration: none;
		color: var(--hl-color-text);
	}

	.alert-error {
		padding: var(--hl-space-3);
		border: 1px solid var(--hl-color-danger);
		color: var(--hl-color-danger);
		border-radius: var(--hl-radius-sm);
		margin-bottom: var(--hl-space-3);
	}
</style>
