import { newSpecPage } from "@stencil/core/testing";
import { HlActivitySummary } from "./hl-activity-summary";

describe("hl-activity-summary", () => {
  it("renders activity metrics and emits hlLog and hlOpen", async () => {
    const page = await newSpecPage({
      components: [HlActivitySummary],
      html: `<hl-activity-summary name="Morning Run" category="fitness" streak="4" completed-count="12" missed-count="1"></hl-activity-summary>`,
    });

    const titleBtn = page.root?.shadowRoot?.querySelector(".title-btn");
    expect(titleBtn?.textContent).toBe("Morning Run");

    if (page.root) {
      page.root.sparkline = [1, 0, 1, 1];
      await page.waitForChanges();
      expect(page.root.shadowRoot?.querySelector(".sparkline")).not.toBeNull();
    }

    const logSpy = jest.fn();
    const openSpy = jest.fn();
    page.root?.addEventListener("hlLog", logSpy);
    page.root?.addEventListener("hlOpen", openSpy);

    const completeBtn = page.root?.shadowRoot?.querySelector(".btn.primary") as HTMLButtonElement;
    completeBtn.click();
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(logSpy.mock.calls[0]?.[0]?.detail).toEqual({ status: "completed" });

    (titleBtn as HTMLButtonElement).click();
    expect(openSpy).toHaveBeenCalledTimes(1);
  });

  it("renders loading skeleton and disables logging when archived", async () => {
    const page = await newSpecPage({
      components: [HlActivitySummary],
      html: `<hl-activity-summary loading></hl-activity-summary>`,
    });
    expect(page.root?.shadowRoot?.querySelector("[aria-busy='true']")).not.toBeNull();

    page.root?.setAttribute("loading", "false");
    if (page.root) {
      page.root.loading = false;
      page.root.status = "archived";
    }
    await page.waitForChanges();
    const completeBtn = page.root?.shadowRoot?.querySelector(".btn.primary") as HTMLButtonElement;
    expect(completeBtn.hasAttribute("disabled")).toBe(true);
  });
});
