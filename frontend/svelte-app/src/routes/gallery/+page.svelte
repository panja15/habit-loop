<script lang="ts">
	const sampleLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
	const sampleSeries = [
		{ name: 'Completed', values: [3, 4, 2, 5, 4, 6, 5] },
		{ name: 'Missed', values: [1, 0, 2, 0, 1, 0, 0] }
	];
	const extremeSeries = [{ name: 'Completed', values: [0, 1200, 450, 9999, 2500, 100, 8400] }];
</script>

<div class="gallery-wrap">
	<h1>Component Gallery</h1>
	<p class="muted">Dev-only preview covering populated, empty, loading, long-text, and extreme states.</p>

	<section class="group">
		<h2>Activity Summary (populated, loading, archived & long text)</h2>
		<div class="grid grid-cards">
			<hl-activity-summary
				name="Morning 5K Run"
				category="Fitness"
				status="active"
				schedule-text="Daily · 06:30 UTC"
				streak={14}
				completed-count={42}
				missed-count={3}
				last-logged-at="2026-11-27T06:42:00Z"
				sparkline={[1, 1, 0, 1, 1, 1, 1]}
			></hl-activity-summary>

			<hl-activity-summary
				name="Deep Focus Reading Session Across Engineering & Systems Architecture"
				category="Learning & Research"
				status="archived"
				schedule-text="Mon, Wed, Fri · 20:00 UTC"
				streak={999}
				completed-count={1284}
				missed-count={12}
			></hl-activity-summary>

			<hl-activity-summary loading={true}></hl-activity-summary>
		</div>
	</section>

	<section class="group">
		<h2>Challenge Card (active, joined, extreme target)</h2>
		<div class="grid grid-cards">
			<hl-challenge-card
				c-title="30-Day Dawn Loop"
				description="Log any outdoor run or walk before 08:00 UTC."
				visibility="public"
				start-date="2026-11-01"
				end-date="2026-11-30"
				target-count={30}
				progress={18}
				participant-count={24}
				joined={false}
			></hl-challenge-card>

			<hl-challenge-card
				c-title="Annual 1000-Session Consistency Marathon"
				description="Long-horizon cadence challenge."
				visibility="private"
				start-date="2026-01-01"
				end-date="2026-12-31"
				target-count={1000}
				progress={1000}
				participant-count={142}
				joined={true}
			></hl-challenge-card>
		</div>
	</section>

	<section class="group">
		<h2>Partner Tile (active & revoked)</h2>
		<div class="grid grid-cards">
			<hl-partner-tile
				provider="strava"
				name="Strava Club Webhook"
				status="active"
				last-event-at="2026-11-27T07:15:00Z"
				linked-count={3}
			></hl-partner-tile>

			<hl-partner-tile
				provider="fitbit"
				name="Legacy Fitbit Bridge"
				status="revoked"
				linked-count={0}
			></hl-partner-tile>
		</div>
	</section>

	<section class="group">
		<h2>Chart Widget (bar, extreme line, empty, loading)</h2>
		<div class="grid grid-cards">
			<hl-chart-widget
				type="bar"
				c-title="7-day cadence (UTC)"
				labels={sampleLabels}
				series={sampleSeries}
			></hl-chart-widget>

			<hl-chart-widget
				type="line"
				c-title="Extreme values"
				labels={sampleLabels}
				series={extremeSeries}
			></hl-chart-widget>

			<hl-chart-widget
				type="bar"
				c-title="Empty chart"
				labels={[]}
				series={[]}
				empty-text="No logs recorded yet."
			></hl-chart-widget>

			<hl-chart-widget loading={true} c-title="Loading chart"></hl-chart-widget>
		</div>
	</section>
</div>

<style>
	.gallery-wrap {
		display: flex;
		flex-direction: column;
		gap: var(--hl-space-6);
	}

	.group h2 {
		margin-bottom: var(--hl-space-3);
	}
</style>
