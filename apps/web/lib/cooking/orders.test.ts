import { describe, expect, it } from "vitest";
import { addDays, dayStartMs } from "../gameDay";
import { foodBasePrice, recipeById } from "./catalog";
import { ORDER_COUNT, orderBoardOf, orderedFoods, orderReward, todaysOrders } from "./orders";

// 12/3 요리 2차 「오늘의 주문」: 하루 3개 (기본 · 고급 · 희귀나 고급), 날짜로 정해지고, 보상 = 기본 판매가 × 1.5

describe("오늘의 주문", () => {
  it("날짜마다 3개, 같은 날은 늘 같고, 하루 안에 겹치지 않는다 (비밀·전설 없음)", () => {
    const days = Array.from({ length: 60 }, (_, i) => addDays("20261201", i));
    const seen = new Set<string>();
    for (const day of days) {
      const list = todaysOrders(day);
      expect(list).toHaveLength(ORDER_COUNT);
      expect(todaysOrders(day)).toEqual(list);
      expect(list.map((o) => o.idx)).toEqual([0, 1, 2]);
      expect(new Set(list.map((o) => o.recipe)).size).toBe(3);
      const rs = list.map((o) => recipeById(o.recipe)!);
      expect(rs[0].grade).toBe("basic");
      expect(rs[1].grade).toBe("adv");
      expect(["adv", "rare"]).toContain(rs[2].grade);
      for (const r of rs) expect(r.secret).toBeUndefined();
      seen.add(list.map((o) => o.recipe).join());
    }
    // 날마다 바뀐다 (60일 동안 거의 다 다르게)
    expect(seen.size).toBeGreaterThan(50);
  });

  it("보상 = 기본 판매가 × 1.5 (반올림)", () => {
    for (const o of todaysOrders("20261203")) expect(o.reward).toBe(Math.round(foodBasePrice(o.recipe) * 1.5));
    expect(orderReward("r_chubfry")).toBe(Math.round(foodBasePrice("r_chubfry") * 1.5));
  });

  it("주문판: 낸 것 표시·다음 주문 시각(다음 날 새벽 5시), 가방 표시는 안 낸 것만", () => {
    const b = orderBoardOf("20261203", [1]);
    expect(b.resetAt).toBe(dayStartMs("20261204"));
    expect(b.list.map((o) => o.done)).toEqual([false, true, false]);
    const m = orderedFoods(b);
    expect([...m.keys()]).toEqual([b.list[0].recipe, b.list[2].recipe]);
    expect(orderedFoods(null).size).toBe(0);
  });
});
