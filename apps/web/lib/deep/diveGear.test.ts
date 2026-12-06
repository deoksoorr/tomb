import { describe, expect, it } from "vitest";
import { GEAR_SLOTS, gearById, type GearSlot } from "../rpg/catalog";
import { normalize } from "../rpg/character";
import { equipSg, sgSellValue } from "../rpg/enhance";
import { derive, seeded } from "../rpg/formulas";
import { GearActionSchema } from "../rpg/schemas";
import {
  activeSets,
  decodeSg,
  encodeSg,
  itemOfSpec,
  optRange,
  optsFor,
  SG_GRADE_MULT,
  SG_INV_MAX,
  SG_PIECES,
  SG_SET_INFO,
  sgArtOf,
  sgCombat,
  sgCombatPower,
  sgDef,
  sgStatic,
  type SgItem,
} from "../rpg/setGear";
import { chestSetGear, rollSgItem } from "../rpg/setGearRoll";
import { huntGearIds } from "../rpg/huntGear";
import { DEEP_GEAR_DYES, deepDyeOf } from "./gearDye";
import { normDeep } from "./state";
import { addDeepGear, DEEP_GEAR_ODDS, DEEP_GEAR_ZONE_ODDS, DEEP_SET_INDEX, deepSetCount, deepSetFx, devDeepGearSpecs, rollDeepGear, rollDeepGearSpec } from "./diveGear";

// 12/5 달물결 심해 2단계 「심해 출장 패키지」 (lib/deep/diveGear · lib/rpg/setGear 세트 순번 4)

const EMPTY: Record<GearSlot, string | null> = {
  weapon: null,
  armor: null,
  head: null,
  acc1: null,
  acc2: null,
};
const item = (p: number, u: number, o: SgItem["o"] = [], e = 0): SgItem => ({
  s: DEEP_SET_INDEX,
  p,
  g: 1,
  u,
  e,
  o,
  L: 0,
  rr: 0,
  f: 0,
});
/** 다섯 부위를 다 낀 장착 칸 (옵션 없음) */
function fullEquip(n = 5): Record<GearSlot, string | null> {
  const eq = { ...EMPTY };
  GEAR_SLOTS.slice(0, n).forEach((slot, i) => (eq[slot] = encodeSg(item(i, i + 1))));
  return eq;
}

describe("심해 출장 패키지 — 장비", () => {
  it("코드 왕복: 세트 순번 4 · 대리급 · 다섯 부위 이름과 기본 능력치(대리급 ×1.5)", () => {
    expect(DEEP_SET_INDEX).toBe(4);
    SG_PIECES.forEach((piece, p) => {
      const o = optsFor(piece)[0];
      const it = item(p, 10 + p, [[o, optRange(o, 1)[0]]], 3);
      const code = encodeSg(it);
      expect(decodeSg(code)).toEqual(it);
      const def = sgDef(it);
      expect(def.name).toBe(SG_SET_INFO.deep.pieces[piece]);
      expect(gearById(code)?.name).toBe(def.name);
      expect(sgArtOf(def.art.shape)).toEqual(["deep", piece, 1]);
      expect(SG_GRADE_MULT[it.g]).toBe(1.5);
    });
    expect(SG_SET_INFO.deep.pieces).toEqual({
      weapon: "결재용 작살",
      armor: "달물결 상사 잠수복",
      head: "놋쇠 잠수모",
      acc1: "출장용 산소통",
      acc2: "야근 수심계",
    });
    // 사냥 장비 표시 (사냥터 방 착용 목록)
    expect(huntGearIds(fullEquip())).toEqual(["sgw.a.40", "sgw.c.40", "sgw.h.40"]);
  });

  it("심해 안 효과는 심해 안에서만 (12/6 연계 효과 — 우두머리 피해 +5% — 만 밖에서 켜진다)", () => {
    const eq = fullEquip();
    expect(activeSets(eq).counts.deep).toBe(5);
    expect(activeSets(eq).two).toEqual([]);
    expect(activeSets(eq).four).toEqual([]);
    expect(activeSets(eq).five).toEqual([]);
    expect(sgStatic(eq)).toEqual({
      atkPct: 0,
      aspdPct: 0,
      crit: 0,
      hpPct: 0,
      spPct: 0,
      movePct: 0,
      skillPct: 0,
      hit: 0,
    });
    const c = sgCombat(eq);
    expect([c.critDmg, c.bossDmg, c.guard, c.cdCut, c.physDmg, c.magicDmg, c.four.length, c.five.length]).toEqual([0, 0.05, 0, 0, 0, 0, 0, 0]);
    expect(sgCombatPower(eq)).toBeCloseTo(1.05);
    // 능력치는 낀 장비의 기본 능력치만큼 (같은 부위 같은 대리급 다른 세트와 같다 — 세트 효과 몫이 없다)
    const tower = { ...EMPTY };
    GEAR_SLOTS.forEach((slot, i) => (tower[slot] = encodeSg({ ...item(i, i + 1), s: 1 })));
    const st = normalize(null).stats;
    const a = derive(50, st, eq);
    const b = derive(50, st, tower);
    expect([a.maxHp, a.atk, a.def, a.maxSp, a.aspd, a.move]).toEqual([b.maxHp, b.atk, b.def, b.maxSp, b.aspd, b.move]);
  });

  it("심해 구역 효과 (기획서 표): 2부위 산소 +15 · 3부위 물살 −50% · 4부위 수압 −20% · 5부위 올라가기 6초·가방 70%", () => {
    expect(deepSetFx(EMPTY)).toEqual({
      o2Start: 0,
      currentPush: 1,
      pressureMul: 1,
      ascendSec: 10,
      keepBag: 0.5,
    });
    expect(deepSetFx(fullEquip(1))).toEqual({
      o2Start: 0,
      currentPush: 1,
      pressureMul: 1,
      ascendSec: 10,
      keepBag: 0.5,
    });
    expect(deepSetFx(fullEquip(2))).toEqual({
      o2Start: 15,
      currentPush: 1,
      pressureMul: 1,
      ascendSec: 10,
      keepBag: 0.5,
    });
    expect(deepSetFx(fullEquip(3))).toEqual({
      o2Start: 15,
      currentPush: 0.5,
      pressureMul: 1,
      ascendSec: 10,
      keepBag: 0.5,
    });
    expect(deepSetFx(fullEquip(4))).toEqual({
      o2Start: 15,
      currentPush: 0.5,
      pressureMul: 0.8,
      ascendSec: 10,
      keepBag: 0.5,
    });
    expect(deepSetFx(fullEquip(5))).toEqual({
      o2Start: 15,
      currentPush: 0.5,
      pressureMul: 0.8,
      ascendSec: 6,
      keepBag: 0.7,
    });
    // 같은 장신구 두 개는 한 부위
    const twin = { ...fullEquip(4), acc2: encodeSg(item(3, 9)) };
    expect(deepSetCount(twin)).toBe(4);
  });

  it("드롭 굴림: 확률대로 · 늘 대리급 · 랜덤 옵션 2줄(대리급 범위) · 다섯 부위 고르게 · 같은 시드면 같은 결과", () => {
    const r = seeded(12345);
    const N = 40_000;
    let hit = 0;
    const pieces = [0, 0, 0, 0, 0];
    for (let i = 0; i < N; i++) {
      const spec = rollDeepGear(r, DEEP_GEAR_ZONE_ODDS.trenchRun);
      if (!spec) continue;
      hit++;
      const it = itemOfSpec(spec, 1)!;
      expect(it.s).toBe(4);
      expect(it.g).toBe(1);
      expect(it.o.length).toBe(2);
      for (const [k, v] of it.o) {
        const [lo, hi] = optRange(k, 1);
        expect(v).toBeGreaterThanOrEqual(lo);
        expect(v).toBeLessThanOrEqual(hi);
      }
      pieces[it.p]++;
    }
    expect(hit / N).toBeGreaterThan(0.143);
    expect(hit / N).toBeLessThan(0.157);
    for (const n of pieces) expect(n / hit).toBeGreaterThan(0.16);
    // 12/6 강점 정리: 심해 잠수 수문장 4% → 3% · 잠긴 상자 6% → 2% (결재권자가 가장 높게)
    expect(DEEP_GEAR_ODDS).toEqual({
      warden: 0.03,
      wardenMaxPerRun: 2,
      lockedChest: 0.02,
      bossTop: 0.1,
    });
    expect(rollDeepGearSpec(seeded(7))).toBe(rollDeepGearSpec(seeded(7)));
    expect(rollDeepGear(() => 0.99, 1)).toBe(rollDeepGear(() => 0.99, 1));
    expect(rollDeepGear(() => 0.5, 0.1)).toBeNull();
  });

  it("야근 빌딩 상자·바꾸기로는 나오지 않는다 (세트 굴림은 예전 네 세트 그대로)", () => {
    const r = seeded(99);
    const sets = [0, 0, 0, 0, 0];
    for (let i = 0; i < 20_000; i++) sets[rollSgItem(r, 2).s]++;
    expect(sets[4]).toBe(0);
    for (const n of sets.slice(0, 4)) expect(n / 20_000).toBeGreaterThan(0.23);
    for (let i = 0; i < 2_000; i++) {
      const d = chestSetGear(r, 160, true);
      expect(itemOfSpec(d!.id, 1)!.s).toBeLessThan(4);
    }
    expect(
      GearActionSchema.safeParse({
        type: "exchange",
        uids: [1, 2, 3],
        set: 4,
        piece: 0,
      }).success,
    ).toBe(false);
  });

  it("가방에 넣기: 다섯 부위가 들어가 장착·판매 값까지 다른 세트와 같고, 가방이 차면 분해 재료로", () => {
    const s0 = normalize(null);
    const { state, drops } = addDeepGear(s0, devDeepGearSpecs(1));
    expect(state.sg?.length).toBe(5);
    expect(drops.map((d) => d.kind)).toEqual(["set", "set", "set", "set", "set"]);
    const lv = { ...state, level: 50 };
    let eq = lv;
    for (const code of state.sg ?? []) {
      const it = decodeSg(code)!;
      const slot: GearSlot = it.p === 4 ? "acc2" : (["weapon", "armor", "head", "acc1"] as const)[it.p];
      eq = equipSg(eq, slot, it.u, 50);
    }
    expect(deepSetCount(eq.equip)).toBe(5);
    expect(deepSetFx(eq.equip).ascendSec).toBe(6);
    expect(sgSellValue(decodeSg(state.sg![0])!)).toBeGreaterThan(0);
    // 가방이 가득이면 재료로
    const full = {
      ...s0,
      sg: Array.from({ length: SG_INV_MAX }, (_, i) => encodeSg({ ...item(0, i + 1), s: 0, g: 0 })),
      sgN: SG_INV_MAX + 1,
    };
    const over = addDeepGear(full, devDeepGearSpecs(2).slice(0, 1));
    expect(over.state.sg?.length).toBe(SG_INV_MAX);
    expect(over.drops[0].kind).toBe("mat");
    expect(addDeepGear(s0, []).state).toBe(s0);
  });
});

describe("심해 출장 패키지 — 염색 (dp.gd · 사냥 장비 표시 sgw.?.4{번호})", () => {
  it("염색 번호 0..3 왕복: 사냥 장비 표시에 그대로 실리고, 범위 밖은 기본(0)", () => {
    const eq = fullEquip();
    for (const n of [0, 1, 2, 3]) expect(huntGearIds(eq, n)).toEqual([`sgw.a.4${n}`, `sgw.c.4${n}`, `sgw.h.4${n}`]);
    expect(huntGearIds(eq)).toEqual(["sgw.a.40", "sgw.c.40", "sgw.h.40"]);
    for (const bad of [4, -1, 1.5, NaN]) expect(huntGearIds(eq, bad)).toEqual(["sgw.a.40", "sgw.c.40", "sgw.h.40"]);
    for (const n of [0, 1, 2, 3]) expect(deepDyeOf(n)).toBe(n);
    for (const bad of [4, -1, 2.5, "1", null]) expect(deepDyeOf(bad)).toBe(0);
    // 다른 세트는 그대로 직급 (염색 번호와 상관없다)
    const tower = { ...EMPTY, armor: encodeSg({ ...item(1, 1), s: 2, g: 3 }) };
    expect(huntGearIds(tower, 2)).toEqual(["sgw.a.23"]);
    expect(DEEP_GEAR_DYES.map((d) => d.name)).toEqual(["심해 청록 · 놋쇠", "산호 주홍 · 구리", "야근 남보라 · 은", "해초 올리브 · 흑철"]);
  });

  it("저장: dp.gd는 1..3만 남고(0은 지움), 서버 요청은 0..3만 받는다", () => {
    expect(normDeep({ pr: 1, sl: 0, gd: 2 })?.gd).toBe(2);
    for (const bad of [0, 4, -1, 1.5, "2"]) expect(normDeep({ pr: 1, sl: 0, gd: bad })?.gd).toBeUndefined();
    for (const n of [0, 1, 2, 3]) expect(GearActionSchema.safeParse({ type: "deepDye", dye: n }).success).toBe(true);
    for (const bad of [4, -1, 1.5, "1"]) expect(GearActionSchema.safeParse({ type: "deepDye", dye: bad }).success).toBe(false);
  });
});
