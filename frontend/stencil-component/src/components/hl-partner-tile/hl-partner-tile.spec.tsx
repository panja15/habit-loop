import { newSpecPage } from "@stencil/core/testing";
import { HlPartnerTile } from "./hl-partner-tile";

describe("hl-partner-tile", () => {
  it("renders partner info and emits hlManage", async () => {
    const page = await newSpecPage({
      components: [HlPartnerTile],
      html: `<hl-partner-tile provider="strava" name="Strava Sync" status="active" linked-count="2"></hl-partner-tile>`,
    });

    expect(page.root?.shadowRoot?.querySelector(".provider")?.textContent).toBe("strava");
    expect(page.root?.shadowRoot?.querySelector(".status-dot")).not.toBeNull();
    const spy = jest.fn();
    page.root?.addEventListener("hlManage", spy);
    (page.root?.shadowRoot?.querySelector(".btn") as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
