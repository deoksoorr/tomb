import { describe, expect, it } from "vitest";
import { FOOD_IDS, RECIPES } from "@/lib/cooking/catalog";
import { FOOD_ART_IDS, foodIconGrid, foodTint, POT_FRAMES, potGrid } from "./foodArt";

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
  it("1차 레시피마다 제 그림이 있다", () => {
    for (const r of RECIPES) expect(FOOD_ART_IDS, r.id).toContain(r.id);
  });
  it("요리 칸 id 모두(요리·탄 요리·정체불명 죽) 16×16 안에 그려지고 비어 있지 않다", () => {
    for (const id of FOOD_IDS) {
      const g = foodIconGrid(id);
      expect([g.w, g.h]).toEqual([16, 16]);
      expect(box(g).n, id).toBeGreaterThan(30);
    }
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
