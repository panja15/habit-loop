import { Component, Prop, Event, EventEmitter, h } from "@stencil/core";

@Component({
  tag: "hl-challenge-card",
  styleUrl: "hl-challenge-card.css",
  shadow: true,
})
export class HlChallengeCard {
  @Prop() cTitle = "";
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

  private getDaysLeftLabel(): string | null {
    if (!this.endDate) return null;
    const endMs = Date.parse(`${this.endDate.slice(0, 10)}T23:59:59.000Z`);
    if (Number.isNaN(endMs)) return null;
    const diffDays = Math.ceil((endMs - Date.now()) / (24 * 60 * 60 * 1000));
    if (diffDays < 0) return "Ended";
    if (diffDays === 0) return "Ends today";
    return `${diffDays}d left`;
  }

  render() {
    const pct =
      this.progress !== undefined && this.targetCount > 0
        ? Math.min(100, Math.round((this.progress / this.targetCount) * 100))
        : null;
    const daysLeft = this.getDaysLeftLabel();
    const ringRadius = 15;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringOffset =
      pct !== null ? ringCircumference * (1 - pct / 100) : ringCircumference;

    return (
      <article class="card" aria-label={`Challenge ${this.cTitle}`}>
        <header class="header">
          <button type="button" class="title-btn" onClick={this.handleOpen}>
            {this.cTitle || "Untitled challenge"}
          </button>
          <div class="badges">
            {daysLeft && <span class="badge days-left">{daysLeft}</span>}
            <span class="badge visibility">{this.visibility}</span>
          </div>
        </header>

        {this.description && <p class="desc">{this.description}</p>}

        <p class="dates">
          {this.startDate} to {this.endDate} · Target: {this.targetCount} ·{" "}
          {this.participantCount} participants
        </p>

        {pct !== null && (
          <div class="progress-wrap">
            <svg class="progress-ring" viewBox="0 0 38 38" aria-hidden="true">
              <circle class="ring-track" cx="19" cy="19" r={ringRadius} stroke-width="4" fill="none" />
              <circle
                class="ring-fill"
                cx="19"
                cy="19"
                r={ringRadius}
                stroke-width="4"
                fill="none"
                stroke-linecap="round"
                stroke-dasharray={ringCircumference}
                stroke-dashoffset={ringOffset}
                transform="rotate(-90 19 19)"
              />
            </svg>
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
