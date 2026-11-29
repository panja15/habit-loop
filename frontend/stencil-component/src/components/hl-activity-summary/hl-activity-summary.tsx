import { Component, Prop, Event, EventEmitter, h } from "@stencil/core";

export interface ActivityLogEventDetail {
  status: "completed" | "missed";
}

@Component({
  tag: "hl-activity-summary",
  styleUrl: "hl-activity-summary.css",
  shadow: true,
})
export class HlActivitySummary {
  @Prop() name = "";
  @Prop() category = "";
  @Prop() status: "active" | "archived" = "active";
  @Prop() scheduleText = "No schedule";
  @Prop() streak = 0;
  @Prop() completedCount = 0;
  @Prop() missedCount = 0;
  @Prop() lastLoggedAt = "";
  @Prop() sparkline: number[] = [];
  @Prop() loading = false;

  @Event() hlLog!: EventEmitter<ActivityLogEventDetail>;
  @Event() hlOpen!: EventEmitter<void>;

  private handleComplete = (): void => {
    this.hlLog.emit({ status: "completed" });
  };

  private handleMiss = (): void => {
    this.hlLog.emit({ status: "missed" });
  };

  private handleOpen = (): void => {
    this.hlOpen.emit();
  };

  render() {
    if (this.loading) {
      return (
        <article class="card loading" aria-busy="true" aria-label="Loading activity">
          <div class="skeleton title"></div>
          <div class="skeleton meta"></div>
          <div class="skeleton actions"></div>
        </article>
      );
    }

    const isArchived = this.status === "archived";

    return (
      <article class="card" aria-label={`Activity ${this.name}`}>
        <header class="header">
          <div class="title-group">
            <button
              type="button"
              class="title-btn"
              onClick={this.handleOpen}
              aria-label={`Open ${this.name}`}
            >
              {this.name || "Untitled activity"}
            </button>
            {this.category && <span class="badge category">{this.category}</span>}
          </div>
          <span class={`badge status ${this.status}`}>
            {isArchived ? "Archived" : "Active"}
          </span>
        </header>

        <p class="schedule">{this.scheduleText}</p>

        <dl class="metrics">
          <div>
            <dt>Streak</dt>
            <dd>{this.streak}d</dd>
          </div>
          <div>
            <dt>Completed</dt>
            <dd>{this.completedCount}</dd>
          </div>
          <div>
            <dt>Missed</dt>
            <dd>{this.missedCount}</dd>
          </div>
        </dl>

        {Array.isArray(this.sparkline) && this.sparkline.length > 0 && (
          <div class="spark-row" aria-hidden="true">
            <svg
              class="sparkline"
              viewBox={`0 0 ${Math.max(this.sparkline.length * 10, 10)} 20`}
              preserveAspectRatio="none"
            >
              {this.sparkline.map((v, idx) => (
                <rect
                  x={idx * 10 + 1}
                  y={v > 0 ? 3 : 14}
                  width="7"
                  height={v > 0 ? 15 : 4}
                  rx="2"
                  class={v > 0 ? "spark-bar on" : "spark-bar off"}
                />
              ))}
            </svg>
            <span class="spark-caption">{this.sparkline.length}d cadence</span>
          </div>
        )}

        {this.lastLoggedAt && (
          <p class="last-logged">Last logged: {this.lastLoggedAt}</p>
        )}

        <div class="actions">
          <button
            type="button"
            class="btn primary"
            disabled={isArchived}
            onClick={this.handleComplete}
          >
            Log Completed
          </button>
          <button
            type="button"
            class="btn secondary"
            disabled={isArchived}
            onClick={this.handleMiss}
          >
            Log Missed
          </button>
          <button type="button" class="btn ghost" onClick={this.handleOpen}>
            Details
          </button>
        </div>
      </article>
    );
  }
}
