import { describe, expect, it } from "vitest";
import { COOK_TITLES, RECIPES } from "./catalog";
import { bookEntries, buffIconFood, buffLine, buffShort, clock, eatNotice, foodBuffsText, hintLines, hintOf, ingLineText, ingredientMaps, josa, knownIngLines, speciesMaps, titleProgress } from "./view";
import { speciesById } from "../forage/catalog";

describe("요리 화면 글 (12/1)", () => {
  it("버프 글: 꾸미기는 칸 이름 + 「이름」, 기능은 표준 게임 용어", () => {
    expect(buffLine("aura.firefly")).toBe("둘레 효과 「반딧불」");
    expect(buffLine("head.full")).toBe("머리 위 「배불러」");
    expect(buffShort("head.full")).toBe("배불러");
    expect(buffLine("fn.auto")).toBe("자동 낚시·채집 획득 확률 +10%p");
    expect(buffLine("fn.rareSpawn")).toBe("희귀 획득 확률 +10%");
    expect(buffLine("color.soot")).toBe("얼굴 그을음");
    expect(foodBuffsText("x_mackgrill")).toBe("얼굴 그을음");
  });

  it("남은 시간: 분:초, 1시간 넘으면 시:분:초", () => {
    expect(clock(12 * 60_000 + 40_000)).toBe("12:40");
    expect(clock(62 * 60_000 + 5_000)).toBe("1:02:05");
    expect(clock(-5)).toBe("0:00");
  });

  it("먹기 앞 안내 (PC·폰 같은 글): 같은 버프 · 같은 칸 · 꾸미기 4개 · 기능 버프 셋째 종류", () => {
    const now = 1_000_000;
    const b = (id: string, ago: number, leftMs: number) => ({ id, at: now - ago, until: now + leftMs });
    // 같은 버프가 이미 걸려 있으면 시간만 처음부터
    expect(eatNotice([b("aura.steam", 1000, 5 * 60_000)], "r_mackgrill", now)).toBe("이미 걸린 「김 모락」 버프가 30분으로 다시 시작돼요.");
    expect(eatNotice([b("fn.move", 1000, 5 * 60_000)], "r_chubfry", now)).toBe("이미 걸린 「이동 속도 +10%」 버프가 30분으로 다시 시작돼요.");
    // 같은 칸 다른 꾸미기
    expect(eatNotice([b("aura.steam", 1000, 12 * 60_000 + 40_000)], "r_fireflyball", now)).toBe("같은 칸의 「김 모락」(12:40 남음) 대신 「반딧불」이 걸려요.");
    expect(eatNotice([b("head.zzz", 1000, 60_000)], "r_mugramen", now)).toBe("같은 칸의 「Zzz」(1:00 남음) 대신 「배불러」가 걸려요.");
    // 꾸미기 4개 → 가장 오래된 것
    const four = [b("color.silver", 9000, 60_000), b("size.chubby", 8000, 60_000), b("foot.fire", 7000, 60_000), b("head.zzz", 6000, 60_000)];
    expect(eatNotice(four, "r_fireflyball", now)).toBe("꾸미기 버프는 4개까지라 가장 오래된 「은빛」(1:00 남음)이 빠져요.");
    // 기능 버프 셋째 종류 → 가장 오래된 것
    const two = [b("fn.move", 9000, 60_000), b("fn.huntAtk", 5000, 60_000)];
    expect(eatNotice(two, "r_hamchoball", now)).toBe("기능 버프는 서로 다른 것 2개까지라 가장 오래된 「이동 속도 +10%」(1:00 남음)가 빠져요.");
    expect(eatNotice([], "r_fireflyball", now)).toBeNull();
  });

  it("받침에 맞는 조사", () => {
    expect(josa("「반딧불」", "이", "가")).toBe("이");
    expect(josa("「배불러」", "이", "가")).toBe("가");
    expect(josa("「이동 속도 +10%」", "이", "가")).toBe("가");
  });

  it("버프 그림: 그 버프를 주는 요리 (그을음은 탄 요리)", () => {
    expect(buffIconFood("aura.firefly")).toBe("r_fireflyball");
    expect(buffIconFood("color.soot")).toMatch(/^x_/);
  });

  it("첫 재료 묶음 이름 (hintOf)", () => {
    for (const r of RECIPES) expect(hintOf(r).length).toBeGreaterThan(0);
    expect(hintOf(RECIPES.find((r) => r.id === "r_shiitakegrill")!)).toBe("버섯");
  });

  it("요리 칭호 진행: 경험치 기준 다음 칭호와 비율", () => {
    const p0 = titleProgress(0, {});
    expect(p0.reached).toBeNull();
    expect(p0.next?.id).toBe(COOK_TITLES[0].id);
    const p = titleProgress(848, {});
    expect(p.reached?.id).toBe("t_cook150");
    expect(p.next?.id).toBe("t_cook500");
    expect(p.ratio).toBeCloseTo((848 - 600) / 1400, 5);
    // 4,800 경험치여도 희귀 10종이 없으면 「야근 식당 주방장」은 아직
    const q = titleProgress(5200, {});
    expect(q.next?.id).toBe("t_cook1200");
    expect(q.need).toContain("희귀 요리 0/10종");
  });
});

describe("12/3 비밀 레시피는 찾기 전엔 레시피 북에 없다", () => {
  it("칸·힌트 모두 없고, 처음 성공하면 보인다", () => {
    const none = bookEntries({ crafts: {}, made: {}, first: {} }, { success: 0 });
    expect(none.some((e) => e.recipe.secret)).toBe(false);
    // 12/10 먼바다 20개 더 (비밀 4개 빼고 124)
    expect(none).toHaveLength(124);
    const one = bookEntries({ crafts: {}, made: {}, first: { r_overtime: "20261203" } }, { success: 0 });
    expect(one.find((e) => e.recipe.id === "r_overtime")).toMatchObject({ known: true, hint: null });
    expect(one).toHaveLength(125);
  });
});

describe("12/4 레시피 북 힌트 (중간안 v2): 등급마다 보이는 재료 칸 + 칸마다 얻는 곳", () => {
  const r = (id: string) => RECIPES.find((x) => x.id === id)!;
  const texts = (id: string) => hintLines(r(id)).map(ingLineText);

  it("고급: 앞의 두 칸은 재료 이름, 셋째 칸은 묶음 이름", () => {
    expect(texts("r_bollakgrill")).toEqual(["볼락 · 바다 낚시", "도라지 · 숲·언덕 채집", "어떤 양념 · 언덕·사냥터 입구·바위 웅덩이 광석 캐기"]);
    for (const x of RECIPES.filter((x) => x.grade === "adv" && !x.secret)) expect(hintLines(x).map((l) => l.exact)).toEqual([true, true, false]);
  });

  it("희귀: 가장 드문 재료 하나만 이름, 나머지 둘은 묶음", () => {
    expect(texts("r_redbreamsashimi")[0]).toBe("참돔 · 바다 낚시");
    expect(hintLines(r("r_redbreamsashimi")).map((l) => l.exact)).toEqual([true, false, false]);
    // 수정 얼음과자: 눈꽃 나비(★3)가 수정보다 드물어 그 칸이 열쇠
    expect(hintLines(r("r_crystalice")).map((l) => l.exact)).toEqual([false, true, false]);
    for (const x of RECIPES.filter((x) => x.grade === "rare" && !x.secret)) expect(hintLines(x).filter((l) => l.exact)).toHaveLength(1);
  });

  it("전설: 세 칸 모두 묶음 이름 + 그 재료의 희귀도, 얻는 곳은 같은 희귀도 종들 것", () => {
    expect(texts("r_moonhairset")).toEqual([
      "어떤 전설 장어 · 바다 낚시",
      "어떤 아주 희귀 광석 · 사냥터 입구·언덕·캠핑장 바위 광석 캐기 등",
      "어떤 희귀 버섯 · 숲·캠핑장 숲·언덕 채집",
    ]);
    for (const x of RECIPES.filter((x) => x.grade === "legend")) {
      const ls = hintLines(x);
      expect(ls.every((l) => !l.exact && l.label.startsWith("어떤 ") && !/흔한|보통/.test(l.label))).toBe(true);
      for (const [k, l] of ls.entries()) {
        const ing = x.ing[k];
        if (typeof ing === "string") expect(l.label).not.toContain(speciesById(ing)!.name);
      }
    }
  });

  it("얻는 곳: 물·채집 지점 이름 그대로, 한 맵에만 있으면 맵 이름 (바다 낚시·캠핑장 곳은 빼고)", () => {
    const one = (id: string) => knownIngLines({ ing: [id], qty: [1] })[0].src;
    expect(one("f_mackerel")).toBe("바다 낚시");
    expect(one("d_clam")).toBe("갯벌 캐기(바닷가)");
    expect(one("f_chub")).toBe("강·옛길 계곡 낚시");
    expect(one("f_chambung")).toBe("윤슬 낚시(캠핑장)");
    expect(one("h_darae")).toBe("캠핑장 숲 채집");
    expect(one("o_opal")).toBe("사냥터 입구 광석 캐기(마을)");
    expect(one("d_fossil")).toBe("풀밭·언덕 땅 파기(마을)");
    expect(speciesMaps(speciesById("f_catfish")!)).toEqual(["village", "camp"]);
    expect(ingredientMaps({ tag: "seaweed" })).toEqual(["sea"]);
    // 모든 레시피 재료가 얻는 곳이 있다
    for (const x of RECIPES) for (const l of knownIngLines(x)) expect(l.src.length).toBeGreaterThan(0);
  });

  it("전설 힌트 꾸밈말은 희귀 이상만 (흔함·보통은 묶음 이름만)", () => {
    expect(hintLines(r("r_mermaidjelly")).map((l) => l.label)).toEqual(["어떤 전설 광석", "어떤 해초", "어떤 아주 희귀 빛나는 곤충"]);
    expect(hintLines(r("r_yeouijutteok"))[2].label).toBe("어떤 곤충");
  });

  it("묶음 재료 칸({tag})은 「아무 …」, 그 묶음 종들을 얻는 곳", () => {
    const fake = { ...r("r_bollakgrill"), ing: [{ tag: "mushroom" as const }, { tag: "seaweed" as const }, "o_seasalt"] };
    expect(hintLines(fake).map(ingLineText)).toEqual([
      "아무 버섯 · 숲·캠핑장 숲·언덕 채집",
      "아무 해초 · 갯바위·바위 웅덩이 채집(바닷가)",
      "어떤 양념 · 언덕·사냥터 입구·바위 웅덩이 광석 캐기",
    ]);
  });

  it("아는 레시피 재료 줄: 이름 ×수 · 얻는 곳", () => {
    expect(knownIngLines(r("r_mackgrill")).map(ingLineText)).toEqual(["고등어 ×3 · 바다 낚시", "석탄 ×1 · 언덕·사냥터 입구 광석 캐기"]);
  });

  it("레시피 북: 모르는 고급·희귀·전설은 힌트 줄, 아는 것은 null", () => {
    const es = bookEntries({ crafts: {}, made: {}, first: { r_bollakgrill: "20261204" } }, { success: 0 });
    expect(es.find((e) => e.recipe.id === "r_bollakgrill")!.hint).toBeNull();
    expect(es.find((e) => e.recipe.id === "r_chubfry")!.hint).toBeNull();
    expect(es.find((e) => e.recipe.id === "r_kingcourse")!.hint).toHaveLength(3);
  });
});
