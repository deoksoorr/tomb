import { describe, expect, it } from "vitest";
import { withEngrave } from "@/game/rpg/setGearRun";
import { maxDealPerSec } from "../rpg/dealCap";
import { baseStats, derive } from "../rpg/formulas";
import { gearPower } from "../rpg/setGearRoll";
import { sgCombat } from "../rpg/setGear";
import { coralGearChances, DEEP_GEAR_MAX_PER_RUN, DEEP_GEAR_ODDS, rollDeepGearMany, shipGearChances } from "./diveGear";
import { trenchLoot } from "./trenchRules";
import {
  applyEngrave,
  EG_CARVE_PEARLS,
  EG_CUT_CAP,
  EG_KIND_POOL,
  EG_OPT_INFO,
  EG_OPTS,
  EG_TIER_ODDS,
  EG_UP_ODDS,
  EG_UP_SEALS,
  egCombatPower,
  EgError,
  egFits,
  egMainSide,
  egOdds,
  egPearls,
  egSum,
  egText,
  decodeEg,
  rollEngrave,
  rollTier,
  type EgKind,
  type Engrave,
} from "./engrave";
import { normDeep, type DeepState } from "./state";

const dp = (o: Partial<DeepState> = {}): DeepState => ({ pr: 1000, sl: 3, ...o });
const fixed = (e: Engrave) => () => e;
const win = () => 0;
const lose = () => 0.99;
const KINDS: EgKind[] = ["weapon", "armor", "head", "acc"];

describe("슬롯 각인 표", () => {
  it("등급 확률 80 · 15 · 4 · 1, 등급 올리기 60 · 30 · 10, 새기기 진주 150", () => {
    expect(EG_TIER_ODDS).toEqual([0.8, 0.15, 0.04, 0.01]);
    expect(EG_UP_ODDS).toEqual([0.6, 0.3, 0.1]);
    expect(EG_CARVE_PEARLS).toBe(150);
  });
  it("칸마다 옵션 8~12개, 옛 옵션은 칸마다 모두 남아 있다", () => {
    for (const k of KINDS) expect(EG_KIND_POOL[k].length).toBeGreaterThanOrEqual(8);
    for (const k of KINDS) expect(EG_KIND_POOL[k].length).toBeLessThanOrEqual(12);
    const has = (k: EgKind, o: string) => EG_KIND_POOL[k].some(([x]) => x === o);
    for (const o of ["atk", "boss", "cdmg"]) expect(has("weapon", o)).toBe(true);
    for (const o of ["hp", "guard"]) expect(has("armor", o)).toBe(true);
    for (const o of ["cd", "hp"]) expect(has("head", o)).toBe(true);
    for (const o of ["cdmg", "cd", "dmg"]) expect(has("acc", o)).toBe(true);
    // 옛 값(얕은·깊은·심연)은 그대로
    expect(EG_OPT_INFO.atk.vals.slice(0, 3)).toEqual([2, 4, 6]);
    expect(EG_OPT_INFO.boss.vals.slice(0, 3)).toEqual([3, 6, 9]);
    expect(EG_OPT_INFO.cdmg.vals.slice(0, 3)).toEqual([4, 8, 12]);
    expect(EG_OPT_INFO.hp.vals.slice(0, 3)).toEqual([3, 5, 8]);
    expect(EG_OPT_INFO.guard.vals.slice(0, 3)).toEqual([1, 2, 3]);
    expect(EG_OPT_INFO.cd.vals.slice(0, 3)).toEqual([1, 3, 5]);
    expect(EG_OPT_INFO.phys.vals.slice(0, 3)).toEqual([3, 5, 8]);
  });
  it("센 옵션일수록 무게가 작다 (공격력·우두머리·치명타 피해·물공/마공·쿨타임·받는 피해 < 그 칸 가장 흔한 옵션)", () => {
    for (const k of KINDS) {
      const max = Math.max(...EG_KIND_POOL[k].map(([, w]) => w));
      for (const [o, w] of EG_KIND_POOL[k]) if (["atk", "boss", "cdmg", "dmg", "cd", "guard"].includes(o)) expect(w).toBeLessThan(max);
    }
  });
  it("치명타 확률·공격 속도·포인트 직접 증가 옵션은 없다", () => {
    for (const o of EG_OPTS) expect(EG_OPT_INFO[o].name).not.toMatch(/치명타 확률|공격 속도|포인트/);
  });
  it("생활 옵션은 해구 값도 칭호 금 등급 수준 이하 (낚시·채집·사냥 경험치 6%), 여러 칸 합쳐도 cap", () => {
    for (const o of EG_OPTS) {
      const i = EG_OPT_INFO[o];
      if (i.group !== "life") continue;
      expect(i.vals[3]).toBeLessThanOrEqual(6);
      expect(i.cap).toBe(i.vals[3]);
    }
    expect(egSum({ head: "bigfish3", acc1: "bigfish3", acc2: "bigfish3" }).bigfish).toBeCloseTo(0.06);
    expect(egSum({ head: "hexp3", acc1: "hexp3", weapon: "hexp3" }).hexp).toBeCloseTo(0.06);
  });
  it("확률 보기 표 = 무게 비율 × 등급 확률, 칸마다 합 100%", () => {
    for (const k of KINDS) {
      const rows = egOdds(k);
      const sum = rows.reduce((a, r) => a + r.p.reduce((x, y) => x + y, 0), 0);
      expect(sum).toBeCloseTo(1, 9);
      const W = EG_KIND_POOL[k].reduce((a, [, w]) => a + w, 0);
      for (const r of rows) expect(r.p[3]).toBeCloseTo((r.weight / W) * 0.01, 12);
    }
    const atk = egOdds("weapon").find((r) => r.opt === "atk")!;
    // 무기 무게 합 82, 공격력 10 → 12.2% · 얕은 9.76% · 깊은 1.83% · 심연 0.49% · 해구 0.12%
    expect(atk.total).toBe("12.2%");
    expect(atk.pct).toEqual(["9.76%", "1.83%", "0.49%", "0.12%"]);
  });
  it("글", () => {
    expect(egText({ opt: "atk", tier: 3 })).toBe("공격력 +8%");
    expect(egText({ opt: "guard", tier: 1 })).toBe("받는 피해 −2%");
    expect(egText({ opt: "hit", tier: 2 })).toBe("명중 +6");
    expect(egText({ opt: "bite", tier: 0 })).toBe("입질 대기 −1%");
  });
  it("옛 저장값 그대로 읽힌다 (atk2·guard1·mag0 …), 모르는 옵션은 무시", () => {
    expect(decodeEg("atk2")).toEqual({ opt: "atk", tier: 2 });
    expect(decodeEg("mag0")).toEqual({ opt: "mag", tier: 0 });
    expect(decodeEg("zzz1")).toBeNull();
    expect(decodeEg("atk4")).toBeNull();
    const n = normDeep({ pr: 5, sl: 0, eg: { weapon: "atk2", armor: "hp3", head: "x" }, ep: { s: "head", v: "cd1" } });
    expect(n?.eg).toEqual({ weapon: "atk2", armor: "hp3" });
    expect(n?.ep).toEqual({ s: "head", v: "cd1" });
  });
});

describe("굴림 (서버)", () => {
  it("등급 경계 80 · 95 · 99", () => {
    expect(rollTier(0)).toBe(0);
    expect(rollTier(0.7999)).toBe(0);
    expect(rollTier(0.8)).toBe(1);
    expect(rollTier(0.9499)).toBe(1);
    expect(rollTier(0.95)).toBe(2);
    expect(rollTier(0.9899)).toBe(2);
    expect(rollTier(0.99)).toBe(3);
    expect(rollTier(0.99999)).toBe(3);
  });
  it("물공·마공은 주력 쪽으로", () => {
    expect(rollEngrave("acc1", "mag", 0.9999, 0).opt).toBe("mag");
    expect(rollEngrave("acc2", "phys", 0.9999, 0).opt).toBe("phys");
    expect(egMainSide(10, 3, false)).toBe("mag");
    expect(egMainSide(2, 9, true)).toBe("phys");
    expect(egMainSide(0, 0, true)).toBe("mag");
  });
  it("10만 번 굴림 분포가 확률 표와 맞는다 (칸마다 · 등급 · 옵션)", () => {
    let seed = 12345;
    const r = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0), seed / 4294967296);
    const N = 100_000;
    for (const k of KINDS) {
      const slot = k === "acc" ? "acc1" : k;
      const tiers = [0, 0, 0, 0];
      const opts: Record<string, number> = {};
      for (let i = 0; i < N; i++) {
        const e = rollEngrave(slot, "phys", r(), r());
        tiers[e.tier]++;
        const key = e.opt === "phys" || e.opt === "mag" ? "dmg" : e.opt;
        opts[key] = (opts[key] ?? 0) + 1;
      }
      EG_TIER_ODDS.forEach((p, t) => expect(Math.abs(tiers[t] / N - p)).toBeLessThan(0.006));
      for (const row of egOdds(k)) expect(Math.abs((opts[row.opt] ?? 0) / N - row.weight / EG_KIND_POOL[k].reduce((a, [, w]) => a + w, 0))).toBeLessThan(0.006);
    }
  });
});

describe("새기기·고르기·올리기", () => {
  it("빈 칸 새기기: 진주 150, 바로 새긴다", () => {
    const r = applyEngrave(dp(), { type: "carve", slot: "weapon" }, fixed({ opt: "atk", tier: 1 }), win);
    expect(r.dp.pr).toBe(1000 - 150);
    expect(r.dp.eg?.weapon).toBe("atk1");
    expect(r.pending).toBe(false);
  });
  it("다시 새기기: 새 결과는 고르기 전까지 따로 — 이전 것/새 것", () => {
    const a = applyEngrave(dp({ eg: { weapon: "atk1" } }), { type: "carve", slot: "weapon" }, fixed({ opt: "cdmg", tier: 3 }), win);
    expect(a.pending).toBe(true);
    expect(a.dp.eg?.weapon).toBe("atk1");
    expect(a.dp.ep).toEqual({ s: "weapon", v: "cdmg3" });
    expect(applyEngrave(a.dp, { type: "pick", slot: "weapon", keep: "old" }, fixed({ opt: "atk", tier: 0 }), win).dp.eg?.weapon).toBe("atk1");
    expect(applyEngrave(a.dp, { type: "pick", slot: "weapon", keep: "new" }, fixed({ opt: "atk", tier: 0 }), win).dp.eg?.weapon).toBe("cdmg3");
  });
  it("고를 것 없이 고르기는 거절, 다른 일을 하면 「이전 것 그대로」", () => {
    expect(() => applyEngrave(dp(), { type: "pick", slot: "weapon", keep: "new" }, fixed({ opt: "atk", tier: 0 }), win)).toThrow(EgError);
    const a = applyEngrave(dp({ eg: { weapon: "atk1", head: "cd0" } }), { type: "carve", slot: "weapon" }, fixed({ opt: "boss", tier: 2 }), win);
    const b = applyEngrave(a.dp, { type: "up", slot: "head" }, fixed({ opt: "atk", tier: 0 }), win);
    expect(b.dp.ep).toBeUndefined();
    expect(b.dp.eg?.weapon).toBe("atk1");
  });
  it("등급 올리기: 인장 1·2·4 (단계마다), 성공하면 한 단계, 실패하면 인장만 사라지고 등급 그대로", () => {
    expect(EG_UP_SEALS).toEqual([1, 2, 4]);
    const ok = applyEngrave(dp({ eg: { armor: "guard0" } }), { type: "up", slot: "armor" }, fixed({ opt: "atk", tier: 0 }), win);
    expect(ok.dp.eg?.armor).toBe("guard1");
    expect(ok.dp.sl).toBe(2);
    expect(ok.failed).toBeUndefined();
    const no = applyEngrave(dp({ sl: 5, eg: { armor: "guard2" } }), { type: "up", slot: "armor" }, fixed({ opt: "atk", tier: 0 }), lose);
    expect(no.failed).toBe(true);
    expect(no.dp.eg?.armor).toBe("guard2");
    expect(no.dp.sl).toBe(1);
    expect(no.dp.pr).toBe(1000);
    // 깊은→심연은 인장 2개: 1개뿐이면 거절
    expect(() => applyEngrave(dp({ sl: 1, eg: { armor: "guard1" } }), { type: "up", slot: "armor" }, fixed({ opt: "atk", tier: 0 }), win)).toThrow(/2개/);
    expect(() => applyEngrave(dp({ eg: { armor: "guard3" } }), { type: "up", slot: "armor" }, fixed({ opt: "atk", tier: 0 }), win)).toThrow(/이미 해구/);
    expect(() => applyEngrave(dp({ sl: 0, eg: { armor: "guard0" } }), { type: "up", slot: "armor" }, fixed({ opt: "atk", tier: 0 }), win)).toThrow(/인장/);
  });
  it("등급 올리기 성공 확률 경계 (60 · 30 · 10%)", () => {
    EG_UP_ODDS.forEach((p, t) => {
      const e = `hp${t}`;
      expect(applyEngrave(dp({ sl: 5, eg: { armor: e } }), { type: "up", slot: "armor" }, fixed({ opt: "atk", tier: 0 }), () => p - 1e-9).failed).toBeUndefined();
      expect(applyEngrave(dp({ sl: 5, eg: { armor: e } }), { type: "up", slot: "armor" }, fixed({ opt: "atk", tier: 0 }), () => p).failed).toBe(true);
    });
  });
  it("진주가 모자라면 거절", () => {
    expect(() => applyEngrave(dp({ pr: 149 }), { type: "carve", slot: "weapon" }, fixed({ opt: "atk", tier: 0 }), win)).toThrow(/150/);
  });
  it("칸에 안 맞는 옵션은 능력치에 안 들어간다", () => {
    expect(egFits("armor", "atk")).toBe(false);
    expect(egSum({ armor: "atk2" }).atk).toBe(0);
  });
});

describe("능력치·싸움·생활 (어디서나, 상한 유지)", () => {
  const equip = { weapon: null, armor: null, head: null, acc1: null, acc2: null };
  it("공격력·최대 HP·최대 SP·명중·사냥 이동 속도는 derive에 (치명타 확률·공격 속도는 그대로)", () => {
    const st = { ...baseStats(), str: 40, vit: 30, int: 20 };
    const a = derive(50, st, equip);
    const b = derive(50, st, equip, { weapon: "atk3", armor: "sp2", head: "hit3", acc1: "move3" });
    expect(b.atk).toBe(Math.round(a.atk * 1.08));
    expect(b.maxSp).toBe(Math.round(a.maxSp * 1.09));
    expect(b.hit).toBe(a.hit + 9);
    expect(b.move).toBe(Math.round(a.move * 1.04));
    expect(b.crit).toBe(a.crit);
    expect(b.aspd).toBe(a.aspd);
  });
  it("받는 피해·쿨타임 감소는 세트 장비와 합쳐 40% 상한, 물약 회복량은 더한다", () => {
    const c0 = sgCombat({});
    const c = withEngrave(c0, { weapon: "cdmg3", acc1: "cd3", acc2: "mag3", armor: "guard3", head: "cd3" });
    expect(c.critDmg).toBeCloseTo(0.16);
    expect(c.cdCut).toBeCloseTo(0.14);
    expect(c.guard).toBeCloseTo(0.04);
    expect(withEngrave(c0, { armor: "potion3" }).potion).toBeCloseTo(0.2);
    const capped = withEngrave({ ...c0, guard: 0.39, cdCut: 0.4 }, { armor: "guard3", head: "cd3" });
    expect(capped.guard).toBe(EG_CUT_CAP);
    expect(capped.cdCut).toBe(EG_CUT_CAP);
  });
  it("간접 경로: 처치 속도 상한·장비 힘 배율은 치명타 피해·우두머리·물공/마공·쿨타임·SP만큼 넉넉해진다", () => {
    const st = { ...baseStats(), int: 120, dex: 30 };
    const skills = { em_kindle: 10 };
    const eg = { weapon: "cdmg3", acc1: "mag3", acc2: "cd3", head: "sp3", armor: "hp3" };
    const a = maxDealPerSec(50, st, equip, skills);
    const b = maxDealPerSec(50, st, equip, skills, undefined, eg);
    expect(b / a).toBeGreaterThanOrEqual(egCombatPower(eg) * 0.99);
    expect(egCombatPower({ head: "sp3" })).toBeCloseTo(1.12);
    expect(gearPower(50, st, equip, eg)).toBeGreaterThanOrEqual(gearPower(50, st, equip) * egCombatPower(eg) * 0.99);
  });
  it("심해 진주 획득: 반올림, 없으면 그대로", () => {
    expect(egPearls(40, 0.06)).toBe(42);
    expect(egPearls(40, 0)).toBe(40);
    expect(egPearls(0, 0.06)).toBe(0);
  });
});

describe("잠수 장비 어디서나 (판당 최대 2개)", () => {
  it("12/6 강점 정리: 유람선 1·2층 보스 2% · 3층 부장 5%, 산호 미로 거점마다 2% · 대왕문어 3%", () => {
    expect(shipGearChances(0)).toEqual([]);
    expect(shipGearChances(3)).toEqual([0.02, 0.02, 0.05]);
    expect(coralGearChances(3, true)).toEqual([0.02, 0.02, 0.02, 0.03]);
    expect(coralGearChances(2, false)).toEqual([0.02, 0.02]);
  });
  it("12/6 강점 정리: 보통 판 한 판 잠수 장비 — 유람선·산호·잠수 약 8~10%, 결재권자가 가장 높다 (끝난 판 15% · 처치 약 28%)", () => {
    const any = (cs: readonly number[]) => 1 - cs.reduce((a, c) => a * (1 - c), 1);
    const ship = any(shipGearChances(3));
    const coral = any(coralGearChances(3, true));
    const dive = any([DEEP_GEAR_ODDS.warden, DEEP_GEAR_ODDS.warden, DEEP_GEAR_ODDS.warden]); // 300m 수문장 셋 (잠긴 상자는 갈림길에서 고를 때만)
    // 12/6 허들 없애기: 피해·버틴 시간과 상관없이 끝난 판 15% (쓰러져도) · 처치하면 15% 한 번 더
    const boss = any(trenchLoot(500_000, { durationMs: 90_000, died: true }).gearChances);
    const bossKill = any(trenchLoot(50_000_000, { durationMs: 200_000, killed: true }).gearChances);
    for (const p of [ship, coral, dive]) {
      expect(p).toBeGreaterThan(0.08);
      expect(p).toBeLessThan(0.1);
    }
    expect(boss).toBeCloseTo(0.15, 3);
    expect(bossKill).toBeCloseTo(0.2775, 3);
    expect(boss).toBeGreaterThan(Math.max(ship, coral, dive));
    // 시작 직후 그만둔 판(1분 미만)만 없음
    expect(trenchLoot(0, { durationMs: 30_000, quit: true }).gearChances).toEqual([]);
  });
  it("늘 나오는 굴림이어도 판당 2개까지", () => {
    expect(rollDeepGearMany(() => 0, [1, 1, 1, 1]).length).toBe(DEEP_GEAR_MAX_PER_RUN);
    expect(rollDeepGearMany(() => 0.99, [0.03, 0.06])).toEqual([]);
  });
});

describe("심해 출장 패키지 연계 효과 (12/6 — 야근 빌딩·일반 사냥터)", () => {
  const code = (p: number) => `s4${p}1.${(p + 1).toString(36)}.0..0.0`;
  const eq = (n: number) => {
    const slots = ["weapon", "armor", "head", "acc1", "acc2"] as const;
    const out: Record<string, string | null> = { weapon: null, armor: null, head: null, acc1: null, acc2: null };
    for (let i = 0; i < n; i++) out[slots[i]] = code(i);
    return out;
  };
  it("2부위 층 시간 +3초 · 4부위 우두머리 피해 +5% · 5부위 층마다 보호막 10%", async () => {
    const { deepLinkFx, sgCombat: comb } = await import("../rpg/setGear");
    expect(deepLinkFx(eq(1))).toEqual({ towerSec: 0, bossDmg: 0, wardPct: 0 });
    expect(deepLinkFx(eq(2))).toEqual({ towerSec: 3, bossDmg: 0, wardPct: 0 });
    expect(deepLinkFx(eq(4))).toEqual({ towerSec: 3, bossDmg: 0.05, wardPct: 0 });
    expect(deepLinkFx(eq(5))).toEqual({ towerSec: 3, bossDmg: 0.05, wardPct: 0.1 });
    expect(comb(eq(4)).bossDmg).toBeCloseTo(0.05);
    expect(comb(eq(3)).bossDmg).toBe(0);
  });
  it("심해 안 효과(산소·물살·수압·올라가기)는 심해 판에서만 부르는 deepSetFx에만 있다 — 사냥 능력치·받는 피해 상한은 그대로", async () => {
    const { deepSetFx } = await import("./diveGear");
    const { sgStatic, sgCombat: comb } = await import("../rpg/setGear");
    expect(deepSetFx(eq(5)).o2Start).toBe(15);
    expect(sgStatic(eq(5)).movePct).toBe(0);
    expect(comb(eq(5)).guard).toBe(0);
    expect(comb(eq(5)).cdCut).toBe(0);
  });
});
