import { describe, expect, it } from "vitest";
import { FOOD_IDS, RECIPES } from "@/lib/cooking/catalog";
import { COURSE_ART_IDS, FOOD_ART_IDS, foodIconGrid, foodTint, POT_FRAMES, potGrid } from "./foodArt";

/** 12/3 2차 코스 10개 + 탄 코스 (요리 칸 id는 다른 쪽에서 붙인다 — 그림은 id로 먼저) */
const COURSE_IDS = ["c_country", "c_office", "c_seafood", "c_campfire", "c_hunter", "c_angler", "c_sparkle", "c_blossom", "c_winter", "c_dragon"];
const BURNT_COURSE = "x_course";

const box = (g: ReturnType<typeof foodIconGrid>) => {
  let x0 = 99,
    y0 = 99,
    x1 = -1,
    y1 = -1,
    n = 0;
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++)
      if ((g.get(x, y) & 255) > 0) {
        n++;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  return { x0, y0, x1, y1, n };
};

describe("요리 아이콘 (12/1)", () => {
  it("레시피마다(1차 55 + 2차 45 + 12/9 양식장 8 + 12/10 먼바다 20) 제 그림이 있다", () => {
    expect(RECIPES.length).toBe(128);
    for (const r of RECIPES) expect(FOOD_ART_IDS, r.id).toContain(r.id);
  });
  it("코스 10개도 제 그림이 있다", () => {
    for (const id of COURSE_IDS) expect(COURSE_ART_IDS, id).toContain(id);
  });
  it("요리 칸 id 모두(요리·탄 요리·정체불명 죽·코스·탄 코스) 16×16 안에 그려지고 비어 있지 않다", () => {
    for (const id of [...FOOD_IDS, ...COURSE_IDS, BURNT_COURSE]) {
      const g = foodIconGrid(id);
      expect([g.w, g.h]).toEqual([16, 16]);
      expect(box(g).n, id).toBeGreaterThan(30);
    }
  });
  it("레시피·코스 그림은 서로 한 칸이라도 다르다 (똑같은 그림 금지)", () => {
    const seen = new Map<string, string>();
    for (const id of [...RECIPES.map((r) => r.id), ...COURSE_IDS]) {
      const k = foodIconGrid(id).px.join();
      expect(seen.get(k), `${id} = ${seen.get(k)}`).toBeUndefined();
      seen.set(k, id);
    }
  });
  it("모르는 id는 기본 사발 그림이라 레시피·코스는 그것과 겹치지 않는다", () => {
    const fallback = foodIconGrid("r_nope").px.join();
    for (const id of [...RECIPES.map((r) => r.id), ...COURSE_IDS]) expect(foodIconGrid(id).px.join(), id).not.toBe(fallback);
  });
  it("2차 레시피·탄 코스도 탄 그림이 원래와 다르다", () => {
    for (const r of RECIPES.slice(55)) expect(foodIconGrid(`x${r.id.slice(1)}`).px.join(), r.id).not.toBe(foodIconGrid(r.id).px.join());
    expect(foodIconGrid(BURNT_COURSE).px.join()).not.toBe(foodIconGrid("c_country").px.join());
  });
  it("대표 색은 모든 레시피·코스에서 테·그릇 색이 아니다", () => {
    for (const id of [...RECIPES.map((r) => r.id), ...COURSE_IDS, BURNT_COURSE]) expect(foodTint(id), id).not.toBe(0x1e1c1a);
  });
  it("탄 요리는 원래 요리와 다르게 (그을린 색)", () => {
    const a = foodIconGrid("r_mackgrill").px.join();
    const b = foodIconGrid("x_mackgrill").px.join();
    expect(a).not.toBe(b);
  });
  it("대표 색은 그릇·테가 아닌 음식 색", () => {
    expect(foodTint("r_mangdungstew")).not.toBe(0x1e1c1a);
  });
  it("냄비 그림 3장", () => {
    for (let f = 0; f < POT_FRAMES; f++) expect(box(potGrid(f)).n).toBeGreaterThan(200);
  });
});
