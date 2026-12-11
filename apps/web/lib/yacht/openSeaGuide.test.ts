import { describe, expect, it } from "vitest";
import { FISH_RANK_OPEN_AT } from "../forage/fishRankRule";
import { OPEN_SEA_FISH } from "../forage/openSeaData";
import { OPEN_SEA_SPOT_TEXT, openSeaAutoOnText, openSeaAutoTip, openSeaGuideKey, openSeaGuideSteps, openSeaSpotOf, openSeaSpotOfAuto } from "./openSeaGuide";

// 12/11 먼바다 어군 안내 (운영자 「어군에서 낚시를 해야 할 의미를」): 규칙은 그대로, 문구가 규칙과 맞는지

describe("먼바다 멈춘 자리", () => {
  it("먼바다 항해 중 닻을 내렸을 때만 — 어군 밖 · 어군 위 · 큰 어군", () => {
    expect(openSeaSpotOf({ ph: "sail", mode: "open", anc: true })).toBe("off");
    expect(openSeaSpotOf({ ph: "sail", mode: "open", anc: true, ground: 1 })).toBe("school");
    expect(openSeaSpotOf({ ph: "sail", mode: "open", anc: true, ground: 2 })).toBe("big");
    // 달리는 중 · 연안 · 정박 · 귀항은 자리 문구 없음
    expect(openSeaSpotOf({ ph: "sail", mode: "open", anc: false, ground: 2 })).toBeNull();
    expect(openSeaSpotOf({ ph: "sail", mode: "coast", anc: true })).toBeNull();
    expect(openSeaSpotOf({ ph: "return", mode: "open", anc: true })).toBeNull();
    expect(openSeaSpotOf(null)).toBeNull();
  });
  it("자동 낚시 세션 표시 os → 자리", () => {
    expect(openSeaSpotOfAuto(1)).toBe("school");
    expect(openSeaSpotOfAuto(2)).toBe("big");
    expect(openSeaSpotOfAuto(undefined)).toBeNull();
  });
  it("문구: 어군 밖 = 바닷가 물고기 · 어군 위 = 먼바다 물고기 · 큰 어군 = 전용 물고기", () => {
    expect(OPEN_SEA_SPOT_TEXT.off.pc).toContain("바닷가 물고기");
    expect(OPEN_SEA_SPOT_TEXT.school.pc).toContain("먼바다 물고기");
    expect(OPEN_SEA_SPOT_TEXT.big.pc).toContain("전용");
    expect(OPEN_SEA_SPOT_TEXT.big.pc).toContain("희귀");
    // 폰 칩은 짧게
    for (const t of Object.values(OPEN_SEA_SPOT_TEXT)) expect(t.short.length).toBeLessThanOrEqual(15);
  });
});

describe("먼바다 자동 낚시 문구", () => {
  it("어군 위는 좌대와 같은 속도 2배, 어군 밖은 바닷가 물고기", () => {
    expect(openSeaAutoOnText("school", true)).toContain("속도 2배");
    expect(openSeaAutoOnText("big", false)).toContain("큰 어군");
    expect(openSeaAutoOnText("off", false)).toContain("바닷가 물고기");
    expect(openSeaAutoOnText("off", false)).not.toContain("속도");
  });
  it("선장 +15%·+10%, 함께 낚시 +10%, 전설·만타가오리 1/5,000은 12/14 05시부터", () => {
    const before = openSeaAutoTip(FISH_RANK_OPEN_AT - 1);
    const after = openSeaAutoTip(FISH_RANK_OPEN_AT);
    expect(after).toContain("입질 속도 +15%");
    expect(after).toContain("희귀 확률 +10%");
    expect(after).toContain("함께 낚시 +10%");
    expect(after).toContain("1/5,000");
    expect(before).toContain("12월 14일(월)부터");
  });
});

describe("먼바다 첫 안내", () => {
  it("네 장 · 물고기 수는 표 그대로 (40종 · 큰 어군 전용 10종)", () => {
    const steps = openSeaGuideSteps(false, FISH_RANK_OPEN_AT);
    expect(steps).toHaveLength(4);
    expect(OPEN_SEA_FISH).toHaveLength(40);
    expect(steps[0].text).toContain("40종");
    expect(steps[1].text).toContain("10종");
    expect(steps[2].text).toContain("물새 표시");
    expect(steps[2].text).toContain("금빛 점");
    expect(steps[3].text).toContain("1/5,000");
    expect(openSeaGuideSteps(true, FISH_RANK_OPEN_AT - 1)[3].text).not.toContain("1/5,000");
  });
  it("계정마다 따로 본 표시", () => {
    expect(openSeaGuideKey("a")).not.toBe(openSeaGuideKey("b"));
  });
});
