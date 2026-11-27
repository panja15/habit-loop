<script lang="ts">
  const labels = ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const series = [
    { name: "Completed", values: [2, 4, 3, 5, 4] },
    { name: "Missed", values: [1, 0, 1, 0, 1] },
  ];
</script>

<main class="container">
  <h1>Component Gallery (Development Only)</h1>
  <div class="grid grid-cards">
    <hl-activity-summary
      name="Morning Run"
      category="fitness"
      status="active"
      scheduleText="Daily at 07:00 UTC"
      streak={5}
      completedCount={20}
      missedCount={2}
    ></hl-activity-summary>

    <hl-challenge-card
      title="30-Day Hydration"
      description="Drink 2L daily"
      visibility="public"
      phase="active"
      startDate="2026-11-01"
      endDate="2026-11-30"
      targetCount={30}
      participantCount={12}
      progress={18}
      joined={true}
    ></hl-challenge-card>

    <hl-partner-tile
      provider="strava"
      name="Strava Sync"
      status="active"
      linkedCount={2}
      lastEventAt="2026-11-26T08:00:00Z"
      lastEventStatus="processed"
    ></hl-partner-tile>
  </div>

  <div style="margin-top: 1.5rem;">
    <hl-chart-widget
      type="bar"
      title="Weekly Completion Trend (UTC)"
      {labels}
      {series}
      unit="logs"
    ></hl-chart-widget>
  </div>
</main>
