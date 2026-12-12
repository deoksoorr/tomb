import { describe, expect, it } from "vitest";
import { slotCase } from "./avatarEdgeCheck";

// 11/28 꾸미기 잘림 검사 — 머리 (규칙·뺀 것은 avatarEdgeCheck.ts. 꾸미기가 많아 부위별 파일로 나눠 함께 돈다)
describe("11/28 꾸미기는 아바타 칸 둘레 1px에 닿지 않는다 (머리)", () => {
  const chead = slotCase(["head"]);
  it(chead.title, () => {
    expect(chead.count).toBeGreaterThan(0);
    expect(chead.run().slice(0, 12)).toEqual([]);
  }, 300_000); // 12/12 몸 23종 · 하이엔드 70점까지 — 전체 시험과 함께 돌면 2분을 넘긴다
});
