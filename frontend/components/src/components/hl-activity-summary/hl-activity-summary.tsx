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
