import { describe, expect, it } from "vitest";
import { forgetTitlesOnBigFish } from "./titlesServer";

// 12/10 QA: 5m 넘는 물고기를 잡자마자 칭호 탭이 「아직 못 얻었어요」로 남던 것 — 최대 크기가 새로 커지면 칭호 기억을 지운다
describe("큰 물고기 → 칭호 기억 지우기", () => {
  const g = globalThis as typeof globalThis & { __tombTitleFacts?: Map<string, unknown> };
  const fill = () => (g.__tombTitleFacts = new Map([["a", {}]]));
  it("새 최대 크기(처음 잡음·기록 경신)가 50cm 이상이면 지운다", () => {
    fill();
    forgetTitlesOnBigFish("a", [{ size: 8000, isNew: true, record: false }]);
    expect(g.__tombTitleFacts!.has("a")).toBe(false);
    fill();
    forgetTitlesOnBigFish("a", [{ size: 600, isNew: false, record: true }]);
    expect(g.__tombTitleFacts!.has("a")).toBe(false);
  });
  it("작은 물고기·기록이 아닌 큰 물고기·빈 결과는 그대로 둔다", () => {
    fill();
    forgetTitlesOnBigFish("a", [{ size: 300, isNew: true, record: false }]);
    forgetTitlesOnBigFish("a", [{ size: 9000, isNew: false, record: false }]);
    forgetTitlesOnBigFish("a", null);
    expect(g.__tombTitleFacts!.has("a")).toBe(true);
  });
});
