import { describe, expect, it } from "vitest";
import { isShopListed, ITEMS, itemById, NAME_THEMES, PERMANENT_MULTIPLIER, PET_PRICE_UP, raisedSeasonPrice, raisedShopPrice, seasonPrice, tierPriceOf } from "@tomb/protocol";
import { FURNITURE, SELL_BACK_RATE, sellPrice } from "./housing/catalog";
import { itemLookValue } from "./lookScore";
import { resellKindBlock } from "./resell";

// 12/18 값 올리기: 이름 글자 테마 점수 묶기 · 잡화점 역전 정리 · 계절 보따리상·가구 보따리상 ×1.5

describe("이름 글자 테마 꾸미기 점수", () => {
  it("값은 테마별이어도 점수는 등급별 올리기 전 값 (고급 20,000 · 희귀 35,000 · 전설 60,000)", () => {
    const want = { fine: 20000, rare: 35000, legend: 60000 } as const;
    for (const r of NAME_THEMES) expect(itemLookValue(r.id), r.id).toBe(want[r.grade]);
    expect(itemLookValue("nt_marble")).toBe(itemLookValue("nt_hanji"));
    expect(itemLookValue("nt_crown")).toBe(60000);
  });
});

describe("잡화점 값 역전 없음", () => {
  it("올리기 전 값이 비싼 꾸미기는 올린 뒤에도 싸지지 않는다 (같은 값이면 같은 값)", () => {
    const shop = ITEMS.filter((i) => i.kind === "cosmetic" && isShopListed(i));
    for (const a of shop)
      for (const b of shop) if (tierPriceOf(a) > tierPriceOf(b)) expect(a.price, `${a.id} > ${b.id}`).toBeGreaterThanOrEqual(b.price);
  });
  it("경계 값", () => {
    expect(raisedShopPrice(200)).toBe(600);
    expect(raisedShopPrice(220)).toBe(620);
    expect(raisedShopPrice(240)).toBe(640);
    expect(raisedShopPrice(300)).toBe(750);
    expect(raisedShopPrice(480)).toBe(1200);
  });
  it("겨울 출근룩 ×2: 1,200 ~ 2,400P 순서 그대로, 점수는 올리기 전 값", () => {
    const ids = ["wo_vest", "wo_cardi", "wo_duffle", "wo_chester", "wo_turtle", "wo_ceo"];
    expect(ids.map((id) => itemById(id)!.price)).toEqual([1200, 1400, 1600, 1800, 2000, 2400]);
    expect(itemLookValue("wo_ceo")).toBe(1200 * PERMANENT_MULTIPLIER);
    // 옷 칸 다른 옷(최고 지하철 숏패딩 600P)보다 비싸다
    expect(itemById("wo_vest")!.price).toBeGreaterThan(itemById("wr_puffer")!.price);
  });
});

describe("계절 보따리상 ×1.5", () => {
  it("하루권 10P · 펫 100P 단위, 점수는 올리기 전 값", () => {
    expect(itemById("sc_goguma")!.price).toBe(230); // 150
    expect(itemById("sc_padding")!.price).toBe(1800); // 1,200
    expect(seasonPrice("sc_padding")).toEqual({ day: 1800, perm: 7200 });
    expect(itemById("sc_snowduck")!.price).toBe(7500); // 5,000
    expect(seasonPrice("sc_snowduck")).toEqual({ day: null, perm: 7500 });
    expect(itemLookValue("sc_padding")).toBe(1200 * PERMANENT_MULTIPLIER);
    expect(itemLookValue("sc_snowduck")).toBe(5000 / PET_PRICE_UP);
    for (const it of ITEMS.filter((i) => i.seasonSet)) {
      expect(it.price, it.id).toBe(raisedSeasonPrice(tierPriceOf(it), it.slot === "pet"));
      expect(resellKindBlock(it.id), it.id).not.toBeNull(); // 되팔 수 없어 차익 없음
    }
  });
});

describe("가구 보따리상 ×1.5", () => {
  it("표 값 × 2 × 1.5 (× 12/12 올림), 되팔기는 산 값(옛 값)보다 적다", () => {
    expect(FURNITURE.find((f) => f.id === "winter_stove")!.price).toBe(4320); // 360 × 2 × 1.5 × 4 (12/12 ×4) — 전 2,880
    expect(FURNITURE.find((f) => f.id === "knit_rug")!.price).toBe(2400); // 전 1,600
    for (const f of FURNITURE.filter((f) => f.seasonWeek)) {
      const old = f.price / 1.5;
      expect(sellPrice(f), f.id).toBeLessThan(old);
    }
    expect(SELL_BACK_RATE * 1.5).toBeLessThan(1);
  });
});
