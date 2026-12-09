import { describe, expect, it } from "vitest";
import { pageTaps, replayFx, storyOrder, storyPages } from "./story";
import { STORY1_BEATS, STORY1_PAGES } from "./story1";

// 12/4 도감 [이야기] 다시 읽기 = 처음 볼 때와 같은 연출 (StoryTalk story:replay)
describe("이야기 다시 읽기 연출", () => {
  const ch2 = storyOrder(2).flatMap((b) => storyPages(2, b, null));

  it("12/9 2장 다시 읽기에 바지락 단계(「한 시간 뒤…」 자막·물 빠짐·호미질)가 없다", () => {
    expect(ch2.some((p) => p.caption || p.fx || pageTaps(p) > 0)).toBe(false);
    expect(replayFx(ch2)).toEqual({});
    expect(storyPages(2, "dig", null)).toEqual([]);
  });

  it("물 빠짐이 없는 장(1·3·4장)은 물때를 건드리지 않는다", () => {
    expect(replayFx(STORY1_BEATS.flatMap((b) => STORY1_PAGES[b]))).toEqual({});
    for (const ch of [3, 4] as const) expect(replayFx(storyOrder(ch).flatMap((b) => storyPages(ch, b, null)))).toEqual({});
  });

  it("누르는 쪽이 아니면 0번", () => {
    expect(pageTaps({ who: "manager", lines: ["a"] })).toBe(0);
  });
});
