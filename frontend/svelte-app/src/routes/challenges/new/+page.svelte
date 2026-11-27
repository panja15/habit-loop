<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData } from './$types';

	let { form }: { form: ActionData } = $props();
</script>

<section class="form-card">
	<a class="back-link" href="/challenges">Back to challenges</a>
	<h1>Create challenge</h1>
	{#if form?.error}
		<div class="alert alert-error" role="alert">{form.error}</div>
	{/if}

	<form method="POST" use:enhance class="stack-form">
		<label class="field">
			<span>Title</span>
			<input type="text" name="title" required value={form?.title ?? ''} />
		</label>

		<label class="field">
			<span>Description</span>
			<textarea name="description" rows="3">{form?.description ?? ''}</textarea>
		</label>

		<div class="row">
			<label class="field">
				<span>Visibility</span>
				<select name="visibility">
					<option value="private">Private (workspace)</option>
					<option value="public">Public</option>
				</select>
			</label>
			<label class="field">
				<span>Target completions</span>
				<input type="number" name="targetCount" min="1" value="10" required />
			</label>
		</div>

		<div class="row">
			<label class="field">
				<span>Start date</span>
				<input type="date" name="startDate" required />
			</label>
			<label class="field">
				<span>End date</span>
				<input type="date" name="endDate" required />
			</label>
		</div>

		<label class="field">
			<span>Timezone</span>
			<input type="text" name="timezone" value="UTC" required />
		</label>

		<div class="actions">
			<button class="btn btn-primary" type="submit">Create challenge</button>
			<a class="btn btn-outline" href="/challenges">Cancel</a>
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
