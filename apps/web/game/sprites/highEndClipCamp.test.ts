import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BOUTIQUE_SETS, boutiqueIds, itemById } from "@tomb/protocol";
import { setAvatarEdgeGuard } from "./avatar";
import { clipFails, guardedHits } from "./highEndClip";

// 12/12 캠핑장 「트레일 부티크」 하이엔드 코디 35점 + 여섯 벌 잘림 검사 (규칙은 highEndClip.ts)
describe("12/12 트레일 부티크 코디는 칸 밖·둘레 1px에 닿지 않는다 (몸 23종 × 앞·옆·뒤 × 28열)", () => {
  beforeAll(() => setAvatarEdgeGuard(false));
  afterAll(() => setAvatarEdgeGuard(true));
  const ids = boutiqueIds("camp").filter((id) => itemById(id)?.slot !== "aura" && itemById(id)?.slot !== "feet" && itemById(id)?.slot !== "pet");
  it("35점", () => expect(ids.length).toBe(35));
  for (const id of ids)
    it(`${id} ${itemById(id)?.name}`, () => {
      const slot = itemById(id)?.slot;
      // 손 꾸미기는 다른 손 꾸미기와 같은 규칙 (그림 칸은 heldGear.test, 둘레는 지킴을 켠 실제 프레임)
      if (slot === "hand") expect(guardedHits([id]).slice(0, 8)).toEqual([]);
      else expect(clipFails([id], { head: slot === "head" }).fails.slice(0, 8)).toEqual([]);
    }, 300_000);
  for (const s of BOUTIQUE_SETS.filter((x) => x.map === "camp"))
    it(`한 벌 ${s.name}`, () => {
      // 손을 뺀 네 점은 지킴을 끄고 그림 그대로, 다섯 점 모두는 지킴을 켠 실제 프레임으로
      expect(clipFails(s.items.filter((id) => itemById(id)?.slot !== "hand"), { head: true }).fails.slice(0, 8)).toEqual([]);
      expect(guardedHits(s.items).slice(0, 8)).toEqual([]);
    }, 300_000);
});
