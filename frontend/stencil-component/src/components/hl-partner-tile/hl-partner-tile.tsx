import { Component, Prop, Event, EventEmitter, h } from "@stencil/core";

@Component({
  tag: "hl-partner-tile",
  styleUrl: "hl-partner-tile.css",
  shadow: true,
})
export class HlPartnerTile {
  @Prop() provider = "";
  @Prop() name = "";
  @Prop() status: "active" | "inactive" | "revoked" = "active";
  @Prop() linkedCount = 0;
  @Prop() lastEventAt = "";
  @Prop() lastEventStatus = "";

  @Event() hlManage!: EventEmitter<void>;

  private handleManage = (): void => {
    this.hlManage.emit();
  };

  render() {
    return (
      <article class="tile" aria-label={`Integration ${this.name}`}>
        <header class="header">
          <div>
            <span class="provider">{this.provider}</span>
            <h3 class="name">{this.name || "Partner Integration"}</h3>
          </div>
          <span class={`status ${this.status}`}>
            <span class="status-dot" aria-hidden="true"></span>
            {this.status}
          </span>
        </header>

        <dl class="meta">
          <div>
            <dt>Linked activities</dt>
            <dd>{this.linkedCount}</dd>
          </div>
          <div>
            <dt>Last event</dt>
            <dd>{this.lastEventAt || "None yet"}</dd>
          </div>
          {this.lastEventStatus && (
            <div>
              <dt>Event status</dt>
              <dd>{this.lastEventStatus}</dd>
            </div>
          )}
        </dl>

        <button type="button" class="btn" onClick={this.handleManage}>
          Manage Integration
        </button>
      </article>
    );
  }
}
