import { describe, expect, it } from "vitest";
import { isSpeciesId, SPECIES } from "../forage/catalog";
import { FARM_FISH_EV } from "../forage/farmFish";
import { FIXED_P, LEGEND_P, legendP, OPEN_SEA_BIG_SHARE, OPEN_SEA_FISH, openSeaEv, openSeaEvMixed, openSeaFishById, openSeaTable } from "./openSeaFish";

// 12/9 요트 2차 먼바다 물고기 표 — 묶음 수·확률 합·한 마리 평균 값 (12/10 게임 연결 뒤 — 카탈로그·낚기·레시피는 lib/forage/openSea.test · lib/cooking/openSeaCook.test)

describe("먼바다 물고기 40종 표", () => {
  it("묶음: 일반 16 · 큰 어군 전용 10 · 시간·계절·날씨 10 · 전설 4, id·이름이 겹치지 않고 다른 종과도 안 겹친다", () => {
    const n = (g: string) => OPEN_SEA_FISH.filter((f) => f.group === g).length;
    expect([n("common"), n("big"), n("cond"), n("legend")]).toEqual([16, 10, 10, 4]);
    expect(new Set(OPEN_SEA_FISH.map((f) => f.id)).size).toBe(40);
    expect(new Set(OPEN_SEA_FISH.map((f) => f.name)).size).toBe(40);
    // 12/10 카탈로그에 들어갔다 — 먼바다 종 말고는 이름이 겹치지 않는다
    const others = new Set(SPECIES.filter((s) => !s.where.includes("opensea")).map((s) => s.name));
    for (const f of OPEN_SEA_FISH) {
      expect(others.has(f.name), f.name).toBe(false);
      expect(isSpeciesId(f.id), f.id).toBe(true);
    }
    expect(OPEN_SEA_FISH.filter((f) => f.group === "legend").every((f) => f.rarity === 5)).toBe(true);
    expect(OPEN_SEA_FISH.filter((f) => f.group === "big").every((f) => f.bigOnly)).toBe(true);
    expect(OPEN_SEA_FISH.filter((f) => f.group === "cond").every((f) => !!(f.time || f.weather || f.season))).toBe(true);
  });

  it("한 번 낚을 때 확률 합 1, 큰 어군 전용은 큰 어군에서만", () => {
    for (const c of [
      { phase: "day", weather: "clear", season: "summer" },
      { phase: "night", weather: "rain", season: "winter" },
      { phase: "dawn", weather: "snow", season: "winter" },
    ] as const) {
      for (const g of ["normal", "big"] as const) {
        const t = openSeaTable(c, g);
        expect(t.reduce((n, x) => n + x.p, 0)).toBeCloseTo(1, 9);
        if (g === "normal") expect(t.some((x) => openSeaFishById(x.id)!.bigOnly)).toBe(false);
        // 같은 조건은 같은 표 (한 번만 계산)
        expect(openSeaTable(c, g)).toBe(t);
      }
    }
  });

  it("한 마리 평균 파는 값 ≈ 9.1P (평범한 어장 ≈ 8.5 · 큰 어군 ≈ 12.7 · 큰 어군 몫 15%) — 양식장 ±10%", () => {
    expect(OPEN_SEA_BIG_SHARE).toBe(0.15);
    expect(openSeaEv("normal")).toBeCloseTo(8.5, 0);
    expect(openSeaEv("big")).toBeCloseTo(12.7, 0);
    const mixed = openSeaEvMixed();
    expect(mixed).toBeGreaterThan(9.0);
    expect(mixed).toBeLessThan(9.25);
    expect(mixed).toBeGreaterThan(FARM_FISH_EV * 0.9);
    expect(mixed).toBeLessThan(FARM_FISH_EV * 1.1);
  });
});

describe("12/10 5m 넘는 물고기는 아주 드물게 (운영자 확정 — 「가장 큰 물고기」 5m 전설 · 10m 신화)", () => {
  const p = (c: Parameters<typeof openSeaTable>[0], g: "normal" | "big", id: string) => openSeaTable(c, g).find((x) => x.id === id)?.p ?? 0;
  /** 그 크기(cm) 넘게 나올 몫 (rules rollSize10 — u^1.8) */
  const over = (id: string, cm: number) => {
    const [lo, hi] = openSeaFishById(id)!.size;
    return cm <= lo ? 1 : cm >= hi ? 0 : 1 - ((cm - lo) / (hi - lo)) ** (1 / 1.8);
  };
  const ALL = (["dawn", "day", "dusk", "night"] as const).flatMap((phase) =>
    (["clear", "cloudy", "rain", "snow", "fog"] as const).flatMap((weather) => (["spring", "summer", "autumn", "winter"] as const).map((season) => ({ phase, weather, season }))),
  );

  it("고정 확률: 고래상어 0.002% · 대왕오징어 0.006% · 만타가오리 0.008% · 산갈치 0.01% (어장 상관없이), 다른 전설 둘은 그대로", () => {
    expect(FIXED_P).toEqual({ os_whaleshark: 0.00002, os_giantsquid: 0.00006, os_manta: 0.00008, os_oarfish: 0.0001 });
    expect(p({ phase: "day", weather: "clear", season: "summer" }, "big", "os_whaleshark")).toBeCloseTo(0.00002, 9);
    expect(p({ phase: "day", weather: "clear", season: "summer" }, "normal", "os_whaleshark")).toBe(0);
    expect(p({ phase: "night", weather: "rain", season: "winter" }, "normal", "os_giantsquid")).toBeCloseTo(0.00006, 9);
    expect(p({ phase: "night", weather: "rain", season: "winter" }, "big", "os_giantsquid")).toBeCloseTo(0.00006, 9);
    expect(p({ phase: "dusk", weather: "clear", season: "summer" }, "normal", "os_manta")).toBeCloseTo(0.00008, 9);
    expect(p({ phase: "dusk", weather: "clear", season: "summer" }, "big", "os_manta")).toBeCloseTo(0.00008, 9);
    expect(p({ phase: "dawn", weather: "snow", season: "winter" }, "normal", "os_oarfish")).toBeCloseTo(0.0001, 9);
    expect(LEGEND_P).toEqual({ normal: 0.0006, big: 0.0015 });
    expect(legendP("os_goldmarlin", "big")).toBe(0.0015);
    expect(p({ phase: "dusk", weather: "clear", season: "autumn" }, "big", "os_goldmarlin")).toBeCloseTo(0.0015, 9);
    // 만타가 빠진 아주 희귀 몫은 같은 등급 다른 종이 나눠 가진다 (해 질 녘 여름 평범한 어장: 칼퇴 황새치)
    expect(p({ phase: "dusk", weather: "clear", season: "summer" }, "normal", "os_swordfish")).toBeCloseTo(0.004, 4);
  });

  it("5m 넘게 나올 확률(한 마리)은 어느 때·어장이든 0.006% 이하, 10m는 고래상어만 0.0007% 이하", () => {
    expect(OPEN_SEA_FISH.filter((f) => over(f.id, 500) > 0).map((f) => f.id).sort()).toEqual(["os_giantsquid", "os_manta", "os_oarfish", "os_whaleshark"]);
    expect(OPEN_SEA_FISH.filter((f) => over(f.id, 1000) > 0).map((f) => f.id)).toEqual(["os_whaleshark"]);
    for (const g of ["normal", "big"] as const)
      for (const c of ALL) {
        const t = openSeaTable(c, g);
        expect(t.reduce((n, x) => n + x.p * over(x.id, 500), 0), `${g} ${JSON.stringify(c)}`).toBeLessThanOrEqual(0.0000601);
        expect(t.reduce((n, x) => n + x.p * over(x.id, 1000), 0)).toBeLessThanOrEqual(0.000007);
      }
  });
});
