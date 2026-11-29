<script lang="ts">
	import { browser } from '$app/environment';
	import { untrack } from 'svelte';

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

	let mounted = $state(false);
	let displayPct = $state(untrack(() => Math.max(0, Math.min(100, Math.round(completionRate * 100)))));
	let displayCompleted = $state(untrack(() => completed));
	let displayMissed = $state(untrack(() => missed));
	let displayStreaks = $state(untrack(() => activeStreaks));

	$effect(() => {
		if (!browser) return;
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduceMotion) {
			mounted = true;
			displayPct = pct;
			displayCompleted = completed;
			displayMissed = missed;
			displayStreaks = activeStreaks;
			return;
		}
		if (!mounted) {
			mounted = true;
			const start = performance.now();
			const duration = 500;
			const targetPct = pct;
			const targetComp = completed;
			const targetMiss = missed;
			const targetStr = activeStreaks;
			const step = (now: number) => {
				const t = Math.min(1, (now - start) / duration);
				const ease = 1 - Math.pow(1 - t, 3);
				displayPct = Math.round(targetPct * ease);
				displayCompleted = Math.round(targetComp * ease);
				displayMissed = Math.round(targetMiss * ease);
				displayStreaks = Math.round(targetStr * ease);
				if (t < 1) requestAnimationFrame(step);
			};
			requestAnimationFrame(step);
		} else {
			displayPct = pct;
			displayCompleted = completed;
			displayMissed = missed;
			displayStreaks = activeStreaks;
		}
	});

	const dashOffset = $derived(
		mounted ? circumference * (1 - pct / 100) : circumference
	);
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
			<strong class="ring-pct tnum">{displayPct}%</strong>
			<span class="ring-caption">Loop rate</span>
		</div>
	</div>

	<dl class="kpi-strip">
		<div class="kpi-item">
			<dt>Completed</dt>
			<dd class="tnum">{displayCompleted}</dd>
		</div>
		<div class="kpi-item">
			<dt>Missed</dt>
			<dd class="tnum">{displayMissed}</dd>
		</div>
		<div class="kpi-item">
			<dt>Active streaks</dt>
			<dd class="tnum">{displayStreaks}</dd>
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
