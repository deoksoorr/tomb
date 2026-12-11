import { describe, expect, it } from "vitest";
import { SEASONS, type Season, type TimePhase, type Weather } from "../ambience";
import { autoSize10, rollAutoCatch } from "./auto";
import { speciesById, speciesOf } from "./catalog";
import { rollFarmCatch } from "./farmFish";
import { autoFishCapOn, FISH_RANK_OPEN_AT } from "./fishRankRule";
import { openSeaPick, openSeaRoll, rollOpenSeaCatch } from "./openSea";
import { OPEN_SEA_FISH } from "./openSeaData";
import { conditionsAt, gradeMin10, hash01, rollSize10, sizeGrade, type Cond } from "./rules";
import { OPEN_SEA_AUTO_P, OPEN_SEA_DIRECT_MUL, openSeaAutoTable, openSeaDirectTable, openSeaFishById, openSeaSell, openSeaTable } from "../yacht/openSeaFish";

// 12/10 운영자 「A+B로 가자」: 12/14 주(자동 낚시가 최대어 순위에 들어가는 때)부터 걸린 자동 낚시는
//  B 크기가 대물 선 아래에서만 (양식장 빼고) · 먼바다 전설 4종·만타가오리는 조건 밖에서도 아주 드물게 (자동 합 1/5,000, 직접은 자동의 2배 이상). 그 전 시각은 예전 그대로 (결정적 정산)

const BEFORE = FISH_RANK_OPEN_AT - 1;
const AFTER = FISH_RANK_OPEN_AT;
const PHASES: TimePhase[] = ["dawn", "day", "dusk", "night"];
const WEATHERS: Weather[] = ["clear", "cloudy", "fog", "rain", "snow"];
const CONDS: Cond[] = PHASES.flatMap((phase) => WEATHERS.flatMap((weather) => SEASONS.map((season: Season) => ({ phase, weather, season }))));
const sized = speciesOf("fish").filter((s) => s.size && !s.junk);

describe("자동 낚시 크기·먼바다 전설 (12/14 주부터)", () => {
  it("바뀌는 시각은 최대어 순위 스위치와 같다", () => {
    expect(autoFishCapOn(BEFORE)).toBe(false);
    expect(autoFishCapOn(AFTER)).toBe(true);
  });

  it("그 전 시각은 예전 크기 그대로 (같은 난수 → 같은 크기)", () => {
    for (const s of sized) for (let i = 0; i < 50; i++) expect(autoSize10(s, i / 50 + 0.0137, BEFORE)).toBe(rollSize10(s, i / 50 + 0.0137));
    for (let k = 1; k <= 300; k++) {
      const c = rollAutoCatch(31, k, "lake", BEFORE, { phase: "night", weather: "fog", season: "winter" })!;
      expect(c.size).toBe(rollSize10(speciesById(c.id)!, hash01(`auto|31|${k}|sz`)));
    }
  });

  it("그 뒤는 모든 물고기가 대물 선 아래·범위 안, 등급은 늘 보통 (위쪽 끝까지 굴려도)", () => {
    for (const s of sized) {
      const lo = Math.round(s.size![0] * 10);
      for (const r of [0, 0.3, 0.7, 0.9, 0.99, 0.999999]) {
        const v = autoSize10(s, r, AFTER);
        expect(v, s.id).toBeGreaterThanOrEqual(lo);
        expect(v, s.id).toBeLessThan(gradeMin10(s, 1));
        expect(sizeGrade(s, v), s.id).toBe(0);
      }
      // 거의 대물 선까지는 닿는다 (범위 약 67% — 너무 작게 자르지 않았다)
      expect(autoSize10(s, 0.999999, AFTER), s.id).toBeGreaterThanOrEqual(Math.ceil(gradeMin10(s, 1)) - 2);
    }
    // 청새치 200~400cm → 자동은 334cm 아래
    const marlin = speciesById("os_marlin")!;
    expect(autoSize10(marlin, 0.999999, AFTER)).toBeLessThan(3340);
  });

  it("마을·캠핑장·바닷가 자동 낚시도 그 뒤 크기 상한", () => {
    for (const water of ["lake", "river", "sea", "reservoir", "rowboat", "valley", "pool"] as const)
      for (const c of CONDS.filter((_, i) => i % 7 === 0))
        for (let k = 1; k <= 200; k++) {
          const r = rollAutoCatch(77, k, water, AFTER, c);
          if (r && r.size > 0) expect(r.size, `${water} ${r.id}`).toBeLessThan(gradeMin10(speciesById(r.id)!, 1));
        }
  });

  it("양식장은 그대로 (대물 선 위 크기도 나온다)", () => {
    let over = 0;
    for (let k = 1; k <= 3000; k++) {
      const a = rollFarmCatch(5, k, AFTER);
      const b = rollFarmCatch(5, k, BEFORE);
      expect([a.id, a.size]).toEqual([b.id, b.size]);
      if (a.size >= gradeMin10(speciesById(a.id)!, 1)) over++;
    }
    expect(over).toBeGreaterThan(300);
  });

  it("먼바다 자동 전설·만타 확률: 전설 4종 + 만타가오리, 합 1/5,000, 큰 종일수록 드물게", () => {
    const ids = Object.keys(OPEN_SEA_AUTO_P);
    expect([...ids].sort()).toEqual([...OPEN_SEA_FISH.filter((f) => f.group === "legend").map((f) => f.id), "os_manta"].sort());
    expect(Object.values(OPEN_SEA_AUTO_P).reduce((n, x) => n + x, 0)).toBeCloseTo(1 / 5000, 12);
    // 다 자란 최대 크기 순서대로 희박하게 (황금 청새치 5m → 만타가오리 6m → 산갈치 8m → 대왕오징어 10m → 고래상어 12m)
    const bySize = [...ids].sort((a, b) => speciesById(a)!.size![1] - speciesById(b)!.size![1]);
    expect(bySize).toEqual(["os_goldmarlin", "os_manta", "os_oarfish", "os_giantsquid", "os_whaleshark"]);
    for (let i = 1; i < bySize.length; i++) expect(OPEN_SEA_AUTO_P[bySize[i]], bySize[i]).toBeLessThan(OPEN_SEA_AUTO_P[bySize[i - 1]]);
  });

  it("먼바다 자동 표: 합 1, 다섯 종은 조건·어장과 상관없이 정한 확률, 모든 먼바다 종이 자동으로도 나온다", () => {
    const seen = new Set<string>();
    for (const c of CONDS)
      for (const g of ["normal", "big"] as const) {
        const auto = openSeaAutoTable(c, g);
        expect(auto.reduce((n, x) => n + x.p, 0)).toBeCloseTo(1, 12);
        for (const [id, p] of Object.entries(OPEN_SEA_AUTO_P)) expect(auto.find((x) => x.id === id)?.p, `${id} ${JSON.stringify(c)} ${g}`).toBe(p);
        // 나머지 종끼리 비율은 원래 표 그대로
        const base = openSeaTable(c, g).filter((x) => !(x.id in OPEN_SEA_AUTO_P));
        const others = auto.filter((x) => !(x.id in OPEN_SEA_AUTO_P));
        expect(others.map((x) => x.id)).toEqual(base.map((x) => x.id));
        for (let i = 1; i < base.length; i++) expect(others[i].p / others[0].p).toBeCloseTo(base[i].p / base[0].p, 9);
        for (const x of auto) if (x.p > 0) seen.add(x.id);
      }
    expect(OPEN_SEA_FISH.filter((f) => !seen.has(f.id)).map((f) => f.id)).toEqual([]);
  });

  it("먼바다 직접 표: 합 1, 조건이 맞으면 원래 확률(만타만 자동 2배로 올림), 아니어도 자동의 2배 — 어느 때든 직접 ≥ 자동 × 2", () => {
    for (const c of CONDS)
      for (const g of ["normal", "big"] as const) {
        const base = openSeaTable(c, g);
        const direct = openSeaDirectTable(c, g);
        const auto = openSeaAutoTable(c, g);
        expect(direct.reduce((n, x) => n + x.p, 0)).toBeCloseTo(1, 12);
        for (const id of Object.keys(OPEN_SEA_AUTO_P)) {
          const d = direct.find((x) => x.id === id)!.p;
          const a = auto.find((x) => x.id === id)!.p;
          const fit = base.find((x) => x.id === id)?.p;
          expect(d, `${id} ${JSON.stringify(c)} ${g}`).toBeGreaterThanOrEqual(a * OPEN_SEA_DIRECT_MUL);
          if (fit === undefined) expect(d).toBe(OPEN_SEA_AUTO_P[id] * 2);
          else if (id === "os_manta") expect(d).toBe(Math.max(fit, OPEN_SEA_AUTO_P[id] * 2));
          else expect(d, id).toBe(fit);
        }
      }
    // 조건 밖 직접 확률 (운영자 확정 숫자)
    const off = openSeaDirectTable({ phase: "day", weather: "clear", season: "spring" }, "normal");
    expect(Object.fromEntries(Object.keys(OPEN_SEA_AUTO_P).map((id) => [id, off.find((x) => x.id === id)!.p]))).toEqual({
      os_goldmarlin: 0.00016,
      os_manta: 0.00012,
      os_oarfish: 0.00007,
      os_giantsquid: 0.00004,
      os_whaleshark: 0.00001,
    });
  });

  it("먼바다 자동: 그 뒤는 자동 표로 (전설도 나올 수 있고 크기는 대물 선 아래), 그 전은 원래 표 그대로", () => {
    const conds: Cond[] = [
      { phase: "day", weather: "clear", season: "spring" },
      { phase: "dusk", weather: "clear", season: "summer" },
      { phase: "night", weather: "rain", season: "winter" },
    ];
    for (const c of conds)
      for (const big of [false, true]) {
        // u를 표 누적 위치로 겨눠 전설·만타 자리가 자동 표에서도 그 종을 고르는지 (조건 밖이어도)
        let acc = 0;
        for (const x of openSeaAutoTable(c, big ? "big" : "normal")) {
          const mid = acc + x.p / 2;
          acc += x.p;
          if (x.id in OPEN_SEA_AUTO_P) expect(openSeaPick(c, big, mid, 0, "auto").id).toBe(x.id);
        }
        for (let k = 1; k <= 2000; k++) {
          const r = rollOpenSeaCatch(9, k, AFTER, c, big);
          expect(r.id).toBe(openSeaPick(c, big, hash01(`auto|9|${k}|sp`), 0, "auto").id);
          expect(r.size, r.id).toBeLessThan(gradeMin10(speciesById(r.id)!, 1));
          const old = rollOpenSeaCatch(9, k, BEFORE, c, big);
          expect(old.id).toBe(openSeaPick(c, big, hash01(`auto|9|${k}|sp`)).id);
          expect(old.size).toBe(rollSize10(speciesById(old.id)!, hash01(`auto|9|${k}|sz`)));
        }
      }
  });

  it("먼바다 직접 낚시: 12/14 주부터 직접 표 (조건 밖 전설도), 그 전·시각 없으면 원래 표", () => {
    const c = { time: "day", weather: "clear", season: "spring" } as const;
    let acc = 0;
    let u = 0;
    for (const x of openSeaDirectTable({ phase: "day", weather: "clear", season: "spring" }, "normal")) {
      if (x.id === "os_giantsquid") u = acc + x.p / 2;
      acc += x.p;
    }
    const roll = (at?: number) => openSeaRoll({ ...c, bigSchool: false, rng: () => u, ...(at !== undefined ? { at } : {}) }).id;
    expect(roll(AFTER)).toBe("os_giantsquid");
    expect(roll(BEFORE)).not.toBe("os_giantsquid");
    expect(roll()).not.toBe("os_giantsquid");
  });

  it("먼바다: 한 마리 평균 값이 원래 표와 거의 같다 (자동·직접 모두, 조건마다 3% 안 · 1년 평균 1% 안 — 실제 자동 +0.1~0.4%, 직접 +0.4~0.7%)", () => {
    const ev = (t: readonly { id: string; p: number }[]) => t.reduce((n, x) => n + x.p * openSeaSell(openSeaFishById(x.id)!), 0);
    for (const table of [openSeaAutoTable, openSeaDirectTable]) {
      for (const c of CONDS)
        for (const g of ["normal", "big"] as const) {
          const r = ev(table(c, g)) / ev(openSeaTable(c, g));
          expect(r, `${JSON.stringify(c)} ${g}`).toBeGreaterThan(0.97);
          expect(r, `${JSON.stringify(c)} ${g}`).toBeLessThan(1.03);
        }
      for (const g of ["normal", "big"] as const) {
        let a = 0;
        let b = 0;
        for (let t = Date.UTC(2025, 11, 31, 15); t < Date.UTC(2026, 11, 31, 15); t += 3_600_000) {
          const c = conditionsAt(t);
          a += ev(table(c, g));
          b += ev(openSeaTable(c, g));
        }
        expect(Math.abs(a / b - 1), g).toBeLessThan(0.01);
      }
    }
  });

  it("직접 낚시 표는 그대로", () => {
    const c: Cond = { phase: "night", weather: "rain", season: "winter" };
    const t = openSeaTable(c, "normal");
    let acc = 0;
    for (const x of t) {
      if (x.id === "os_giantsquid") expect(openSeaPick(c, false, acc + x.p / 2).id).toBe("os_giantsquid");
      acc += x.p;
    }
  });
});
