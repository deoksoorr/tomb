import { describe, expect, it } from "vitest";
import { fnName, foodRows, foodTotal, huntBuffNote, huntBuffRows, runFnKinds } from "./hudView";

describe("요리 칸 줄", () => {
  it("요리는 카탈로그 차례, 탄 요리, 정체불명 죽 순서이고 0개·모르는 id는 뺀다", () => {
    const rows = foodRows({ x_mystery: 1, x_mackgrill: 2, r_mackgrill: 6, r_chubfry: 4, r_ssukcake: 0, bogus: 3 });
    expect(rows.map((r) => r.id)).toEqual(["r_chubfry", "r_mackgrill", "x_mackgrill", "x_mystery"]);
    expect(foodTotal({ r_chubfry: 4, x_mystery: 1 })).toBe(5);
    expect(foodRows(null)).toEqual([]);
  });
});

describe("사냥 HUD 요리 버프", () => {
  const now = 1_000_000;
  const live = [
    { id: "aura.firefly", at: now - 5_000, until: now + 60_000 },
    { id: "fn.huntAtk", at: now - 1_000, until: now + 120_000 },
    { id: "fn.auto", at: now - 9_000, until: now + 30_000 },
    { id: "color.rainbow", at: now - 9_000, until: now - 1 },
  ];

  it("이 판에 효과가 있는 버프를 먼저, 끝난 버프는 빼고 남은 시간을 붙인다", () => {
    const rows = huntBuffRows(live, { atk: 0.1 }, now);
    expect(rows.map((r) => [r.id, r.on])).toEqual([
      ["fn.huntAtk", true],
      ["fn.auto", false],
      ["aura.firefly", false],
    ]);
    expect(rows[0].leftMs).toBe(120_000);
    expect(rows[0].name).toBe("사냥 공격력 +10%");
    expect(rows[2].line).toBe("둘레 효과 「반딧불」");
  });

  it("판 도중 시간이 끝난 사냥 버프도 판이 끝날 때까지 남는다 (남은 시간 없음)", () => {
    const rows = huntBuffRows([], { hp: 0.1, tower: 10 }, now);
    expect(rows.map((r) => [r.id, r.leftMs, r.on])).toEqual([
      ["fn.huntHp", null, true],
      ["fn.towerSec", null, true],
    ]);
  });

  it("안내 한 줄: 효과가 있는 버프 이름만", () => {
    expect(runFnKinds({ atk: 0.1, crit: 5 })).toEqual(["huntAtk", "crit"]);
    expect(fnName("towerSec")).toBe("야근 빌딩 층 제한 시간");
    expect(huntBuffNote({ atk: 0.1 })).toBe("이 판에는 사냥 공격력만 효과가 있어요. 판을 시작할 때 걸린 버프는 판이 끝날 때까지 유지돼요.");
    expect(huntBuffNote(null)).toContain("효과가 있는 요리 버프가 없어요");
  });
});

describe("조사", () => {
  it("받침으로 을·를", async () => {
    const { objJosa } = await import("./hudView");
    expect(objJosa("반딧불 주먹밥")).toBe("을");
    expect(objJosa("탄 쑥떡")).toBe("을");
    expect(objJosa("머그컵 라면")).toBe("을");
    expect(objJosa("피라미 튀김")).toBe("을");
    expect(objJosa("칡즙")).toBe("을");
    expect(objJosa("정체불명 죽")).toBe("을");
    expect(objJosa("양말 수프")).toBe("를");
  });
});

describe("먹기 앞 안내", () => {
  it("PC·폰 같은 함수(view eatNotice): 같은 버프는 시간이 다시 시작, 같은 칸 다른 버프는 그 대신, 없으면 null", async () => {
    const { eatWarn } = await import("./hudView");
    const now = 5_000_000;
    const act = [{ id: "aura.steam", at: now - 1000, until: now + 600_000 }];
    expect(eatWarn(act, "r_mackgrill", now)).toBe("이미 걸린 「김 모락」 버프가 30분으로 다시 시작돼요.");
    expect(eatWarn(act, "r_fireflyball", now)).toContain("「김 모락」");
    expect(eatWarn(act, "r_fireflyball", now)).toBe("같은 칸의 「김 모락」(10:00 남음) 대신 「반딧불」이 걸려요.");
    expect(eatWarn(act, "r_chubfry", now)).toBeNull();
  });
});

describe("12/3 높은 단계 사냥 버프 (사냥 공격력 +15%)", () => {
  it("걸린 +15%는 효과 있음으로, 끝났지만 판에 남은 +15%는 그 id로", () => {
    const now = 1_000;
    const live = huntBuffRows([{ id: "fn.huntAtk2", at: 0, until: now + 60_000 }], { atk: 0.15 }, now);
    expect(live).toEqual([expect.objectContaining({ id: "fn.huntAtk2", on: true })]);
    const left = huntBuffRows([], { atk: 0.15 }, now);
    expect(left).toEqual([expect.objectContaining({ id: "fn.huntAtk2", on: true, leftMs: null })]);
  });
});
