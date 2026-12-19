import { describe, expect, it } from "vitest";
import { isShopListed, itemById, NAME_THEME_GRADE_PRICE_RANGE, NAME_THEMES, nameStyleOfLook, nameThemeOf, sanitizeLook } from "./index";

// 12/17 반짝 공방 이름표 테마 (이름 글자 칸 · 영구 · 되팔기 불가)
describe("이름표 테마 18종", () => {
  it("18종, id 겹치지 않음, 값은 등급별 확정값", () => {
    expect(NAME_THEMES).toHaveLength(18);
    expect(new Set(NAME_THEMES.map((r) => r.id)).size).toBe(18);
    expect(NAME_THEME_GRADE_PRICE_RANGE).toEqual({ fine: [40000, 60000], rare: [80000, 110000], legend: [150000, 200000] });
    expect(NAME_THEMES.filter((r) => r.grade === "fine")).toHaveLength(5);
    expect(NAME_THEMES.filter((r) => r.grade === "rare")).toHaveLength(7);
    expect(NAME_THEMES.filter((r) => r.grade === "legend")).toHaveLength(6);
    for (const r of NAME_THEMES) { const [lo, hi] = NAME_THEME_GRADE_PRICE_RANGE[r.grade]; expect(r.price).toBeGreaterThanOrEqual(lo); expect(r.price).toBeLessThanOrEqual(hi); }
    expect(new Set(NAME_THEMES.map((r) => r.price)).size).toBe(NAME_THEMES.length);
  });

  it("아이템은 이름 글자(nameColor) 칸 · 반짝 공방 전용 · 상점 목록 밖", () => {
    for (const r of NAME_THEMES) {
      const it = itemById(r.id)!;
      expect(it.slot).toBe("nameColor");
      expect(it.spark).toBe(true);
      expect(it.price).toBe(r.price);
      expect(isShopListed(it)).toBe(false);
      expect(nameThemeOf(r.id)).toBe(r);
    }
  });

  it("착용 목록에 실려 다른 사람에게 간다 (이름 글자 칸이라 기존 이름 글자와 하나만)", () => {
    expect(sanitizeLook(["nt_crown"])).toContain("nt_crown");
    expect(nameStyleOfLook(["nt_galaxy", "np_wood"])).toEqual({ color: "nt_galaxy", plate: "np_wood" });
    const both = sanitizeLook(["nt_galaxy", "nf_rainbow"]);
    expect(both.filter((id) => itemById(id)?.slot === "nameColor")).toHaveLength(1);
  });
});
