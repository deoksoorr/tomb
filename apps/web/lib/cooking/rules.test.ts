import { describe, expect, it } from "vitest";
import { gradedPrice, isSpeciesId, speciesById } from "../forage/catalog";
import {
  BUFFS,
  buffById,
  burntIdOf,
  COOK_TITLES,
  cookPerkOf,
  foodBasePrice,
  foodName,
  FOOD_IDS,
  ING_TAGS,
  isFnBuff,
  MYSTERY_FOOD,
  NO_COOK_PERK,
  PHASE1_RECIPES,
  RECIPES,
  recipeById,
  recipeOfFood,
  SOOT_BUFF,
  type IngTag,
} from "./catalog";
import {
  applyEat,
  buffDurationMs,
  buffsOfFood,
  cookTitlesReached,
  cookXpOf,
  fnOf,
  foodSellPrice,
  greatChance,
  matchRecipes,
  recipeAccepts,
  recipeTake,
  cookRoom,
  timesFromBag,
  COOK_BATCH_MAX,
  rollOutcome,
  successChance,
  type ActiveBuff,
} from "./rules";

const MIN = 60_000;
const seq = (...xs: number[]) => {
  let i = 0;
  return () => xs[i++] ?? 0;
};

const P1 = RECIPES.slice(0, PHASE1_RECIPES);
const P2 = RECIPES.slice(PHASE1_RECIPES, 100);
/** 12/9 달물결 양식장 요리 8개 (뒤에 이어 붙였다) */
const FARM = RECIPES.slice(100, 108);
/** 12/10 먼바다 요리 20개 (그 뒤에 이어 붙였다 — lib/cooking/openSeaCook.test) */
const OPEN = RECIPES.slice(108);

describe("요리 카탈로그 (1차 55개 + 12/3 2차 45개 + 12/9 양식장 8개)", () => {
  it("1차: 기본 40 · 고급 10 · 희귀 5, 2차: 고급 20 · 희귀 15 · 전설 6 · 비밀 4 — id·이름이 겹치지 않고 처음 공개는 기본 40개 전부", () => {
    expect(RECIPES).toHaveLength(128);
    const by = (list: readonly (typeof RECIPES)[number][], g: string) => list.filter((r) => r.grade === g && !r.secret).length;
    expect([by(P1, "basic"), by(P1, "adv"), by(P1, "rare"), by(P1, "legend")]).toEqual([40, 10, 5, 0]);
    expect([by(P2, "basic"), by(P2, "adv"), by(P2, "rare"), by(P2, "legend"), P2.filter((r) => r.secret).length]).toEqual([0, 20, 15, 6, 4]);
    expect([by(FARM, "basic"), by(FARM, "adv"), by(FARM, "rare"), by(FARM, "legend"), FARM.filter((r) => r.secret).length]).toEqual([2, 2, 3, 1, 0]);
    expect([by(OPEN, "basic"), by(OPEN, "adv"), by(OPEN, "rare"), by(OPEN, "legend"), OPEN.filter((r) => r.secret).length]).toEqual([5, 7, 5, 3, 0]);
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(128);
    expect(new Set(RECIPES.map((r) => r.name)).size).toBe(128);
    expect(RECIPES.filter((r) => r.open).every((r) => r.grade === "basic")).toBe(true);
    expect(RECIPES.filter((r) => r.open)).toHaveLength(47);
    expect(RECIPES.filter((r) => r.grade !== "basic").some((r) => r.open)).toBe(false);
  });

  it("재료는 모두 진짜 종(lib/forage SPECIES), 기본 2개·고급/희귀 3개, 희귀는 희귀 재료(★3 이상) 하나 이상", () => {
    for (const r of RECIPES) {
      for (const i of r.ing) if (typeof i === "string") expect(isSpeciesId(i), `${r.name}: ${i}`).toBe(true);
      expect(r.ing.length, r.name).toBe(r.grade === "basic" ? 2 : 3);
      if (r.grade === "rare") expect(r.ing.some((i) => typeof i === "string" && speciesById(i)!.rarity >= 3), r.name).toBe(true);
    }
  });

  it("버프는 모두 사전에 있고, 12/1 수정대로 수영·탈것 버프가 없다", () => {
    for (const r of RECIPES) for (const b of r.buffs) expect(buffById(b), `${r.name}: ${b}`).toBeTruthy();
    expect(BUFFS.some((b) => /수영|탈것/.test(b.name))).toBe(false);
    expect(recipeById("r_willowsoup")!.buffs).toEqual(["fn.skillCd"]);
    expect(recipeById("r_cicadabingsu")!.ing).toEqual(["b_cicada", "h_agar"]);
  });

  it("12/3 2차 운영자 수정: 곰취 우럭쌈 = 희귀 출현, 잉어왕 코스 + 판매가, 불로초 백숙 + 구매가, 상점 판매·구매는 전설만", () => {
    expect(recipeById("r_gomchwissam")!.buffs).toEqual(["fn.rareSpawn"]);
    expect(recipeById("r_kingcourse")!.buffs).toContain("fn.sellUp");
    expect(recipeById("r_elixirstew")!.buffs).toContain("fn.buyDown");
    for (const r of RECIPES) if (r.buffs.some((b) => b === "fn.sellUp" || b === "fn.buyDown")) expect(r.grade, r.name).toBe("legend");
    // 희귀 사냥 요리 사다리 (공격 +15% · 경험치 +15% · 야근 빌딩 +10초)
    const rareFn = new Set(RECIPES.filter((r) => r.grade === "rare").flatMap((r) => r.buffs));
    for (const id of ["fn.huntAtk2", "fn.huntExp2", "fn.towerSec"]) expect(rareFn.has(id), id).toBe(true);
    // 한 요리의 꾸미기는 칸마다 하나, 기능은 2개까지
    for (const r of RECIPES) {
      const cos = r.buffs.filter((b) => !isFnBuff(buffById(b)!)).map((b) => b.split(".")[0]);
      expect(new Set(cos).size, r.name).toBe(cos.length);
      expect(r.buffs.length - cos.length, r.name).toBeLessThanOrEqual(2);
    }
    // 비밀 레시피는 처음 공개가 아니다 · 숯 장인 정식은 탄 요리 3번
    expect(RECIPES.filter((r) => r.secret).map((r) => r.name)).toEqual(["숯 장인 정식", "야근 특식", "고래 국밥", "여우 꼬리 떡"]);
    expect(RECIPES.filter((r) => r.secret).some((r) => r.open)).toBe(false);
    expect(recipeById("r_charcoalset")!.needBurnt).toBe(3);
  });

  it("1차 버프: 기능 12종, 꾸미기 41종 (탄 요리 그을음 빼고) (상점 판매·구매는 전설 전용이라 없다)", () => {
    const used = new Set(P1.flatMap((r) => r.buffs));
    const fn = [...used].filter((id) => isFnBuff(buffById(id)!));
    expect(fn.sort()).toEqual(
      ["fn.auto", "fn.bigFish", "fn.biteWait", "fn.crit", "fn.gatherExtra", "fn.huntAtk", "fn.huntExp", "fn.huntHp", "fn.move", "fn.potion", "fn.presence", "fn.skillCd"].sort(),
    );
    expect(used.size - fn.length).toBe(41);
  });

  it("재료 묶음의 종은 모두 진짜 종이고 비어 있지 않다", () => {
    for (const [tag, ids] of Object.entries(ING_TAGS) as [IngTag, readonly string[]][]) {
      expect(ids.length, tag).toBeGreaterThan(0);
      for (const id of ids) expect(isSpeciesId(id), `${tag}: ${id}`).toBe(true);
    }
    expect(ING_TAGS.freshFish).toContain("f_crucian");
    expect(ING_TAGS.freshFish).not.toContain("f_shoe");
    expect(ING_TAGS.seaFish).toContain("f_yellowtail");
    expect(ING_TAGS.seaFish).not.toContain("f_cuttle");
    expect(ING_TAGS.wingBug).toContain("b_swallowtail");
  });

  it("재료가 똑같은 레시피는 없다 (12/1 꿀벌 꿀물 → 꿀벌 꿀떡 꿀벌 + 쑥)", () => {
    const key = (r: (typeof RECIPES)[number]) => r.ing.map(String).sort().join("+");
    const groups = new Map<string, string[]>();
    for (const r of RECIPES) groups.set(key(r), [...(groups.get(key(r)) ?? []), r.id]);
    expect([...groups.values()].filter((g) => g.length > 1)).toEqual([]);
    expect(recipeById("r_honeytteok")).toMatchObject({ name: "꿀벌 꿀떡", ing: ["b_bee", "h_mugwort"], buffs: ["aura.heart"] });
  });

  it("요리 칸 id: 요리 = 레시피 id, 탄 요리 = x_…", () => {
    expect(burntIdOf("r_chubfry")).toBe("x_chubfry");
    expect(recipeOfFood("x_chubfry")?.id).toBe("r_chubfry");
    expect(foodName("x_chubfry")).toBe("탄 피라미 튀김");
    // 레시피마다 요리·탄 요리 + 정체불명 죽
    expect(FOOD_IDS.filter((id) => !id.startsWith("c_") && id !== "x_course")).toHaveLength(257);
    expect(foodName(MYSTERY_FOOD)).toBe("정체불명 죽");
    expect(foodBasePrice(MYSTERY_FOOD)).toBe(20);
    expect(buffsOfFood(MYSTERY_FOOD)).toEqual(["color.sick"]);
    expect(buffDurationMs(MYSTERY_FOOD, NO_COOK_PERK)).toBe(30 * MIN);
  });
});

describe("판매가", () => {
  it("재료 판매가 × 넣는 수의 합 × 1.1 ÷ 성공 확률 (반올림), 12/4 탄 요리는 그 절반", () => {
    const sp = (id: string) => gradedPrice(speciesById(id)!, 0);
    // 12/2 확률 고정 90/75/55% → 값도 그 확률로 나눈다
    expect(foodBasePrice("r_chubfry")).toBe(Math.round(((sp("f_chub") * 3 + sp("o_seasalt")) * 1.1) / 0.9));
    expect(foodBasePrice("r_bollakgrill")).toBe(Math.round(((sp("f_bollak") * 3 + sp("h_bellflower") * 2 + sp("o_seasalt")) * 1.1) / 0.75));
    expect(foodBasePrice("r_songigrill")).toBe(Math.round(((sp("h_songi") + sp("o_seasalt") * 3 + sp("o_coal") * 2) * 1.1) / 0.55));
    expect(foodBasePrice("x_songigrill")).toBe(Math.round(foodBasePrice("r_songigrill") * 0.5));
    // 아주 싼 요리라도 탄 요리는 최소 1P
    expect(Math.min(...RECIPES.map((r) => foodBasePrice(burntIdOf(r.id))))).toBeGreaterThanOrEqual(1);
  });
  it("별 셋 주방장 +10% · 상점 판매가 버프 +10%는 곱하고, 탄 요리·정체불명 죽은 그대로", () => {
    const base = foodBasePrice("r_songigrill");
    expect(foodSellPrice("r_songigrill", 0.1, 0.1)).toBe(Math.round(base * 1.1 * 1.1));
    expect(foodSellPrice("x_songigrill", 0.1, 0.1)).toBe(foodBasePrice("x_songigrill"));
    // 12/4 정체불명 죽 20P (칭호·버프 곱 없음)
    expect(foodSellPrice("x_mystery", 0.1, 0.1)).toBe(20);
  });
});

describe("확률·대성공", () => {
  const basic = recipeById("r_chubfry")!;
  const adv = recipeById("r_bollakgrill")!;
  const rare = recipeById("r_songigrill")!;
  it("12/2 등급 확률 고정 90/75/55/30% (숙련도 없음) + 칭호 성공 보너스", () => {
    expect(successChance(basic, NO_COOK_PERK)).toBe(0.9);
    expect(successChance(adv, NO_COOK_PERK)).toBe(0.75);
    expect(successChance(rare, NO_COOK_PERK)).toBe(0.55);
    expect(successChance({ grade: "legend" }, NO_COOK_PERK)).toBe(0.3);
    expect(successChance(rare, cookPerkOf("t_cook150"))).toBe(0.58);
    expect(successChance(basic, { success: 0.5 })).toBe(1);
  });
  it("대성공 10% 고정 + 칭호 (유령 +2%p · 맛집 +3%p · 별 셋 +5%p)", () => {
    expect(greatChance(NO_COOK_PERK)).toBe(0.1);
    expect(greatChance(cookPerkOf("t_cook30"))).toBeCloseTo(0.12);
    expect(greatChance(cookPerkOf("t_cook150"))).toBeCloseTo(0.13);
    expect(greatChance(cookPerkOf("t_cook3000"))).toBeCloseTo(0.15);
  });
  it("굴림: 먼저 성공(난수 < 확률), 성공이면 대성공(난수 < 대성공 확률)", () => {
    expect(rollOutcome(0.5, 0.1, seq(0.49, 0.5))).toBe("ok");
    expect(rollOutcome(0.5, 0.1, seq(0.49, 0.05))).toBe("great");
    expect(rollOutcome(0.5, 0.1, seq(0.5))).toBe("burnt");
    expect(rollOutcome(1, 0.1, seq(0.9999, 0.2))).toBe("ok");
  });
  it("요리 경험치: 기본 1 · 고급 2 · 희귀 4 · 전설 8", () => {
    expect([cookXpOf(basic), cookXpOf(adv), cookXpOf(rare), cookXpOf({ grade: "legend" })]).toEqual([1, 2, 4, 8]);
  });
});

describe("재료 맞추기", () => {
  it("차례와 상관없이 같은 재료면 맞고, 개수가 다르거나 다른 재료면 안 맞는다", () => {
    const r = recipeById("r_bollakgrill")!;
    expect(recipeAccepts(r, ["o_seasalt", "f_bollak", "h_bellflower"])).toBe(true);
    expect(recipeAccepts(r, ["o_seasalt", "f_bollak"])).toBe(false);
    expect(recipeAccepts(r, ["o_seasalt", "f_bollak", "h_deodeok"])).toBe(false);
  });
  it("묶음 재료는 그 묶음의 아무 종이나", () => {
    const r = { ing: [{ tag: "mushroom" as const }, "o_seasalt"] };
    expect(recipeAccepts(r, ["h_songi", "o_seasalt"])).toBe(true);
    expect(recipeAccepts(r, ["o_seasalt", "h_reishi"])).toBe(true);
    expect(recipeAccepts(r, ["h_mugwort", "o_seasalt"])).toBe(false);
  });
  it("재료로 레시피 찾기 (차례 상관없이)", () => {
    expect(matchRecipes(["h_dandelion", "b_bee"]).map((r) => r.id)).toEqual(["r_dandeliontea"]);
    expect(matchRecipes(["h_mugwort", "b_bee"]).map((r) => r.id)).toEqual(["r_honeytteok"]);
    expect(matchRecipes(["b_bee", "b_bee"])).toEqual([]);
  });
});

describe("버프 시간·중첩", () => {
  const now = 1_000_000;
  it("지속: 기본·고급 30분, 희귀 45분, 탄 요리 10분, 정체불명 죽 30분, 칭호 버프 시간 +15%", () => {
    expect(buffDurationMs("r_chubfry", NO_COOK_PERK)).toBe(30 * MIN);
    expect(buffDurationMs("r_bollakgrill", NO_COOK_PERK)).toBe(30 * MIN);
    expect(buffDurationMs("r_songigrill", NO_COOK_PERK)).toBe(45 * MIN);
    expect(buffDurationMs("x_songigrill", NO_COOK_PERK)).toBe(10 * MIN);
    expect(buffDurationMs("x_mystery", NO_COOK_PERK)).toBe(30 * MIN);
    expect(buffDurationMs("r_songigrill", cookPerkOf("t_cook500"))).toBe(Math.round(45 * MIN * 1.15));
    expect(buffsOfFood("x_chubfry")).toEqual([SOOT_BUFF]);
  });

  it("꾸미기: 같은 칸은 새 것으로 바뀐다", () => {
    const a = applyEat([], ["color.silver"], now, 30 * MIN);
    const b = applyEat(a.next, ["color.spicy"], now + 1, 30 * MIN);
    expect(b.next.map((x) => x.id)).toEqual(["color.spicy"]);
    expect(b.removed).toEqual(["color.silver"]);
  });

  it("꾸미기 다섯째 칸을 먹으면 가장 오래된 것이 빠진다 (최대 4)", () => {
    let list: ActiveBuff[] = [];
    ["color.silver", "aura.steam", "foot.fire", "head.zzz"].forEach((id, i) => (list = applyEat(list, [id], now + i, 30 * MIN).next));
    const r = applyEat(list, ["walk.waddle"], now + 10, 30 * MIN);
    expect(r.next.map((x) => x.id)).toEqual(["aura.steam", "foot.fire", "head.zzz", "walk.waddle"]);
    expect(r.removed).toEqual(["color.silver"]);
  });

  it("기능: 같은 종류는 시간만 처음부터, 셋째 종류는 가장 오래된 것을 밀어낸다 (최대 2). 꾸미기 4개와 따로 센다", () => {
    let list = applyEat([], ["fn.move"], now, 30 * MIN).next;
    list = applyEat(list, ["fn.auto"], now + 1, 30 * MIN).next;
    list = applyEat(list, ["color.silver", "aura.steam", "foot.fire", "head.zzz"], now + 2, 30 * MIN).next;
    expect(list).toHaveLength(6);
    // 같은 종류: 시간만 다시 (자리는 그대로, 가장 최근으로)
    const again = applyEat(list, ["fn.move"], now + 20 * MIN, 30 * MIN);
    expect(again.removed).toEqual([]);
    expect(again.next.find((b) => b.id === "fn.move")!.until).toBe(now + 50 * MIN);
    // 셋째 종류 → 이제 가장 오래된 기능 버프는 fn.auto
    const third = applyEat(again.next, ["fn.huntAtk"], now + 21 * MIN, 30 * MIN);
    expect(third.removed).toEqual(["fn.auto"]);
    expect(fnOf(third.next, now + 21 * MIN)).toEqual({ move: 0.1, huntAtk: 0.1 });
  });

  it("같은 종류를 짧은 요리로 다시 먹어도 남은 시간이 더 길면 줄지 않는다", () => {
    const a = applyEat([], ["fn.move"], now, 60 * MIN).next;
    const b = applyEat(a, ["fn.move"], now + MIN, 30 * MIN).next;
    expect(b[0].until).toBe(now + 60 * MIN);
  });

  it("끝난 버프는 자리를 차지하지 않는다", () => {
    const a = applyEat([], ["color.silver", "fn.move"], now, 30 * MIN).next;
    expect(fnOf(a, now + 30 * MIN)).toEqual({});
    const b = applyEat(a, ["color.spicy"], now + 31 * MIN, 30 * MIN);
    expect(b.next.map((x) => x.id)).toEqual(["color.spicy"]);
    expect(b.removed).toEqual([]);
  });
});

describe("요리 칭호", () => {
  const first = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, "20261201"]));
  it("12/2 경험치 120·600·2,000 (옛 조건 × 4), 4,800은 희귀 요리 10종도, 12,000은 전설 요리 3종도 있어야", () => {
    expect(cookTitlesReached({ xp: 119, first: {} })).toEqual([]);
    expect(cookTitlesReached({ xp: 120, first: {} })).toEqual(["t_cook30"]);
    expect(cookTitlesReached({ xp: 2000, first: {} })).toEqual(["t_cook30", "t_cook150", "t_cook500"]);
    // 희귀 요리 9종이면 4,800 칭호는 아직, 10종이면 받는다 · 전설 3종이면 12,000 칭호
    const rares = RECIPES.filter((r) => r.grade === "rare").map((r) => r.id);
    expect(cookTitlesReached({ xp: 20000, first: first(rares.slice(0, 9)) })).toEqual(["t_cook30", "t_cook150", "t_cook500"]);
    expect(cookTitlesReached({ xp: 20000, first: first(rares.slice(0, 10)) })).toEqual(["t_cook30", "t_cook150", "t_cook500", "t_cook1200"]);
    const legends = RECIPES.filter((r) => r.grade === "legend").map((r) => r.id);
    expect(cookTitlesReached({ xp: 20000, first: first([...rares.slice(0, 10), ...legends.slice(0, 3)]) })).toHaveLength(5);
  });
  it("칭호 능력 표", () => {
    expect(COOK_TITLES.map((t) => [t.id, t.grade])).toEqual([
      ["t_cook30", "bronze"],
      ["t_cook150", "silver"],
      ["t_cook500", "gold"],
      ["t_cook1200", "legend"],
      ["t_cook3000", "mythic"],
    ]);
    expect(COOK_TITLES.map((t) => t.xp)).toEqual([120, 600, 2000, 4800, 12000]);
    expect(cookPerkOf("t_cook1200")).toMatchObject({ keepOne: 0.15, buffTime: 0.15 });
    expect(cookPerkOf("t_cook3000")).toMatchObject({ sell: 0.1, great: 0.05, ladle: true });
    expect(cookPerkOf("t_fish50")).toEqual(NO_COOK_PERK);
  });
});

describe("12/1 재료 수 · 여러 번 만들기", () => {
  it("재료 칸마다 넣는 수: 기본 ×3+×1, 고급 ×3·×2·×1, 희귀 ×1·×3·×2 — 드문 재료(★3 이상)는 ×3을 넣지 않는다", () => {
    for (const r of RECIPES) {
      expect(r.qty.length, r.name).toBe(r.ing.length);
      r.ing.forEach((i, k) => {
        const s = typeof i === "string" ? speciesById(i)! : null;
        if (s && s.rarity >= 3) expect(r.qty[k], `${r.name}: ${s.name}`).toBeLessThanOrEqual(2);
      });
    }
    expect(recipeById("r_chubfry")!.qty).toEqual([3, 1]);
    expect(recipeById("r_bollakgrill")!.qty).toEqual([3, 2, 1]);
    expect(recipeById("r_songigrill")!.qty).toEqual([1, 3, 2]);
  });

  it("recipeTake: 넣은 차례와 상관없이 칸에 맞춰 × 횟수", () => {
    const r = recipeById("r_bollakgrill")!;
    expect(recipeTake(r, ["o_seasalt", "f_bollak", "h_bellflower"])).toEqual({ o_seasalt: 1, f_bollak: 3, h_bellflower: 2 });
    expect(recipeTake(r, ["o_seasalt", "f_bollak", "h_bellflower"], 4)).toEqual({ o_seasalt: 4, f_bollak: 12, h_bellflower: 8 });
    expect(recipeTake(r, ["o_seasalt", "f_bollak"])).toBeNull();
  });

  it("가진 재료로 만들 수 있는 횟수", () => {
    expect(timesFromBag({ f_chub: 10, o_seasalt: 2 }, { f_chub: 3, o_seasalt: 1 })).toBe(2);
    expect(timesFromBag({ f_chub: 2 }, { f_chub: 3, o_seasalt: 1 })).toBe(0);
  });

  it("요리 칸 자리: 한 번이면 하나라도 자리가 있으면 1, 여러 번이면 모두 대성공·모두 탄 요리를 담을 만큼", () => {
    expect(cookRoom({}, "r_a", "x_a", 10, 20, 100)).toBe(10);
    expect(cookRoom({ r_a: 14 }, "r_a", "x_a", 10, 20, 100)).toBe(3);
    expect(cookRoom({ x_a: 18 }, "r_a", "x_a", 10, 20, 100)).toBe(2);
    expect(cookRoom({ r_b: 95 }, "r_a", "x_a", 10, 20, 100)).toBe(2);
    expect(cookRoom({ r_a: 19 }, "r_a", "x_a", 1, 20, 100)).toBe(1);
    expect(cookRoom({ r_a: 20 }, "r_a", "x_a", 5, 20, 100)).toBe(0);
    expect(COOK_BATCH_MAX).toBe(10);
  });
});

describe("12/3 희귀 사냥 요리 사다리 (같은 종류 다른 단계)", () => {
  it("사냥 공격력 +10%와 +15%는 함께 걸리지 않고 새 것으로 바뀐다 · 값은 그 단계", () => {
    const now = 1_000_000;
    const a = applyEat([], ["fn.huntAtk"], now, 30 * MIN);
    expect(fnOf(a.next, now).huntAtk).toBe(0.1);
    const b = applyEat(a.next, ["fn.huntAtk2"], now + 1, 45 * MIN);
    expect(b.removed).toEqual(["fn.huntAtk"]);
    expect(b.next.map((x) => x.id)).toEqual(["fn.huntAtk2"]);
    expect(fnOf(b.next, now + 1).huntAtk).toBe(0.15);
    // 기능 2개 규칙은 종류로 센다
    const c = applyEat(b.next, ["fn.huntExp2", "fn.crit"], now + 2, 45 * MIN);
    expect(c.next.filter((x) => x.id.startsWith("fn.")).length).toBe(2);
  });
});
