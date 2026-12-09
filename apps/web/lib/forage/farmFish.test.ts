import { describe, expect, it } from "vitest";
import { autoCandidates, rollAutoCatch } from "./auto";
import { dexMapOf, FARM_FISH_IDS, isSeasideSpecies, speciesById, WATER_WHERES } from "./catalog";
import { FARM_FISH_EV, FARM_FISH_TABLE, FARM_TIER_P, farmFishEv, farmFishPick, rollFarmCatch, seaAutoEv } from "./farmFish";
import type { Cond } from "./rules";

// 12/9 달물결 양식장 자동 낚시 표
describe("양식장 물고기 표", () => {
  const sp = (id: string) => speciesById(id)!;

  it("확률 합은 1, 종은 겹치지 않는다", () => {
    expect(FARM_FISH_TABLE.reduce((n, x) => n + x.p, 0)).toBeCloseTo(1, 12);
    expect(new Set(FARM_FISH_TABLE.map((x) => x.id)).size).toBe(FARM_FISH_TABLE.length);
    for (const x of FARM_FISH_TABLE) expect(x.p, x.id).toBeGreaterThan(0);
  });

  it("등급 몫: 희귀 4% · 아주 희귀 0.6% · 전설 0.05%", () => {
    const tier = (r: number) => FARM_FISH_TABLE.filter((x) => sp(x.id).rarity === r).reduce((n, x) => n + x.p, 0);
    expect(tier(3)).toBeCloseTo(0.04, 12);
    expect(tier(4)).toBeCloseTo(0.006, 12);
    expect(tier(5)).toBeCloseTo(0.0005, 12);
    expect(tier(1)).toBeCloseTo(FARM_TIER_P[1], 12);
    expect(tier(2)).toBeCloseTo(FARM_TIER_P[2], 12);
  });

  it("바다 물고기(직접 낚시 전용·잡동사니·유령 고래 비늘 빼고) + 양식장 3종", () => {
    for (const x of FARM_FISH_TABLE) {
      const s = sp(x.id);
      expect(s.cat, x.id).toBe("fish");
      expect(s.junk, x.id).toBeFalsy();
      expect(s.directOnly, x.id).toBeFalsy();
      expect(s.where.includes("sea") || s.where.includes("farm"), x.id).toBe(true);
    }
    const ids = FARM_FISH_TABLE.map((x) => x.id);
    for (const id of ["f_whalescale", "f_tshirt", "f_blackbream", "f_seabass", "f_knifejaw", "f_moonhair"]) expect(ids, id).not.toContain(id);
    for (const id of FARM_FISH_IDS) expect(ids, id).toContain(id);
    expect(FARM_FISH_IDS).toEqual(["f_abalone", "f_dageumbari", "f_goldflounder"]);
    // 전설은 황금 넙치 하나
    expect(FARM_FISH_TABLE.filter((x) => sp(x.id).rarity === 5).map((x) => x.id)).toEqual(["f_goldflounder"]);
  });

  it("한 마리 평균 파는 값이 바다 자동 낚시보다 5~10% 높다 (약 7.5%)", () => {
    const sea = seaAutoEv();
    const up = FARM_FISH_EV / sea - 1;
    const seaP = seaAutoEv((s) => s.price);
    const farmP = farmFishEv((s) => s.price);
    console.log(
      `양식장 ${FARM_FISH_EV.toFixed(3)}P vs 바다 자동 ${sea.toFixed(3)}P (+${(up * 100).toFixed(2)}%) · 종 값 기준 ${farmP.toFixed(3)} vs ${seaP.toFixed(3)} (+${((farmP / seaP - 1) * 100).toFixed(2)}%)`,
    );
    expect(up).toBeGreaterThan(0.05);
    expect(up).toBeLessThan(0.1);
    expect(farmP / seaP - 1).toBeGreaterThan(0.05);
    expect(farmP / seaP - 1).toBeLessThan(0.1);
  });

  it("rollFarmCatch는 결정적이고 자동 낚시와 같은 열쇠·크기 규칙", () => {
    for (let k = 1; k <= 50; k++) {
      const a = rollFarmCatch(1234, k, 99);
      expect(rollFarmCatch(1234, k, 99)).toEqual(a);
      expect(a.at).toBe(99);
      const s = sp(a.id);
      expect(a.size).toBeGreaterThanOrEqual(s.size![0] * 10);
      expect(a.size).toBeLessThanOrEqual(s.size![1] * 10);
    }
    expect(farmFishPick(0).id).toBe(FARM_FISH_TABLE[0].id);
    expect(farmFishPick(0.9999999999).id).toBe("f_goldflounder");
  });

  it("20만 번 굴리면 표대로 나온다", () => {
    const N = 200_000;
    const got = new Map<string, number>();
    for (let k = 1; k <= N; k++) {
      const id = rollFarmCatch(777, k, 0).id;
      got.set(id, (got.get(id) ?? 0) + 1);
    }
    for (const x of FARM_FISH_TABLE) {
      const n = got.get(x.id) ?? 0;
      // 이항 분포 표준편차의 5배 + 작은 여유
      const sd = Math.sqrt(N * x.p * (1 - x.p));
      expect(Math.abs(n - N * x.p), `${x.id} ${n} vs ${(N * x.p).toFixed(0)}`).toBeLessThan(5 * sd + 3);
    }
  });

  it("양식장 3종은 양식장에서만: 어느 물·어느 조건의 자동 낚시 후보에도 없고, 바닷가 도감에 든다", () => {
    const phases = ["dawn", "day", "dusk", "night"] as const;
    const weathers = ["clear", "cloudy", "fog", "rain", "snow"] as const;
    const seasons = ["spring", "summer", "autumn", "winter"] as const;
    for (const water of Object.keys(WATER_WHERES) as (keyof typeof WATER_WHERES)[])
      for (const phase of phases)
        for (const weather of weathers)
          for (const season of seasons) {
            const c: Cond = { phase, weather, season };
            const ids = autoCandidates(water, c).map((s) => s.id);
            for (const id of FARM_FISH_IDS) expect(ids, `${water} ${phase} ${weather} ${season}`).not.toContain(id);
          }
    for (let k = 1; k <= 2000; k++) expect(FARM_FISH_IDS).not.toContain(rollAutoCatch(5, k, "sea", 1_800_000_000_000 + k * 600_000)?.id);
    for (const id of FARM_FISH_IDS) {
      expect(isSeasideSpecies(sp(id)), id).toBe(true);
      expect(dexMapOf(sp(id)), id).toBe("sea");
      const s = sp(id);
      expect(s.time ?? s.weather ?? s.season, id).toBeUndefined();
    }
  });
});
