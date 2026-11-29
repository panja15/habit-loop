<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';
	import { getToastState } from '$lib/state/toast.svelte';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const toast = getToastState();

	let applyTarget = $state<(typeof data.recommendations)[number] | null>(null);
	let applyDialogEl = $state<HTMLDialogElement | null>(null);

	$effect(() => {
		if (applyTarget && applyDialogEl && !applyDialogEl.open) {
			applyDialogEl.showModal();
		} else if (!applyTarget && applyDialogEl?.open) {
			applyDialogEl.close();
		}
	});

	$effect(() => {
		if (form?.successMessage) {
			toast.push('success', form.successMessage);
			applyTarget = null;
		} else if (form?.error) {
			toast.push('error', form.error);
		}
	});

	function parseHour(schedule: Record<string, unknown> | null | undefined): number | null {
		if (!schedule || typeof schedule.timeOfDay !== 'string') return null;
		const match = /^(\d{1,2}):/.exec(schedule.timeOfDay);
		if (!match?.[1]) return null;
		const h = Number.parseInt(match[1], 10);
		return h >= 0 && h <= 23 ? h : null;
	}

	function hourAngle(hour: number): number {
		return (hour / 24) * 360 - 90;
	}

	function polar(cx: number, cy: number, r: number, hour: number): { x: number; y: number } {
		const rad = (hourAngle(hour) * Math.PI) / 180;
		return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
	}

	function formatSchedule(schedule: Record<string, unknown> | null | undefined): string {
		if (!schedule) return 'No schedule set';
		const freq = typeof schedule.frequency === 'string' ? schedule.frequency : 'daily';
		const time = typeof schedule.timeOfDay === 'string' ? schedule.timeOfDay : 'anytime';
		const tz = typeof schedule.timezone === 'string' ? schedule.timezone : 'UTC';
		return `${freq} · ${time} ${tz}`;
	}

	function extractEvidenceBars(evidence: Record<string, unknown> | null | undefined): Array<{ label: string; count: number; pct: number }> {
		if (!evidence) return [];
		const raw = (evidence.byHour ?? evidence.hourCounts ?? evidence.topHours) as unknown;
		const entries: Array<{ label: string; count: number }> = [];
		if (Array.isArray(raw)) {
			for (const item of raw) {
				if (item && typeof item === 'object' && 'hour' in item && 'completed' in item) {
					entries.push({
						label: `${String((item as { hour: number }).hour).padStart(2, '0')}:00`,
						count: Number((item as { completed: number }).completed)
					});
				}
			}
		} else if (raw && typeof raw === 'object') {
			for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
				const count = Number(v);
				if (count > 0) {
					entries.push({ label: `${k.padStart(2, '0')}:00`, count });
				}
			}
		}
		entries.sort((a, b) => b.count - a.count);
		const top = entries.slice(0, 5);
		const max = Math.max(1, ...top.map((e) => e.count));
		return top.map((e) => ({ ...e, pct: Math.round((e.count / max) * 100) }));
	}
</script>

<section class="page-header">
	<div>
		<h1>Recommendations</h1>
		<p class="muted tnum">
			Schedule adjustments based on your recent completion cadence.
			{#if data.meta.lastGeneratedAt}
				Last generated: {data.meta.lastGeneratedAt.slice(0, 19).replace('T', ' ')} UTC
			{/if}
		</p>
	</div>
	<form method="POST" action="?/refresh" use:enhance>
		<button class="btn btn-primary" type="submit">Refresh suggestions</button>
	</form>
</section>

{#if data.meta.stale}
	<div class="alert alert-warn" role="status">
		Suggestions may be outdated compared to recent logs. Refresh suggestions to regenerate.
	</div>
{/if}

{#if form?.error}
	<div class="alert alert-error" role="alert">
		{form.error}
		{#if 'outdated' in form && form.outdated}
			<span> Use Refresh suggestions above to generate an updated schedule.</span>
		{/if}
	</div>
{/if}
{#if form?.successMessage}
	<div class="alert alert-success" role="status">{form.successMessage}</div>
{/if}

{#if data.recommendations.length === 0}
	<div class="empty-panel">
		{#if !data.meta.lastGeneratedAt}
			<h2>No suggestions generated yet</h2>
			<p class="muted">
				Nothing has been generated yet. Log a few habit completions and click Refresh suggestions to analyze your schedule.
			</p>
		{:else}
			<h2>No {data.status} suggestions</h2>
			<p class="muted">
				Log more habit completions or click Refresh suggestions to check for schedule improvements.
			</p>
		{/if}
	</div>
{:else}
	<div class="rec-list">
		{#each data.recommendations as rec (rec.id)}
			<article class="rec-card">
				<div class="rec-head">
					<h2>{rec.activityName ?? rec.activityId}</h2>
					<span class="badge">{rec.status}</span>
				</div>
				{#if rec.summary}
					<p>{rec.summary}</p>
				{/if}
				{#if rec.rationale}
					<p class="muted">{rec.rationale}</p>
				{/if}

				<div class="rec-body">
					{#if parseHour(rec.currentSchedule) !== null || parseHour(rec.proposedSchedule) !== null}
						{@const curH = parseHour(rec.currentSchedule)}
						{@const propH = parseHour(rec.proposedSchedule)}
						<div class="dial-wrap" aria-hidden="true">
							<svg viewBox="0 0 110 110" class="dial-svg">
								<circle cx="55" cy="55" r="42" class="dial-ring" fill="none" stroke-width="6" />
								<text x="55" y="10" text-anchor="middle" class="dial-label">00</text>
								<text x="99" y="58" text-anchor="middle" class="dial-label">06</text>
								<text x="55" y="106" text-anchor="middle" class="dial-label">12</text>
								<text x="11" y="58" text-anchor="middle" class="dial-label">18</text>
								{#if curH !== null}
									{@const p = polar(55, 55, 42, curH)}
									<line x1="55" y1="55" x2={p.x} y2={p.y} class="dial-cur" stroke-width="2.5" />
									<circle cx={p.x} cy={p.y} r="4.5" class="dial-cur-dot" />
								{/if}
								{#if propH !== null}
									{@const p2 = polar(55, 55, 42, propH)}
									<line x1="55" y1="55" x2={p2.x} y2={p2.y} class="dial-prop" stroke-width="2.5" />
									<circle cx={p2.x} cy={p2.y} r="5" class="dial-prop-dot" />
								{/if}
							</svg>
						</div>
					{/if}

					<div class="diff-grid">
						<div class="diff-box">
							<h3>Before</h3>
							<p class="tnum">{formatSchedule(rec.currentSchedule)}</p>
						</div>
						<div class="diff-box diff-proposed">
							<h3>After (suggested)</h3>
							<p class="tnum">{formatSchedule(rec.proposedSchedule)}</p>
						</div>
					</div>
				</div>

				{#if rec.evidence}
					{@const bars = extractEvidenceBars(rec.evidence)}
					{#if bars.length > 0}
						<div class="evidence-bars" aria-label="Completion timing evidence">
							<h3>Evidence (UTC hours)</h3>
							{#each bars as bar (bar.label)}
								<div class="bar-row tnum">
									<span class="bar-label">{bar.label}</span>
									<div class="bar-track">
										<div class="bar-fill" style={`width: ${bar.pct}%`}></div>
									</div>
									<span class="bar-count">{bar.count}</span>
								</div>
							{/each}
						</div>
					{/if}
				{/if}

				{#if rec.status === 'pending'}
					<div class="actions">
						<button
							type="button"
							class="btn btn-primary"
							onclick={() => {
								applyTarget = rec;
							}}
						>
							Apply schedule
						</button>
						<form method="POST" action="?/dismiss" use:enhance>
							<input type="hidden" name="id" value={rec.id} />
							<button class="btn btn-outline" type="submit">Dismiss</button>
						</form>
					</div>
				{/if}
			</article>
		{/each}
	</div>
{/if}

<dialog
	bind:this={applyDialogEl}
	class="sheet-dialog"
	aria-labelledby="apply-sheet-title"
	onclose={() => {
		applyTarget = null;
	}}
>
	{#if applyTarget}
		<h2 id="apply-sheet-title">Apply schedule</h2>
		<p>
			Update <strong>{applyTarget.activityName ?? applyTarget.activityId}</strong> from
			<strong class="tnum">{formatSchedule(applyTarget.currentSchedule)}</strong> to
			<strong class="tnum">{formatSchedule(applyTarget.proposedSchedule)}</strong>?
		</p>
		<form method="POST" action="?/apply" use:enhance class="sheet-actions">
			<input type="hidden" name="id" value={applyTarget.id} />
			<button type="button" class="btn btn-outline" onclick={() => (applyTarget = null)}>Cancel</button>
			<button class="btn btn-primary" type="submit">Apply schedule</button>
		</form>
	{/if}
</dialog>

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

	.rec-list {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-4);
	}

	.rec-card {
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
		padding: var(--hl-space-4);
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-3);
	}

	.rec-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--hl-space-2);
	}

	.rec-head h2 {
		margin: 0;
	}

	.badge {
		font-size: 0.75rem;
		font-weight: 600;
		padding: 0.2rem 0.55rem;
		border-radius: var(--hl-radius-xs);
		background: var(--hl-surface-muted);
		color: var(--hl-text-muted);
	}

	.diff-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--hl-space-3);
	}

	@media (max-width: 700px) {
		.diff-grid {
			grid-template-columns: 1fr;
		}
	}

	.diff-box {
		background: var(--hl-surface-muted);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-xs);
		padding: var(--hl-space-3);
	}

	.diff-proposed {
		border-color: var(--hl-primary);
	}

	.diff-box h3 {
		margin: 0 0 var(--hl-space-2);
		font-size: 0.875rem;
	}

	.actions {
		display: flex;
		gap: var(--hl-space-2);
		flex-wrap: wrap;
	}

	.empty-panel {
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-md);
	}

	.rec-body {
		display: flex;
		align-items: center;
		gap: var(--hl-space-4);
		flex-wrap: wrap;
	}

	.rec-body .diff-grid {
		flex: 1;
		min-width: 240px;
	}

	.dial-wrap {
		width: 110px;
		height: 110px;
		flex-shrink: 0;
	}

	.dial-svg {
		width: 100%;
		height: 100%;
	}

	.dial-ring {
		stroke: var(--hl-surface-muted);
	}

	.dial-label {
		font-size: 8px;
		fill: var(--hl-text-muted);
		font-family: var(--hl-font-mono);
	}

	.dial-cur {
		stroke: var(--hl-text-muted);
	}

	.dial-cur-dot {
		fill: var(--hl-text-muted);
	}

	.dial-prop {
		stroke: var(--hl-primary);
	}

	.dial-prop-dot {
		fill: var(--hl-primary);
	}

	.evidence-bars h3 {
		font-size: 0.875rem;
		margin: 0 0 var(--hl-space-2);
	}

	.bar-row {
		display: grid;
		grid-template-columns: 52px 1fr 32px;
		align-items: center;
		gap: var(--hl-space-2);
		margin-bottom: 0.35rem;
		font-size: 0.8125rem;
	}

	.bar-track {
		height: 8px;
		border-radius: 999px;
		background: var(--hl-surface-muted);
		overflow: hidden;
	}

	.bar-fill {
		height: 100%;
		background: var(--hl-primary);
		border-radius: 999px;
	}

	.bar-count {
		text-align: right;
		font-weight: 600;
	}
</style>
