import { describe, expect, it } from "vitest";
import { FARM_FISH_TABLE } from "../forage/farmFish";
import { speciesById } from "../forage/catalog";
import { buffById, FARM_RECIPE_IDS, foodBasePrice, ING_TAGS, isFnBuff, recipeById, RECIPES, tagsOf } from "./catalog";
import { hintLines, ingLineText, knownIngLines } from "./view";

// 12/9 운영자 「양식장 새 생선들도 요리랑 섞어야」: 달물결 양식장 표의 물고기로 만드는 요리 8개

const FARM = FARM_RECIPE_IDS.map((id) => recipeById(id)!);
const farmFish = new Set(FARM_FISH_TABLE.map((x) => x.id));

describe("12/9 양식장 요리", () => {
  it("8개 (기본 2 · 고급 2 · 희귀 3 · 전설 1), 기본은 처음부터 공개, 카탈로그 맨 뒤", () => {
    expect(FARM.map((r) => r.grade)).toEqual(["basic", "basic", "adv", "adv", "rare", "rare", "rare", "legend"]);
    expect(FARM.filter((r) => r.open).map((r) => r.id)).toEqual(["r_pufferbroth", "r_greenlingbraise"]);
    // 12/10 그 뒤에 먼바다 20개가 붙었다
    expect(RECIPES.slice(100, 108).map((r) => r.id)).toEqual(FARM_RECIPE_IDS);
  });

  it("요리마다 양식장 표의 물고기가 하나 이상 들어가고, 양식장 전용 3종(전복·다금바리·황금 넙치)이 모두 쓰인다", () => {
    for (const r of FARM) expect(r.ing.some((i) => typeof i === "string" && farmFish.has(i)), r.name).toBe(true);
    const used = new Set(FARM.flatMap((r) => r.ing.filter((i): i is string => typeof i === "string")));
    for (const id of ["f_abalone", "f_dageumbari", "f_goldflounder"]) expect(used.has(id), id).toBe(true);
  });

  it("버프: 새 요리끼리 꾸미기 버프가 겹치지 않고, 처음 쓰이는 사전 버프(꼬마·길쭉)를 쓴다", () => {
    const cos = FARM.flatMap((r) => r.buffs.filter((b) => !isFnBuff(buffById(b)!)));
    expect(new Set(cos).size).toBe(cos.length);
    const fns = FARM.flatMap((r) => r.buffs.filter((b) => isFnBuff(buffById(b)!)));
    expect(new Set(fns).size).toBe(fns.length);
    const before = new Set(RECIPES.slice(0, 100).flatMap((r) => r.buffs));
    expect(before.has("size.tiny") || before.has("size.tall")).toBe(false);
    expect(cos).toEqual(expect.arrayContaining(["size.tiny", "size.tall"]));
  });

  it("넣는 수: 드문 재료(★3 이상)는 ×1, 전설은 모두 ×1", () => {
    for (const r of FARM)
      r.ing.forEach((i, k) => {
        if (typeof i === "string" && speciesById(i)!.rarity >= 3) expect(r.qty[k], `${r.name} ${i}`).toBe(1);
      });
    expect(recipeById("r_goldflounderset")!.qty).toEqual([1, 1, 1]);
  });

  it("판매가 = 재료 판매가 × 넣는 수 합 × 1.1 ÷ 성공 확률 (그대로) — 등급 차례로 오른다", () => {
    const p = (id: string) => foodBasePrice(id);
    expect(p("r_pufferbroth")).toBe(Math.round(((12 * 3 + 5) * 1.1) / 0.9));
    expect(p("r_goldflounderset")).toBe(Math.round(((156 + 69 + 30) * 1.1) / 0.3));
    expect(p("r_pufferbroth")).toBeLessThan(p("r_farmsashimi"));
    expect(p("r_farmsashimi")).toBeLessThan(p("r_dageumbarisashimi"));
    expect(p("r_dageumbarisashimi")).toBeLessThan(p("r_goldflounderset"));
  });

  it("재료 묶음: 전복 = 조개, 다금바리·황금 넙치 = 바다고기 (전복은 바다고기 아님)", () => {
    expect(tagsOf("f_abalone")).toEqual(["clam"]);
    expect(tagsOf("f_dageumbari")).toEqual(["seaFish"]);
    expect(tagsOf("f_goldflounder")).toEqual(["seaFish"]);
    expect(ING_TAGS.seaFish).not.toContain("f_abalone");
  });

  it("레시피 북: 얻는 곳은 양식장, 희귀·전설 힌트는 묶음 이름", () => {
    expect(knownIngLines(recipeById("r_abaloneporridge")!).map(ingLineText)[0]).toBe("전복 ×1 · 양식장 낚시(바닷가)");
    expect(hintLines(recipeById("r_dageumbarisashimi")!).map(ingLineText)[0]).toBe("다금바리 · 양식장 낚시(바닷가)");
    expect(hintLines(recipeById("r_goldflounderset")!).map((l) => l.label)).toEqual(["어떤 전설 바다고기", "어떤 아주 희귀 바다고기", "어떤 희귀 조개"]);
  });
});
