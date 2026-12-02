import { describe, expect, it } from "vitest";
import { BBQ_MENU, type BbqItemId } from "@tomb/protocol";
import { bbqChip, bbqDesc } from "./bbqCardText";

const m = (id: BbqItemId) => BBQ_MENU.find((x) => x.id === id)!;

describe("먹거리 카드 글 (12/1)", () => {
  it("칩·한 줄 설명", () => {
    expect([bbqChip(m("wholepork")), bbqDesc(m("wholepork"))]).toEqual(["몸 커지기 · 3분", "몸이 3배로 커져요"]);
    expect([bbqChip(m("pork")), bbqDesc(m("pork"))]).toEqual(["몸 커지기 · 5분", "몸이 50% 커져요"]);
    expect([bbqChip(m("hotteok")), bbqDesc(m("hotteok"))]).toEqual(["이동 속도 · 7분", "걸음이 12% 빨라져요"]);
    expect([bbqChip(m("zap")), bbqDesc(m("zap"))]).toEqual(["이동 속도·잔상 · 4분", "걸음이 35% 빨라져요"]);
    expect([bbqChip(m("beer")), bbqChip(m("hangover"))]).toEqual(["취기 +1단계", "취기 -1단계"]);
  });

  it("폰 2열 카드에 한 줄로 들어가게 짧다 (칩 13자·설명 15자 안)", () => {
    for (const x of BBQ_MENU) {
      expect(bbqChip(x).length, x.name).toBeLessThanOrEqual(13);
      expect(bbqDesc(x).length, x.name).toBeLessThanOrEqual(15);
    }
  });
});
