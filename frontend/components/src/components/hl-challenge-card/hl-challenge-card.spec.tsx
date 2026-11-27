import { newSpecPage } from "@stencil/core/testing";
import { HlChallengeCard } from "./hl-challenge-card";

describe("hl-challenge-card", () => {
  it("renders challenge details, progressbar, and emits hlJoin", async () => {
    const page = await newSpecPage({
      components: [HlChallengeCard],
      html: `<hl-challenge-card title="30-Day Run" visibility="public" target-count="30" participant-count="8" progress="15"></hl-challenge-card>`,
    });

    const bar = page.root?.shadowRoot?.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute("aria-valuenow")).toBe("50");

    const joinSpy = jest.fn();
    page.root?.addEventListener("hlJoin", joinSpy);
    (page.root?.shadowRoot?.querySelector(".btn.primary") as HTMLButtonElement).click();
    expect(joinSpy).toHaveBeenCalledTimes(1);
  });
});
