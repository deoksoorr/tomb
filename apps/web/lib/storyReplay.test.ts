import { describe, expect, it } from "vitest";
import { pageTaps, replayFx, storyOrder, storyPages } from "./story";
import { STORY1_BEATS, STORY1_PAGES } from "./story1";

// 12/4 도감 [이야기] 다시 읽기 = 처음 볼 때와 같은 연출 (StoryTalk story:replay)
describe("이야기 다시 읽기 연출", () => {
  const ch2 = storyOrder(2).flatMap((b) => storyPages(2, b, null));

  it("2장 다시 읽기에도 「한 시간 뒤…」 자막·물 빠짐·호미질 쪽이 그대로 들어 있다", () => {
    const cap = ch2.find((p) => p.caption === "한 시간 뒤…");
    expect(cap?.fx).toBe("lowTide");
    expect(ch2.some((p) => pageTaps(p) === 3)).toBe(true);
  });

  it("물 빠짐 쪽이 있는 다시 읽기는 닫을 때 물때를 되돌린다", () => {
    expect(replayFx(ch2)).toEqual({ tideBack: true });
    expect(replayFx(storyPages(2, "dig", null))).toEqual({ tideBack: true });
  });

  it("물 빠짐이 없는 장(1·3·4장)은 물때를 건드리지 않는다", () => {
    expect(replayFx(STORY1_BEATS.flatMap((b) => STORY1_PAGES[b]))).toEqual({});
    for (const ch of [3, 4] as const) expect(replayFx(storyOrder(ch).flatMap((b) => storyPages(ch, b, null)))).toEqual({});
  });

  it("누르는 쪽이 아니면 0번", () => {
    expect(pageTaps({ who: "manager", lines: ["a"] })).toBe(0);
  });
});
