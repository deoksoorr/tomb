import { describe, expect, it } from "vitest";
import { COOK_TITLES, RECIPES } from "./catalog";
import { bookEntries, buffIconFood, buffLine, buffShort, clock, eatNotice, foodBuffsText, hintOf, josa, titleProgress } from "./view";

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

  it("모르는 레시피 힌트는 재료 이름이 아니라 묶음 이름", () => {
    for (const r of RECIPES) {
      const h = hintOf(r);
      expect(h.length).toBeGreaterThan(0);
    }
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
    expect(none).toHaveLength(96);
    const one = bookEntries({ crafts: {}, made: {}, first: { r_overtime: "20261203" } }, { success: 0 });
    expect(one.find((e) => e.recipe.id === "r_overtime")).toMatchObject({ known: true, hint: null });
    expect(one).toHaveLength(97);
  });
});
