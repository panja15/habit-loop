<script lang="ts">
	let {
		completed = 0,
		missed = 0,
		activeStreaks = 0,
		completionRate = 0
	}: {
		completed?: number;
		missed?: number;
		activeStreaks?: number;
		completionRate?: number;
	} = $props();

	const radius = 52;
	const circumference = 2 * Math.PI * radius;
	const pct = $derived(Math.max(0, Math.min(100, Math.round(completionRate * 100))));
	const dashOffset = $derived(circumference * (1 - pct / 100));
</script>

<div class="loop-hero" aria-label="Daily loop summary">
	<div class="ring-wrap">
		<svg viewBox="0 0 132 132" class="ring-svg" role="img" aria-label={`Completion rate ${pct}%`}>
			<circle class="ring-track" cx="66" cy="66" r={radius} stroke-width="10" fill="none" />
			<circle
				class="ring-fill"
				cx="66"
				cy="66"
				r={radius}
				stroke-width="10"
				fill="none"
				stroke-linecap="round"
				stroke-dasharray={circumference}
				stroke-dashoffset={dashOffset}
				transform="rotate(-90 66 66)"
			/>
		</svg>
		<div class="ring-center">
			<strong class="ring-pct tnum">{pct}%</strong>
			<span class="ring-caption">Loop rate</span>
		</div>
	</div>

	<dl class="kpi-strip">
		<div class="kpi-item">
			<dt>Completed</dt>
			<dd class="tnum">{completed}</dd>
		</div>
		<div class="kpi-item">
			<dt>Missed</dt>
			<dd class="tnum">{missed}</dd>
		</div>
		<div class="kpi-item">
			<dt>Active streaks</dt>
			<dd class="tnum">{activeStreaks}</dd>
		</div>
	</dl>
</div>

<style>
	.loop-hero {
		display: flex;
		align-items: center;
		gap: var(--hl-space-6);
		padding: var(--hl-space-5);
		background: var(--hl-surface);
		border: 1px solid var(--hl-border);
		border-radius: var(--hl-radius-lg);
		box-shadow: var(--hl-shadow-sm);
		margin-bottom: var(--hl-space-5);
		flex-wrap: wrap;
	}

	.ring-wrap {
		position: relative;
		width: 132px;
		height: 132px;
		flex-shrink: 0;
	}

	.ring-svg {
		width: 100%;
		height: 100%;
		display: block;
	}

	.ring-track {
		stroke: var(--hl-surface-muted);
	}

	.ring-fill {
		stroke: var(--hl-primary);
		transition: stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.ring-center {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
	}

	.ring-pct {
		font-size: 1.5rem;
		font-weight: 700;
		line-height: 1.1;
		color: var(--hl-text);
	}

	.ring-caption {
		font-size: 0.75rem;
		color: var(--hl-text-muted);
	}

	.kpi-strip {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(3, minmax(110px, 1fr));
		gap: var(--hl-space-4);
		margin: 0;
	}

	@media (max-width: 640px) {
		.loop-hero {
			flex-direction: column;
			align-items: flex-start;
		}

		.kpi-strip {
			width: 100%;
			grid-template-columns: repeat(3, 1fr);
		}
	}

	.kpi-item {
		border-left: 2px solid var(--hl-border);
		padding-left: var(--hl-space-3);
	}

	.kpi-item dt {
		font-size: 0.8125rem;
		color: var(--hl-text-muted);
	}

	.kpi-item dd {
		margin: var(--hl-space-1) 0 0;
		font-size: 1.75rem;
		font-weight: 700;
		line-height: 1.1;
		color: var(--hl-text);
	}

	@media (prefers-reduced-motion: reduce) {
		.ring-fill {
			transition: none !important;
		}
	}
</style>
