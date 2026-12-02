import { describe, expect, it } from "vitest";
import { FAV_CARD_IDS } from "./cardAuto";
import { CARDS } from "./cards";
import { CARD_SHORT } from "./cardShort";

// 즐겨찾기 카드 창 칸(PC 74px · 9px 글꼴)에 한 줄로 들어가는 대략 길이 — 한글 1 · 띄어쓰기·가운뎃점 0.35 · 그 밖 0.6 (화면에서 잰 값으로 맞춤, 최종 확인은 화면)
const width = (s: string) => [...s].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 1 : ch === " " || ch === "·" ? 0.35 : 0.6), 0);
const allDesc = (id: keyof typeof CARDS) => [CARDS[id].desc, ...Object.values(CARDS[id].by ?? {})].join(" ");

describe("즐겨찾기 카드 짧은 효과", () => {
  it("물러나지 않은 카드는 모두 있다", () => {
    for (const id of FAV_CARD_IDS) expect(CARD_SHORT[id], id).toBeTruthy();
  });
  it("한 줄에 들어갈 길이", () => {
    for (const id of FAV_CARD_IDS) expect(width(CARD_SHORT[id]!), `${id} ${CARD_SHORT[id]}`).toBeLessThanOrEqual(8.5);
  });
  it("숫자는 카드 설명에 있는 숫자", () => {
    for (const id of FAV_CARD_IDS) {
      const nums = CARD_SHORT[id]!.match(/\d+/g) ?? [];
      const descNums = allDesc(id).match(/\d+/g) ?? [];
      for (const n of nums) expect(descNums, `${id} ${CARD_SHORT[id]}`).toContain(n);
    }
  });
});
