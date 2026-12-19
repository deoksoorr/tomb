import { describe, expect, it } from "vitest";
import { CAMP_PRICE_UP_1212_IDS, furnitureById, PRICE_UP_1212_IDS, PRICE_UP_1212_MUL, sellPrice } from "./catalog";

// 12/12 기존 포인트 가구·바닥·벽지·창문·외관 값 ×4 (점수 그대로, 되팔기는 새 값 × 50%)
describe("12/12 가구 값 ×4", () => {
  it("옛 값 ×4, 점수 그대로, 되팔기 = 새 값의 절반", () => {
    const old: Record<string, [price: number, score: number]> = {
      pot: [40, 2],
      desk: [120, 6],
      rug: [160, 8],
      piano: [520, 26],
      ghost_lamp: [680, 30],
      floor_petal: [500, 20],
      wall_iron: [420, 18],
      nap_cheese: [200, 10],
      partition: [520, 13], // 문대리 표 260 × 2
      stocking_fireplace: [1260, 21], // 시즌 표 420 × 2 × 1.5 (12/18 가구 보따리상)
      frost_window: [660, 11], // 창문 스킨 (시즌 표 220 × 2 × 1.5)
    };
    for (const [id, [price, score]] of Object.entries(old)) {
      const f = furnitureById(id)!;
      expect(f.price, id).toBe(price * PRICE_UP_1212_MUL);
      expect(f.score, id).toBe(score);
      expect(sellPrice(f), id).toBe(f.price / 2);
    }
    expect(furnitureById("rug")!.price).toBe(640);
    expect(furnitureById("ghost_lamp")!.price).toBe(2_720);
  });

  it("목록의 물건은 모두 있고 10P 단위, 외관도 ×4, 캠핑장 전용 ×2, 진주·기본 가구는 그대로", () => {
    for (const id of PRICE_UP_1212_IDS) {
      const f = furnitureById(id);
      expect(f, id).toBeTruthy();
      expect(f!.price % 10, id).toBe(0);
      expect(f!.campOnly || f!.pearl || f!.fixture, id).toBeFalsy();
    }
    // 외관도 ×4 (점수 그대로)
    expect(furnitureById("roof_red")).toMatchObject({ price: 960, score: 8 });
    expect(furnitureById("sign_neon")).toMatchObject({ price: 1_440, score: 12 });
    expect(sellPrice(furnitureById("sign_neon")!)).toBe(720);
    // 캠핑장 전용은 ×2 (점수 그대로)
    expect(CAMP_PRICE_UP_1212_IDS.size).toBe(42);
    expect(furnitureById("cx_cv_camp_chair")).toMatchObject({ price: 1_200, score: 30 });
    expect(furnitureById("cx_pn_stove")).toMatchObject({ price: 4_160, score: 104 });
    expect(sellPrice(furnitureById("cx_cv_camp_chair")!)).toBe(600);
    for (const id of CAMP_PRICE_UP_1212_IDS) expect(furnitureById(id)!.campOnly, id).toBeTruthy();
    expect(furnitureById("aq_bowl")!.price).toBe(0);
    expect(furnitureById("fx_cv_bed")!.price).toBe(0);
    expect(PRICE_UP_1212_IDS.size).toBe(130);
  });
});
