import { describe, expect, it } from "vitest";
import { addDays, dayStartMs } from "../gameDay";
import { hash01 } from "../forage/rules";
import { foodBasePrice, OPEN_SEA_RECIPE_IDS, recipeById, RECIPES, type CookGrade, type Recipe } from "./catalog";
import { ORDER_COUNT, ORDER_V2_DAY, orderBoardOf, orderedFoods, orderReward, todaysOrders } from "./orders";

/** 12/10 전 판의 뽑기 그대로 (그때 카탈로그 = 지금 카탈로그에서 먼바다 20개를 뺀 것 — 뒤에 붙였으니 차례도 같다) */
function oldOrders(day: string): string[] {
  const old = RECIPES.filter((r) => !OPEN_SEA_RECIPE_IDS.includes(r.id));
  const pool = (grades: readonly CookGrade[]): Recipe[] => old.filter((r) => !r.secret && grades.includes(r.grade));
  let i = 0;
  const r = () => hash01(`cook-order:${day}#${i++}`);
  const picked: string[] = [];
  const pick = (list: readonly Recipe[]) => {
    const left = list.filter((x) => !picked.includes(x.id));
    const one = left[Math.min(left.length - 1, Math.floor(r() * left.length))];
    picked.push(one.id);
    return one.id;
  };
  return [pick(pool(["basic"])), pick(pool(["adv"])), pick(pool(["rare", "adv"]))];
}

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

describe("12/10 뽑는 법 v2 (레시피 id로) · 이관", () => {
  it("ORDER_V2_DAY 전 날짜는 예전 판과 똑같다 (배포하는 날 주문이 바뀌지 않는다)", () => {
    for (let i = 0; i < 120; i++) {
      const day = addDays("20261101", i);
      if (day >= ORDER_V2_DAY) break;
      expect(todaysOrders(day).map((o) => o.recipe), day).toEqual(oldOrders(day));
    }
  });

  it("v2: 날마다 3개 (기본 · 고급 · 희귀나 고급), 같은 날은 늘 같고, 먼바다 레시피는 주문에 안 나온다", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const day = addDays(ORDER_V2_DAY, i);
      const list = todaysOrders(day);
      expect(todaysOrders(day)).toEqual(list);
      const rs = list.map((o) => recipeById(o.recipe)!);
      expect(rs.map((r) => r.grade).slice(0, 2)).toEqual(["basic", "adv"]);
      expect(["adv", "rare"]).toContain(rs[2].grade);
      expect(new Set(rs.map((r) => r.id)).size).toBe(3);
      for (const r of rs) {
        expect(r.secret, r.id).toBeUndefined();
        expect(OPEN_SEA_RECIPE_IDS.includes(r.id), `${day} ${r.id}`).toBe(false);
      }
      seen.add(list.map((o) => o.recipe).join());
    }
    expect(seen.size).toBeGreaterThan(190);
  });

  it("v2는 목록 차례와 상관없다: 후보를 뒤섞어도 같은 결과 (레시피를 더해도 그 레시피가 이기는 칸만 바뀐다)", () => {
    const pickBy = (day: string, list: readonly Recipe[], slot: number) => [...list].sort((a, b) => hash01(`cook-order2:${day}#${slot}|${a.id}`) - hash01(`cook-order2:${day}#${slot}|${b.id}`))[0].id;
    const basics = RECIPES.filter((r) => r.grade === "basic" && !r.secret && !OPEN_SEA_RECIPE_IDS.includes(r.id));
    for (let i = 0; i < 30; i++) {
      const day = addDays(ORDER_V2_DAY, i);
      expect(todaysOrders(day)[0].recipe).toBe(pickBy(day, [...basics].reverse(), 0));
    }
  });
});

