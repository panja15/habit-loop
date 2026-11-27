import { Component, Prop, Event, EventEmitter, h } from "@stencil/core";

@Component({
  tag: "hl-challenge-card",
  styleUrl: "hl-challenge-card.css",
  shadow: true,
})
export class HlChallengeCard {
  @Prop() title = "";
  @Prop() description = "";
  @Prop() visibility: "private" | "public" = "private";
  @Prop() phase = "active";
  @Prop() startDate = "";
  @Prop() endDate = "";
  @Prop() targetCount = 0;
  @Prop() participantCount = 0;
  @Prop() progress?: number;
  @Prop() joined = false;

  @Event() hlJoin!: EventEmitter<void>;
  @Event() hlOpen!: EventEmitter<void>;

  private handleJoin = (): void => {
    this.hlJoin.emit();
  };

  private handleOpen = (): void => {
    this.hlOpen.emit();
  };

  render() {
    const pct =
      this.progress !== undefined && this.targetCount > 0
        ? Math.min(100, Math.round((this.progress / this.targetCount) * 100))
        : null;

    return (
      <article class="card" aria-label={`Challenge ${this.title}`}>
        <header class="header">
          <button type="button" class="title-btn" onClick={this.handleOpen}>
            {this.title || "Untitled challenge"}
          </button>
          <div class="badges">
            <span class="badge visibility">{this.visibility}</span>
            <span class="badge phase">{this.phase}</span>
          </div>
        </header>

        {this.description && <p class="desc">{this.description}</p>}

        <p class="dates">
          {this.startDate} to {this.endDate} · Target: {this.targetCount} ·{" "}
          {this.participantCount} participants
        </p>

        {pct !== null && (
          <div class="progress-wrap">
            <div
              class="progress-bar"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Challenge progress ${pct}%`}
            >
              <div class="progress-fill" style={{ width: `${pct}%` }}></div>
            </div>
            <span class="progress-label">
              {this.progress}/{this.targetCount} ({pct}%)
            </span>
          </div>
        )}

        <div class="actions">
          {!this.joined ? (
            <button type="button" class="btn primary" onClick={this.handleJoin}>
              Join Challenge
            </button>
          ) : (
            <span class="joined-pill">Joined</span>
          )}
          <button type="button" class="btn ghost" onClick={this.handleOpen}>
            View Details
          </button>
        </div>
      </article>
    );
  }
}
