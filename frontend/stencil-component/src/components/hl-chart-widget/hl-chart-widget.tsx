import { Component, Prop, Event, EventEmitter, h } from "@stencil/core";

export interface ChartPoint {
  label: string;
  value: number;
}

export interface ChartSeries {
  name: string;
  values: number[];
  color?: string;
}

export interface ChartPointSelectDetail {
  label: string;
  index: number;
  values: Array<{ series: string; value: number }>;
}

@Component({
  tag: "hl-chart-widget",
  styleUrl: "hl-chart-widget.css",
  shadow: true,
})
export class HlChartWidget {
  @Prop() type: "line" | "bar" = "bar";
  @Prop() cTitle = "";
  @Prop() labels: string[] = [];
  @Prop() series: ChartSeries[] = [];
  @Prop() unit = "";
  @Prop() emptyText = "No chart data available yet.";
  @Prop() loading = false;

  @Event() hlPointSelect!: EventEmitter<ChartPointSelectDetail>;

  private emitPoint(index: number): void {
    const label = this.labels[index] ?? String(index);
    const values = this.series.map((s) => ({
      series: s.name,
      value: s.values[index] ?? 0,
    }));
    this.hlPointSelect.emit({ label, index, values });
  }

  private getMaxValue(): number {
    let maxVal = 0;
    for (const s of this.series) {
      for (const v of s.values) {
        if (v > maxVal) maxVal = v;
      }
    }
    return maxVal > 0 ? maxVal : 1;
  }

  private buildSummaryAriaLabel(): string {
    const firstSeries = this.series[0];
    if (!firstSeries || this.labels.length === 0) {
      return `${this.cTitle || "Chart"}: ${this.emptyText}`;
    }
    const total = firstSeries.values.reduce((acc, v) => acc + v, 0);
    return `${this.cTitle || "Chart"} (${this.type}): ${this.labels.length} points, ${firstSeries.name} total ${total}${this.unit ? ` ${this.unit}` : ""}`;
  }

  render() {
    if (this.loading) {
      return (
        <section class="widget loading" aria-busy="true" aria-label={`Loading ${this.cTitle || "chart"}`}>
          {this.cTitle && <h3 class="title">{this.cTitle}</h3>}
          <div class="skeleton"></div>
        </section>
      );
    }

    const hasData =
      this.labels.length > 0 &&
      this.series.some((s) => s.values.length > 0);

    if (!hasData) {
      return (
        <section class="widget empty" aria-label={this.cTitle || "Empty chart"}>
          {this.cTitle && <h3 class="title">{this.cTitle}</h3>}
          <p class="empty-text">{this.emptyText}</p>
        </section>
      );
    }

    const width = 600;
    const height = 220;
    const padLeft = 36;
    const padRight = 16;
    const padTop = 16;
    const padBottom = 28;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;
    const maxVal = this.getMaxValue();
    const count = this.labels.length;

    const palette = [
      "var(--hl-chart-1, #2563eb)",
      "var(--hl-chart-2, #dc2626)",
      "var(--hl-chart-3, #16a34a)",
    ];

    return (
      <section class="widget">
        {this.cTitle && <h3 class="title">{this.cTitle}</h3>}

        <div class="legend" aria-hidden="true">
          {this.series.map((s, idx) => (
            <span class="legend-item" key={s.name}>
              <span
                class="swatch"
                style={{ backgroundColor: s.color ?? palette[idx % palette.length] }}
              ></span>
              {s.name}
            </span>
          ))}
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          class="svg"
          role="img"
          aria-label={this.buildSummaryAriaLabel()}
        >
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={width - padRight}
            y2={padTop + plotH}
            stroke="var(--hl-border, #d1d5db)"
          />

          {this.type === "bar" &&
            this.labels.map((label, i) => {
              const groupW = plotW / count;
              const barW = Math.max(4, (groupW * 0.72) / Math.max(1, this.series.length));
              const groupStart = padLeft + i * groupW + groupW * 0.14;
              return (
                <g key={label}>
                  {this.series.map((s, sIdx) => {
                    const val = s.values[i] ?? 0;
                    const barH = (val / maxVal) * plotH;
                    const x = groupStart + sIdx * barW;
                    const y = padTop + plotH - barH;
                    return (
                      <rect
                        key={`${s.name}-${i}`}
                        x={x}
                        y={y}
                        width={barW - 1}
                        height={barH}
                        rx="2"
                        fill={s.color ?? palette[sIdx % palette.length]}
                        tabindex={0}
                        onClick={() => this.emitPoint(i)}
                        onKeyDown={(e: KeyboardEvent) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            this.emitPoint(i);
                          }
                        }}
                      />
                    );
                  })}
                </g>
              );
            })}

          {this.type === "line" &&
            this.series.map((s, sIdx) => {
              const step = count > 1 ? plotW / (count - 1) : 0;
              const points = this.labels.map((_, i) => {
                const val = s.values[i] ?? 0;
                const x = count > 1 ? padLeft + i * step : padLeft + plotW / 2;
                const y = padTop + plotH - (val / maxVal) * plotH;
                return { x, y, val };
              });
              const pathD = points
                .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(" ");
              const color = s.color ?? palette[sIdx % palette.length];

              return (
                <g key={s.name}>
                  <path d={pathD} fill="none" stroke={color} stroke-width="2.5" />
                  {points.map((p, i) => (
                    <circle
                      key={`${s.name}-${i}`}
                      cx={p.x}
                      cy={p.y}
                      r="4"
                      fill={color}
                      tabindex={0}
                      onClick={() => this.emitPoint(i)}
                      onKeyDown={(e: KeyboardEvent) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          this.emitPoint(i);
                        }
                      }}
                    />
                  ))}
                </g>
              );
            })}
        </svg>

        <table class="sr-only">
          <caption>{this.cTitle || "Chart Data"}</caption>
          <thead>
            <tr>
              <th scope="col">Label</th>
              {this.series.map((s) => (
                <th scope="col" key={s.name}>
                  {s.name}
                  {this.unit ? ` (${this.unit})` : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {this.labels.map((label, i) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {this.series.map((s) => (
                  <td key={`${label}-${s.name}`}>{s.values[i] ?? 0}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }
}
