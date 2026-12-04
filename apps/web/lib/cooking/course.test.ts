import { describe, expect, it } from "vitest";
import { COURSE_ROWS, buildCourses } from "./courseData";
import {
  buffById,
  COSMETIC_MAX,
  COURSE_BURNT,
  COURSES,
  courseById,
  FOOD_IDS,
  foodBasePrice,
  foodName,
  FUNCTIONAL_MAX,
  isBurntId,
  isFnBuff,
  isFoodId,
  NO_COOK_PERK,
  RECIPES,
  recipeById,
  SOOT_BUFF,
} from "./catalog";
import { buffDurationMs, buffsOfFood, courseBaseChance, courseBuffs, courseChance, courseMinutes, courseXp, courseOwned, courseRoom, courseTake, foodSellPrice, madeKinds, matchCourse } from "./rules";
import { foodGradeText, foundCount } from "./view";

// 12/3 요리 2차 코스 요리 (기획안 「12/1 운영자 수정」): 만든 요리 2~3개 → 버프 합침·시간 1.5배·70%·탄 코스

const MIN = 60_000;

describe("코스 데이터", () => {
  it("10개, 들어가는 요리 이름이 모두 레시피에 있다 (이름 → 레시피 id)", () => {
    expect(COURSES).toHaveLength(10);
    for (const c of COURSES) {
      expect(c.parts.length).toBeGreaterThanOrEqual(2);
      expect(c.parts.length).toBeLessThanOrEqual(3);
      for (const id of c.parts) expect(recipeById(id), `${c.name} ${id}`).toBeDefined();
    }
    // 이름이 그대로 맞는지 (courseData의 글 그대로)
    for (const row of COURSE_ROWS) expect(courseById(row.id)!.parts.map((id) => recipeById(id)!.name)).toEqual(row.parts);
    expect(courseById("c_country")!.parts).toEqual(["r_ssukcake", "r_naengisoup", "r_mackgrill"]);
    expect(() => buildCourses(RECIPES.filter((r) => r.name !== "쑥떡"))).toThrow(/쑥떡/);
  });

  it("코스·탄 코스는 요리 칸 id (먹기·팔기·선물·가방 차례), 비밀 레시피는 들어가지 않는다", () => {
    for (const c of COURSES) {
      expect(isFoodId(c.id)).toBe(true);
      expect(foodName(c.id)).toBe(c.name);
      for (const id of c.parts) expect(recipeById(id)!.secret).toBeUndefined();
    }
    expect(isFoodId(COURSE_BURNT)).toBe(true);
    expect(isBurntId(COURSE_BURNT)).toBe(true);
    expect(foodName(COURSE_BURNT)).toBe("탄 코스");
    expect(FOOD_IDS.slice(-11)).toEqual([...COURSES.map((c) => c.id), COURSE_BURNT]);
    expect(new Set(FOOD_IDS).size).toBe(FOOD_IDS.length);
    expect(courseById("c_dragon")!.legend).toBe(true);
  });
});

describe("코스 버프", () => {
  it("들어간 요리 버프를 차례대로 합친다: 같은 칸 꾸미기는 먼저 것, 같은 버프는 한 번", () => {
    // 쑥떡(꽃잎) + 냉이 파래국(머무르기) + 고등어(김 모락 — 둘레 칸이 이미 꽃잎)
    expect(buffsOfFood("c_country")).toEqual(["aura.petal", "fn.presence"]);
    // 용궁 잔치: 잔치국수(바다 물빛·거품) + 인어(유령 — 몸 색 칸 이미, 거품 같음) + 해삼(유령)
    expect(buffsOfFood("c_dragon")).toEqual(["color.sea", "aura.foam"]);
  });

  it("꾸미기는 COSMETIC_MAX개, 기능은 서로 다른 종류 FUNCTIONAL_MAX개까지 (먼저 나온 것)", () => {
    // 겨울 별미: 눈송이 + 얼음 이름·눈 발자국·얼음 말풍선 + 추워서 새파래짐(다섯째 — 빠진다)
    expect(buffsOfFood("c_winter")).toEqual(["aura.snow", "name.ice", "foot.snow", "fun.bubbleIce"]);
    // 사냥꾼 도시락: 사냥 HP + 사냥 경험치 + 물약(셋째 종류 — 빠진다)
    expect(buffsOfFood("c_hunter")).toEqual(["fn.huntHp", "fn.huntExp"]);
    for (const c of COURSES) {
      const defs = courseBuffs(c).map((id) => buffById(id)!);
      const fns = defs.filter(isFnBuff);
      const cos = defs.filter((d) => !isFnBuff(d));
      expect(new Set(fns.map((d) => d.fn)).size).toBe(fns.length);
      expect(fns.length).toBeLessThanOrEqual(FUNCTIONAL_MAX);
      expect(cos.length).toBeLessThanOrEqual(COSMETIC_MAX);
      expect(new Set(cos.map((d) => ("slot" in d ? d.slot : ""))).size).toBe(cos.length);
      expect(defs.length).toBeGreaterThan(0);
    }
  });

  it("시간 = 가장 긴 등급 시간 × 1.5 × (1 + 칭호): 용궁 잔치 90분, 기본만이면 45분", () => {
    expect(courseMinutes(courseById("c_dragon")!)).toBe(90);
    expect(buffDurationMs("c_dragon", NO_COOK_PERK)).toBe(90 * MIN);
    expect(buffDurationMs("c_dragon", { buffTime: 0.15 })).toBe(Math.round(90 * 1.15 * MIN));
    expect(buffDurationMs("c_country", NO_COOK_PERK)).toBe(45 * MIN);
    // 반짝이 디저트: 자수정 젤리(희귀 45분) → 67.5분
    expect(buffDurationMs("c_sparkle", NO_COOK_PERK)).toBe(67.5 * MIN);
  });

  it("탄 코스: 얼굴 그을음 10분, 12/4 40P 고정", () => {
    expect(buffsOfFood(COURSE_BURNT)).toEqual([SOOT_BUFF]);
    expect(buffDurationMs(COURSE_BURNT, NO_COOK_PERK)).toBe(10 * MIN);
    expect(foodBasePrice(COURSE_BURNT)).toBe(40);
    expect(foodSellPrice(COURSE_BURNT, 0.1, 0.1)).toBe(40);
  });
});

describe("코스 규칙", () => {
  it("판매가 = 들어간 요리 판매가 합 × 1.1 (칭호·버프는 요리처럼 곱한다)", () => {
    for (const c of COURSES) expect(foodBasePrice(c.id)).toBe(Math.round(c.parts.reduce((n, id) => n + foodBasePrice(id), 0) * 1.1));
    const base = foodBasePrice("c_office");
    expect(base).toBeGreaterThan(0);
    expect(foodSellPrice("c_office", 0.1, 0.1)).toBe(Math.round(base * 1.1 * 1.1));
  });

  it("성공 70% + 칭호 성공 확률 (용궁 잔치만 50%), 경험치 3 (용궁 잔치만 8)", () => {
    expect(courseChance(NO_COOK_PERK)).toBe(0.7);
    expect(courseChance({ success: 0.03 })).toBe(0.73);
    const dragon = courseById("c_dragon")!;
    expect(courseBaseChance(dragon)).toBe(0.5);
    expect(courseChance(NO_COOK_PERK, dragon)).toBe(0.5);
    expect(courseChance({ success: 0.03 }, dragon)).toBe(0.53);
    expect(courseXp(dragon)).toBe(8);
    for (const c of COURSES.filter((x) => x.id !== "c_dragon")) {
      expect(courseChance(NO_COOK_PERK, c)).toBe(0.7);
      expect(courseXp(c)).toBe(3);
    }
  });

  it("맞추기: 차례 상관없이 똑같은 요리 묶음만", () => {
    expect(matchCourse(["r_mackgrill", "r_ssukcake", "r_naengisoup"])?.id).toBe("c_country");
    expect(matchCourse(["r_mackgrill", "r_ssukcake"])).toBeNull();
    expect(matchCourse(["r_mackgrill", "r_ssukcake", "r_naengisoup", "r_chubfry"])).toBeNull();
    expect(matchCourse(["r_mackgrill", "r_ssukcake", "x_naengisoup"])).toBeNull();
    expect(matchCourse(["r_ssukcake"])).toBeNull();
    expect(courseTake(courseById("c_country")!)).toEqual({ r_ssukcake: 1, r_naengisoup: 1, r_mackgrill: 1 });
  });

  it("가진 요리·자리: 들어간 요리를 빼고 하나 넣을 자리, 코스·탄 코스 칸이 차면 안 된다", () => {
    const c = courseById("c_country")!;
    const have = { r_ssukcake: 1, r_naengisoup: 2, r_mackgrill: 1 };
    expect(courseOwned(have, c)).toBe(true);
    expect(courseOwned({ ...have, r_mackgrill: 0 }, c)).toBe(false);
    // 요리 칸 100개가 꽉 찼어도 셋을 빼고 하나 넣으니 된다
    expect(courseRoom({ ...have, r_chubfry: 96 }, c, COURSE_BURNT, 20, 100)).toBe(true);
    expect(courseRoom({ ...have, c_country: 20 }, c, COURSE_BURNT, 20, 100)).toBe(false);
    expect(courseRoom({ ...have, [COURSE_BURNT]: 20 }, c, COURSE_BURNT, 20, 100)).toBe(false);
  });

  it("코스는 레시피 도감 수·희귀/전설 종류에 들어가지 않는다", () => {
    const first = { c_country: "20261203", c_dragon: "20261203", r_chubfry: "20261203" };
    expect(foundCount(first)).toBe(1);
    expect(madeKinds(first, "legend")).toBe(0);
    expect(foodGradeText("c_country")).toBe("코스 요리");
    expect(foodGradeText("c_dragon")).toBe("전설 코스 요리");
    expect(foodGradeText(COURSE_BURNT)).toBe("탄 요리");
  });
});
