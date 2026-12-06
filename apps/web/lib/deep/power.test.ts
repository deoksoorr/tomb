import { describe, expect, it } from "vitest";
import { normalize } from "../rpg/character";
import { defFactor, MAX_LEVEL } from "../rpg/formulas";
import { towerMonsterStats } from "../rpg/tower";
import { deepKit } from "./devKit";
import { DEEP_MM_MAX, DEEP_MM_MIN, DEEP_POW_BASE_DM, DEEP_POW_BASE_EHP, deepBossHp, deepCheckDm, deepHpK, deepMonMul, deepPower, deepScaleMon, deepTrenchHitK, isDeepMm, mmOf } from "./power";
import { shipFloorMinMs } from "./rules";

const kit = (star: number, over?: { g: 0 | 1 | 2 | 3; e: number }) => deepKit({ ...normalize(null), level: MAX_LEVEL, tLevel: star - 50 }, true, over);
const tough = (st: { maxHp: number; def: number }) => st.maxHp / defFactor(st.def);

describe("12/6 심해 몬스터 세기 — 내 세기에 절반만 맞춤 (lib/deep/power)", () => {
  it("기준 = ★51 현실 캐릭터 (도우미 kit+real: 회의 세트 과장급 +10) → 세기 1 · 배율 1", () => {
    const p = deepPower(kit(51));
    expect(p.dm).toBe(DEEP_POW_BASE_DM);
    expect(Math.round(p.ehp)).toBe(DEEP_POW_BASE_EHP);
    expect(p.p).toBe(1);
    expect(p.mm).toBe(1);
  });

  it("배율 = 1 + (세기 − 1) × 0.5, 0.6~3.0", () => {
    expect(deepMonMul(1)).toBe(1);
    expect(deepMonMul(2)).toBe(1.5);
    expect(deepMonMul(0.6)).toBe(0.8);
    expect(deepMonMul(0.05)).toBe(DEEP_MM_MIN);
    expect(deepMonMul(40)).toBe(DEEP_MM_MAX);
    expect(deepMonMul(Number.NaN)).toBe(DEEP_MM_MIN);
  });

  it("시험 캐릭터 세 단계: 대리급 +10 ≈ 0.6배 · 과장급 +10 = 1배 · 임원급 +14 ≈ 2배", () => {
    const weak = deepPower(kit(51, { g: 1, e: 10 }));
    const strong = deepPower(kit(51, { g: 3, e: 14 }));
    expect(weak.p).toBeGreaterThan(0.5);
    expect(weak.p).toBeLessThan(0.7);
    expect(strong.p).toBeGreaterThan(1.8);
    expect(strong.p).toBeLessThan(2.4);
  });

  it("방어력 × 배율 + 체력 보정 → 맷집(체력 ÷ 방어 피해 배율)이 꼭 배율만큼 (방어가 낮든 높든)", () => {
    for (const st of [towerMonsterStats("ds_paper_ghost" as never, 80), towerMonsterStats("ds_warden" as never, 120), towerMonsterStats("ds_octo_king" as never, 112)])
      for (const mm of [0.6, 0.8, 1.5, 3]) {
        const s2 = deepScaleMon(st, mm);
        expect(s2.atk).toBe(Math.round(st.atk * mm));
        expect(s2.def).toBe(Math.round(st.def * mm));
        expect(tough(s2) / tough(st)).toBeCloseTo(mm, 1);
        const k = deepHpK(st.def, mm);
        expect(k).toBeGreaterThanOrEqual(Math.min(1, mm) - 1e-9);
        expect(k).toBeLessThanOrEqual(Math.max(1, mm) + 1e-9);
      }
    expect(deepScaleMon({ maxHp: 10, atk: 3, def: 4 }, 1)).toEqual({ maxHp: 10, atk: 3, def: 4 });
    expect(deepBossHp(380_000, 18, 1)).toBe(380_000);
  });

  it("판 끝 최소 시간: 배율 < 1이면 보스 체력이 준 만큼 너그럽게, ≥ 1이면 그대로 (검사는 하한)", () => {
    const dm = DEEP_POW_BASE_DM;
    expect(deepCheckDm(dm, 1.5)).toBe(dm);
    expect(deepCheckDm(dm, 0.6)).toBeCloseTo(dm / 0.6);
    expect(deepCheckDm(dm, Number.NaN)).toBe(dm);
    // 검사가 보는 체력(원래 × min(1, mm)) ≤ 게임이 낸 보스 체력 → 정직한 판은 걸리지 않는다 (유람선 3층 회식 부장 방어 63 · 수문장 방어 304)
    for (const def of [0, 63, 304, 1000]) for (const mm of [0.6, 0.75, 0.9]) expect(deepBossHp(800_000, def, mm)).toBeGreaterThanOrEqual(Math.floor(800_000 * Math.min(1, mm)));
    expect(shipFloorMinMs(2, deepCheckDm(dm, 0.6))).toBeLessThanOrEqual(shipFloorMinMs(2, dm));
  });

  it("티켓 mm 형식", () => {
    expect(isDeepMm(1.5)).toBe(true);
    expect(isDeepMm(0.5)).toBe(false);
    expect(isDeepMm(3.01)).toBe(false);
    expect(mmOf(undefined)).toBe(1);
  });

  it("결재권자 맞는 피해: 배율 1은 예전 그대로, 버티기가 기준보다 세면 덜·약하면 더 (0.4~2배)", () => {
    expect(deepTrenchHitK(1, 100, 0)).toBe(1);
    const base = deepPower(kit(51));
    const ps = deepPower(kit(51, { g: 3, e: 14 }));
    expect(ps.mm).toBeGreaterThan(1);
    expect(base.mm).toBe(1);
    // 버티기 비 e일 때 mm / e
    expect(deepTrenchHitK(1.5, DEEP_POW_BASE_EHP * 2, 0)).toBeCloseTo(0.75);
    expect(deepTrenchHitK(0.6, 10, 0)).toBe(2);
    expect(deepTrenchHitK(3, 1e9, 0)).toBe(0.4);
  });

  it("장비를 벗으면 몬스터가 절반만 약해진다 → 늘 손해 (잡는 시간·맞는 피해 모두 기준보다 나빠짐)", () => {
    const on = deepPower(kit(51));
    const c = kit(51);
    const off = deepPower({ ...c, equip: { weapon: null, armor: null, head: null, acc1: null, acc2: null } });
    // 잡는 시간 ∝ 맷집 배율 ÷ 공격 비 · 맞는 피해 ∝ 배율 ÷ 버티기 비
    const kill = (p: typeof on) => p.mm / p.d;
    const hurt = (p: typeof on) => p.mm / p.e;
    expect(kill(off)).toBeGreaterThan(kill(on) * 5);
    expect(hurt(off)).toBeGreaterThan(hurt(on) * 5);
  });
});
