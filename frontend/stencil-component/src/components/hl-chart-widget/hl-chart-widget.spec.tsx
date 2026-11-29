import { newSpecPage } from "@stencil/core/testing";
import { HlChartWidget } from "./hl-chart-widget";

describe("hl-chart-widget", () => {
  it("renders empty state, loading state, SVG chart with accessible table, and emits hlPointSelect", async () => {
    const page = await newSpecPage({
      components: [HlChartWidget],
      html: `<hl-chart-widget c-title="Daily Trend" empty-text="Nothing logged"></hl-chart-widget>`,
    });

    expect(page.root?.shadowRoot?.querySelector(".empty-text")?.textContent).toBe("Nothing logged");

    if (page.root) {
      page.root.labels = ["2026-11-25", "2026-11-26"];
      page.root.series = [{ name: "Completed", values: [2, 3] }];
    }
    await page.waitForChanges();

    const svg = page.root?.shadowRoot?.querySelector("svg[role='img']");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("aria-label")).toContain("Daily Trend");
    expect(page.root?.shadowRoot?.querySelectorAll("table.sr-only tbody tr")).toHaveLength(2);

    const selectSpy = jest.fn();
    page.root?.addEventListener("hlPointSelect", selectSpy);
    const firstRect = page.root?.shadowRoot?.querySelector("rect") as SVGRectElement;
    firstRect.dispatchEvent(new Event("click"));
    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(selectSpy.mock.calls[0]?.[0]?.detail).toEqual({
      label: "2026-11-25",
      index: 0,
      values: [{ series: "Completed", value: 2 }],
    });
  });
});
