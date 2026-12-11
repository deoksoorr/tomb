import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { maxDealPerSec } from "../rpg/dealCap";
import { getRpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import { gameWeek } from "../gameDay";
import {
  checkDiveFinish,
  DIVE_BRANCHES,
  DIVE_KILL_CAP_GATE,
  diveAirPocket,
  diveHasPocket,
  DIVE_GATE_M,
  DIVE_SPEED,
  DIVE_O2_DRAIN,
  DIVE_SWARM,
  diveBag,
  diveCell,
  diveEqFloor,
  diveHitCap,
  diveGate,
  diveO2Drain,
  DIVE_WARDEN_DRAIN,
  DIVE_WARDEN_O2,
  diveWardenO2,
  diveGateMinMs,
  diveGearRoll,
  divePearlsForDepth,
  divePressure,
  diveTExp,
  diveWardenHp,
  diveZoneOf,
  type DiveResult,
} from "./diveRules";
import { getDeepRace, MemoryDeepRace, recordDeepDepth, recordTrenchDamage } from "./race";
import { deepRaceRankFor } from "./raceRankFor";
import { devDeep, finishDeep, startDeep } from "./service";
import { forgetEgLife } from "./engraveLife";

// 12/5 달물결 심해 「심해 잠수」: 깊이·산소·진주 규칙 · 판 끝 서버 검증 · 잠수 가방 · 주간 레이스 「심해 깊이」 기록 (메모리 저장소)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage", "__tombDeepRace"]) delete g[k];
});

describe("규칙 (기획서 숫자 그대로)", () => {
  it("진주 10m당 1 · 500m부터 10m당 2 (812m = 50 + 62)", () => {
    expect(divePearlsForDepth(0)).toBe(0);
    expect(divePearlsForDepth(9)).toBe(0);
    expect(divePearlsForDepth(10)).toBe(1);
    expect(divePearlsForDepth(500)).toBe(50);
    expect(divePearlsForDepth(509)).toBe(50);
    expect(divePearlsForDepth(510)).toBe(52);
    expect(divePearlsForDepth(812)).toBe(112);
  });

  it("수압: 250m부터 산소 감소 ×1.5 · 500m부터 ×2", () => {
    expect([divePressure(0), divePressure(249.9), divePressure(250), divePressure(499), divePressure(500), divePressure(900)]).toEqual([1, 1, 1.5, 1.5, 2, 2]);
  });

  it("12/6 수문장: 싸우는 동안 산소 감소 절반 (수압과 곱해진다) · 처치하면 산소 +25 (최대를 넘지 않게)", () => {
    expect(DIVE_WARDEN_O2).toBe(25);
    expect(DIVE_WARDEN_DRAIN).toBe(0.5);
    // 12/6 운영자 3차: 2차의 ×1.5를 되돌려 기본 초당 1 (대신 공기 방울을 꼭 둔다)
    expect(DIVE_O2_DRAIN).toBe(1);
    expect(diveO2Drain(1, false)).toBe(1);
    expect(diveO2Drain(1, true)).toBe(0.5);
    expect(diveO2Drain(1.5, true)).toBe(0.75);
    expect(diveO2Drain(2, true)).toBe(1);
    expect(diveO2Drain(2, false)).toBe(2);
    // 잠수 장비 4부위(수압 늘어나는 몫 −20%) 배율도 같이 절반
    expect(diveO2Drain(1.4, true)).toBeCloseTo(0.7);
    expect(diveWardenO2(40, 100)).toBe(65);
    expect(diveWardenO2(90, 100)).toBe(100);
    expect(diveWardenO2(90, 120)).toBe(115);
    expect(diveWardenO2(0, 100)).toBe(25);
  });

  it("깊이 구간 5개 (0/100/250/450/700m) · 몬스터 세기 0m = 110층, 100m마다 +5층", () => {
    expect([0, 99, 100, 249, 250, 449, 450, 699, 700, 2000].map(diveZoneOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect([diveEqFloor(0), diveEqFloor(100), diveEqFloor(250), diveEqFloor(700)]).toEqual([110, 115, 122, 145]);
    expect(diveEqFloor(800)).toBe(150);
  });

  it("한 방 피해는 최대 HP의 45%까지 (★63 HP 9,264 — 철갑 심해어 11,046 한 방에도 버틴다)", () => {
    expect(diveHitCap(11046, 9264)).toBe(4168);
    expect(diveHitCap(300, 9264)).toBe(300);
    expect(diveHitCap(5, 1)).toBe(1);
  });

  it("20m마다 몬스터 떼 · 100m마다 심해 수문장 · 갈림길 아래는 짧은 길(적게)/위험한 길(정예 둘)", () => {
    const seed = 12345;
    expect(diveGate(seed, 1)).toMatchObject({ m: 20, warden: false, elites: 0 });
    expect(diveGate(seed, 1).ids).toHaveLength(DIVE_SWARM[0]);
    // 12/6 운영자 2차: 떼 마릿수 ×1.5 (5·5·6·6·7 → 8·8·9·9·11)
    expect(DIVE_SWARM).toEqual([8, 8, 9, 9, 11]);
    expect(diveGate(seed, 5)).toMatchObject({ m: 100, warden: true, ids: ["ds_warden"] });
    expect(diveGate(seed, 35)).toMatchObject({ m: 700, warden: true });
    const k = (DIVE_BRANCHES[0] + DIVE_GATE_M) / DIVE_GATE_M;
    const short = diveGate(seed, k, "short");
    const risky = diveGate(seed, k, "risky");
    expect(short.ids.length).toBeLessThan(risky.ids.length);
    expect(risky.elites).toBe(2);
    expect(diveGate(seed, 1, "risky").lane).toBeNull();
    // 같은 시드면 같은 떼 (게임과 서버가 같은 계획)
    expect(diveGate(seed, 7)).toEqual(diveGate(seed, 7));
  });

  it("12/6 떼 ×1.5여도 판 끝 처치 수 상한(통로당 DIVE_KILL_CAP_GATE)에 안 걸린다 — 떼 다 잡기 + 정예 + 소환 최대 4 + 상자", () => {
    for (const seed of [1, 12345, 987654321]) {
      let worst = 0;
      for (let k = 1; k <= 60; k++)
        for (const lane of [null, "short", "risky"] as const) {
          const g = diveGate(seed, k, lane);
          // 위험한 길: 정예 초롱아귀가 유령 오징어를 통로당 최대 4번 부른다 (game/deep/dive/DiveRun SUMMON_MAX) · 잠긴 상자 1
          worst = Math.max(worst, g.ids.length + g.elites + (g.lane === "risky" ? 4 + 1 : 0));
        }
      expect(worst).toBeLessThanOrEqual(DIVE_KILL_CAP_GATE);
    }
  });

  it("12/6 3차 공기 방울은 꼭 나온다: 40m마다 · 수문장 통로 앞 · 460m부터 통로마다, 통로 4~6m 위 · 회복 50 × 수압 · 해류·독 해파리는 해초 숲에만", () => {
    for (const seed of [1, 2, 99]) {
      const ms = Array.from({ length: 50 }, (_, k) => diveCell(seed, k).pocket?.m ?? null).filter((m): m is number => m !== null);
      // 다음 공기 방울까지 40m를 넘지 않는다 (첫 방울은 40m 통로 앞)
      expect(ms[0]).toBeLessThan(40);
      for (let i = 1; i < ms.length; i++) expect(ms[i] - ms[i - 1]).toBeLessThanOrEqual(45);
      for (let k = 0; k < 50; k++) {
        const pk = diveCell(seed, k).pocket;
        if (!pk) continue;
        const gate = (k + 1) * DIVE_GATE_M;
        if ((DIVE_BRANCHES as readonly number[]).includes(k * DIVE_GATE_M)) {
          // 갈림길 칸: 칸막이(3m부터)가 시작되기 전 가운데 — 두 길 모두 먹을 수 있다
          expect(pk.m - k * DIVE_GATE_M).toBeLessThan(3);
          continue;
        }
        expect(gate - pk.m).toBeGreaterThanOrEqual(4);
        expect(gate - pk.m).toBeLessThanOrEqual(6);
        // 갈림길 가운데 칸막이를 피한다
        expect(pk.x < 0.36 || pk.x > 0.64).toBe(true);
      }
      // 수문장 통로 앞에는 꼭
      for (const w of [100, 200, 300, 400, 500]) expect(diveHasPocket(w / DIVE_GATE_M - 1)).toBe(true);
    }
    expect([diveAirPocket(1), diveAirPocket(1.5), diveAirPocket(2)]).toEqual([50, 75, 100]);
    for (let k = 0; k < 60; k++) {
      const c = diveCell(7, k);
      if (c.current || c.jelly) expect(diveZoneOf(k * DIVE_GATE_M + 1)).toBe(1);
    }
  });

  it("잠수 가방: 깊이 진주 + 떼(통로) 하나 다 잡을 때마다 1 (수문장 통로 포함, 몇 마리든) + 잠긴 상자 10", () => {
    const bag = diveBag({ depth: 812, gates: 40, kills: { ds_lantern: 200, ds_warden: 8, ds_dv_chest: 1 } });
    // 12/6 포인트: 10m당 3P (81 × 3) + 수문장 8 × 10P
    expect(bag).toEqual({ depthPearls: 112, gatePearls: 40, chestPearls: 10, total: 162, points: 323 });
    // 처치 수는 진주에 안 들어간다
    expect(diveBag({ depth: 812, gates: 40, kills: {} }).total).toBe(152);
  });

  it("판당 진주 (수면 도착 · 상자 없이): 300m 45 · 500m 75 · 800m 150 — 300m 판이 기획서 「보통 판당 30~70」 안", () => {
    const at = (m: number) => diveBag({ depth: m, gates: Math.floor(m / DIVE_GATE_M), kills: {} }).total;
    expect([at(300), at(500), at(800)]).toEqual([45, 75, 150]);
    expect(at(300)).toBeGreaterThanOrEqual(30);
    expect(at(300)).toBeLessThanOrEqual(70);
    expect(at(200)).toBe(30);
  });

  it("잠수 장비: 수문장 4% (판당 최대 2) · 상자 6% · 구조선이면 하나씩 keep 확률로만 남는다 (기본 절반 · 5부위 70%)", () => {
    let fromWarden = 0;
    let got = 0;
    let kept = 0;
    let kept7 = 0;
    let got7 = 0;
    for (let s = 1; s <= 4000; s++) {
      const w = diveGearRoll(s * 7919, 9, 0, true);
      expect(w.got.length).toBeLessThanOrEqual(2);
      fromWarden += w.got.length;
      const x = diveGearRoll(s * 104729, 6, 6, false);
      got += x.got.length;
      kept += x.kept.length;
      const y = diveGearRoll(s * 104729, 6, 6, false, 0.7);
      got7 += y.got.length;
      kept7 += y.kept.length;
    }
    // 수문장 9마리 × 4% ≈ 0.35개/판 (최대 2)
    expect(fromWarden / 4000).toBeGreaterThan(0.25);
    expect(fromWarden / 4000).toBeLessThan(0.45);
    expect(kept / got).toBeGreaterThan(0.4);
    expect(kept / got).toBeLessThan(0.6);
    expect(kept7 / got7).toBeGreaterThan(0.6);
    expect(kept7 / got7).toBeLessThan(0.8);
  });

  it("초월 경험치: 지난 통로마다 (수문장 통로는 두 배) · 보상 판을 다 쓰면 절반", () => {
    expect(diveTExp(0, true)).toBe(0);
    const n = diveTExp(10, true);
    expect(n).toBeGreaterThan(0);
    expect(Math.abs(diveTExp(10, false) - n / 2)).toBeLessThanOrEqual(1);
    expect(diveTExp(5, true)).toBeLessThan(diveTExp(6, true));
  });

  it("수문장 체력은 깊이로만 정한다 (내 힘과 상관없이 — 센 사람이 더 빨리 잡는다) · 깊을수록 단단하다", () => {
    expect(diveWardenHp(100)).toBeGreaterThan(1000);
    expect(diveWardenHp(200)).toBeGreaterThan(diveWardenHp(100));
    // 서버 통과 최소 시간은 내 최대 초당 피해가 클수록 짧다
    expect(diveGateMinMs(5, 10_000_000)).toBeLessThan(diveGateMinMs(5, 10_000));
  });
});

/** 통로마다 최소 시간보다 조금 넉넉히 지나간 판 */
function honest(gates: number, dm: number, extra: Partial<DiveResult> = {}): DiveResult {
  const gateMs: number[] = [];
  let t = 0;
  for (let k = 1; k <= gates; k++) {
    t += diveGateMinMs(k, dm) + 4000;
    gateMs.push(t);
  }
  return { depth: gates * DIVE_GATE_M + 5, gateMs, durationMs: t + 12_000, kills: { ds_lantern: gates * 3 }, surfaced: true, died: false, ...extra };
}

describe("판 끝 검증 (통로 통과 시각 · 깊이 · 처치 · 상자)", () => {
  const dm = 50_000;
  it("정직한 판은 통과", () => {
    const r = honest(12, dm);
    expect(checkDiveFinish(r, { ageMs: r.durationMs + 1000, dm })).toEqual({ ok: true });
  });
  it("20m를 초당 3m보다 빨리 지나가면 거절 · 수문장 통로는 체력 ÷ 최대 초당 피해만큼", () => {
    const r = honest(6, dm);
    r.gateMs[1] = r.gateMs[0] + Math.floor(((DIVE_GATE_M / DIVE_SPEED) * 1000) / 2);
    expect(checkDiveFinish(r, { ageMs: r.durationMs + 1000, dm }).ok).toBe(false);
    expect(diveGateMinMs(5, dm)).toBeGreaterThan(diveGateMinMs(4, dm));
  });
  it("12/6 2차 검증: 판은 2m에서 시작 — 첫 통로(18m 헤엄 6.0초 · 실측 6,249ms)와 곧바로 그만둔 판(1.25초 · 5.74m)은 받는다", () => {
    const r = honest(10, dm);
    const d = r.gateMs[0] - 6249;
    r.gateMs = r.gateMs.map((t) => t - d);
    r.durationMs -= d;
    expect(checkDiveFinish(r, { ageMs: r.durationMs + 1000, dm })).toEqual({ ok: true });
    expect(checkDiveFinish({ depth: 5.74, gateMs: [], durationMs: 1250, kills: {}, surfaced: false, died: false, quit: true }, { ageMs: 5414, dm })).toEqual({ ok: true });
    expect(checkDiveFinish({ depth: 9, gateMs: [], durationMs: 1250, kills: {}, surfaced: false, died: false, quit: true }, { ageMs: 5414, dm }).ok).toBe(false);
  });
  it("깊이가 지난 통로 수와 안 맞으면 거절 (막힌 통로 아래로 못 간다)", () => {
    const r = honest(3, dm, { depth: 95 });
    expect(checkDiveFinish(r, { ageMs: r.durationMs + 1000, dm }).ok).toBe(false);
  });
  it("판 시간이 서버 시계보다 길면 거절", () => {
    const r = honest(3, dm);
    expect(checkDiveFinish(r, { ageMs: r.durationMs - 30_000, dm }).ok).toBe(false);
  });
  it("처치 수 · 수문장 처치 · 상자 수 상한", () => {
    const r = honest(4, dm);
    expect(checkDiveFinish({ ...r, kills: { ds_lantern: 500 } }, { ageMs: r.durationMs + 1000, dm }).ok).toBe(false);
    expect(checkDiveFinish({ ...r, kills: { ds_warden: 2 } }, { ageMs: r.durationMs + 1000, dm }).ok).toBe(false);
    expect(checkDiveFinish({ ...r, kills: { ds_dv_chest: 1 } }, { ageMs: r.durationMs + 1000, dm }).ok).toBe(false);
    const deep = honest(15, dm);
    expect(checkDiveFinish({ ...deep, kills: { ds_dv_chest: 1, ds_warden: 3 } }, { ageMs: deep.durationMs + 1000, dm }).ok).toBe(true);
    expect(checkDiveFinish({ ...r, kills: { not_deep: 1 } }, { ageMs: r.durationMs + 1000, dm }).ok).toBe(false);
    // 12/12 실서버 거절: 통로 14개(280m) 지나 300m 수문장을 잡고 298.68m에서 끝냄 → 받는다 (다음 통로 수문장까지)
    const at298 = { ...honest(14, dm), depth: 298.68 };
    expect(checkDiveFinish({ ...at298, kills: { ds_warden: 3 } }, { ageMs: at298.durationMs + 1000, dm }).ok).toBe(true);
    expect(checkDiveFinish({ ...at298, kills: { ds_warden: 4 } }, { ageMs: at298.durationMs + 1000, dm }).ok).toBe(false);
  });
  it("올라오기(5배속 2초 · 최소 1초)가 너무 빠르면 거절 · 개발 서버 깊이 건너뛰기는 시각 검사를 뺀다", () => {
    const r = honest(3, dm);
    expect(checkDiveFinish({ ...r, durationMs: r.gateMs[2] + 400 }, { ageMs: r.durationMs + 1000, dm }).ok).toBe(false);
    const skip: DiveResult = { depth: 705, gateMs: Array.from({ length: 35 }, () => 1000), durationMs: 20_000, kills: {}, surfaced: true, died: false };
    expect(checkDiveFinish(skip, { ageMs: 30_000, dm }).ok).toBe(false);
    expect(checkDiveFinish(skip, { ageMs: 30_000, dm, skipTiming: true }).ok).toBe(true);
  });
});

async function player(name: string, star: number): Promise<string> {
  const id = `${name}${"_".repeat(21 - name.length)}`;
  await getAccounts().enter(id, { name, color: "#9fc5a8", body: "hood" }, Date.now());
  await getRpgStore().update(id, (s) => ({ state: { ...s, level: 50, tLevel: star - 50 }, result: null }));
  return id;
}
const dmOf = async (id: string) => {
  const c = await getRpgStore().get(id);
  return maxDealPerSec(c.level, c.stats, c.equip, c.skills, c.tSkills);
};

describe("서비스: 잠수 판 끝 (가방 정산 · 구조선 · 레이스 기록)", () => {
  it("초월 전(★50)은 403 · 수면까지 올라온 판: 가방 전부 + 주간 레이스 「심해 깊이」에 기록 (더 깊을 때만 바뀐다)", async () => {
    const low = await player("shallow", 50);
    await expect(startDeep(low, "dive")).rejects.toMatchObject({ status: 403 });
    const id = await player("diver2", 63);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-07T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    expect(s.reward).toBe(true);
    expect(s.timeLimitSec).toBeGreaterThanOrEqual(15 * 60);
    const r = honest(13, dm, { kills: { ds_lantern: 30, ds_warden: 2, ds_dv_chest: 1 } });
    const { res } = await finishDeep(id, s.ticket, r as never, "ip", t0 + r.durationMs + 5000);
    const bag = diveBag({ depth: Math.floor(r.depth), gates: r.gateMs.length, kills: r.kills });
    const d = (res as unknown as { dive: { surfaced: boolean; pearls: number; raced: boolean; weekBest: number; weekRank: number; wardens: number } }).dive;
    expect(d.surfaced).toBe(true);
    // 결과 창 「심해 수문장 n마리 처치 · 산소 +」 (서버가 깊이로 검사한 처치 수)
    expect(d.wardens).toBe(2);
    expect(res.reward.pearls).toBe(bag.total);
    // 12/6 포인트: 265m → 26 × 3P + 수문장 2 × 10P = 98P (수면 도착이면 전부 · 사냥과 같은 적립 길)
    expect(bag.points).toBe(98);
    expect(res.reward.pointsRaw).toBe(98);
    expect(res.reward.points).toBeGreaterThan(0);
    expect(d.raced).toBe(true);
    expect(d.weekBest).toBe(265);
    expect(d.weekRank).toBe(1);
    expect((await getRpgStore().get(id)).dp?.pr).toBe(bag.total);
    expect((await getRpgStore().get(id)).dp?.mb).toEqual(expect.arrayContaining(["ds_lantern", "ds_warden"]));
    // 둘째 판은 더 얕다 → 레이스 기록은 그대로 265m
    const s2 = await startDeep(id, "dive", t0 + 3_600_000);
    const r2 = honest(4, dm);
    const { res: f2 } = await finishDeep(id, s2.ticket, r2 as never, "ip", t0 + 3_600_000 + r2.durationMs + 5000);
    expect((f2 as unknown as { dive: { weekBest: number } }).dive.weekBest).toBe(265);
    expect(await getDeepRace().mine("dive", gameWeek(t0), id)).toEqual({ rank: 1, score: 265 });
  });

  it("산소 0 (구조선): 가방 진주 절반 · 레이스에는 도달한 깊이 그대로 (12/6) · 12/6 셋째 판도 정상 보상 (진주·레이스)", async () => {
    const id = await player("rescue", 64);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    const r = honest(8, dm, { surfaced: false, kills: { ds_lantern: 21 } });
    const { res } = await finishDeep(id, s.ticket, r as never, "ip", t0 + r.durationMs + 5000);
    const bag = diveBag({ depth: Math.floor(r.depth), gates: r.gateMs.length, kills: r.kills });
    expect(res.reward.pearls).toBe(Math.floor(bag.total / 2));
    // 12/6 포인트도 진주와 같이 절반 (165m → 16 × 3P = 48P → 24P)
    expect(bag.points).toBe(48);
    expect(res.reward.pointsRaw).toBe(24);
    // 구조선도 도달한 최고 깊이(165m)가 이번 주 레이스에 오른다
    expect((res as unknown as { dive: { raced: boolean; weekBest: number } }).dive).toMatchObject({ raced: true, weekBest: 165 });
    expect(await getDeepRace().mine("dive", gameWeek(t0), id)).toEqual({ rank: 1, score: 165 });
    // 쓰러짐도 구조선과 같다 (올라왔다고 보내도)
    const s2 = await startDeep(id, "dive", t0 + 3_600_000);
    const { res: f2 } = await finishDeep(id, s2.ticket, { ...honest(3, dm), died: true } as never, "ip", t0 + 3_600_000 + 200_000);
    expect((f2 as unknown as { dive: { surfaced: boolean } }).dive.surfaced).toBe(false);
    const s3 = await startDeep(id, "dive", t0 + 7_200_000);
    expect(s3.reward).toBe(true);
    const { res: f3 } = await finishDeep(id, s3.ticket, honest(3, dm) as never, "ip", t0 + 7_200_000 + 200_000);
    expect(f3.reward.practice).toBe(false);
    expect(f3.reward.pearls).toBeGreaterThan(0);
    expect((f3 as unknown as { dive: { raced: boolean } }).dive.raced).toBe(true);
  });

  it("슬롯 각인 「심해 진주 획득」은 구조선 절반을 뺀 뒤 마지막에 곱한다 (무기 심연 6%)", async () => {
    const id = await player("egpearl", 63);
    await devDeep(id, { eg: { weapon: "pearl3" } });
    forgetEgLife(id);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-11T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    const r = honest(10, dm, { surfaced: false });
    const { res } = await finishDeep(id, s.ticket, r as never, "ip", t0 + r.durationMs + 5000);
    const bag = diveBag({ depth: Math.floor(r.depth), gates: r.gateMs.length, kills: r.kills });
    // 가방 (10m당 1 · 통로당 1) → 구조선 절반 → ×1.06
    expect(res.reward.pearls).toBe(Math.round(Math.floor(bag.total / 2) * 1.06));
    const s2 = await startDeep(id, "dive", t0 + 3_600_000);
    const { res: f2 } = await finishDeep(id, s2.ticket, r as never, "ip", t0 + 3_600_000 + r.durationMs + 5000);
    expect(f2.reward.pearls).toBe(res.reward.pearls);
  });

  it("구조선 판도 서버 검증은 그대로 — 너무 빨리 내려간 구조선 판은 422 · 레이스 기록 없음", async () => {
    const id = await player("cheat2", 63);
    const t0 = Date.parse("2026-12-10T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    const fake: DiveResult = { depth: 405, gateMs: Array.from({ length: 20 }, (_, i) => (i + 1) * 1000), durationMs: 25_000, kills: {}, surfaced: false, died: true };
    await expect(finishDeep(id, s.ticket, fake as never, "ip", t0 + 30_000)).rejects.toMatchObject({ status: 422 });
    expect(await getDeepRace().mine("dive", gameWeek(t0), id)).toBeNull();
  });

  it("거짓 판(너무 빨리 내려감)은 422 · 진주 없음", async () => {
    const id = await player("cheat", 63);
    const t0 = Date.parse("2026-12-09T03:00:00Z");
    const s = await startDeep(id, "dive", t0);
    const fake: DiveResult = { depth: 405, gateMs: Array.from({ length: 20 }, (_, i) => (i + 1) * 1000), durationMs: 25_000, kills: {}, surfaced: true, died: false };
    await expect(finishDeep(id, s.ticket, fake as never, "ip", t0 + 30_000)).rejects.toMatchObject({ status: 422 });
    expect((await getRpgStore().get(id)).dp?.pr ?? 0).toBe(0);
  });
});

describe("주간 레이스 저장소 (심해 깊이 · 결재권자 피해량)", () => {
  it("더 큰 기록일 때만 바뀌고 순위를 돌려준다 · 동점은 먼저 낸 사람", async () => {
    const store = new MemoryDeepRace();
    const w = "20261207";
    expect(await recordDeepDepth("a", 300, w, 1000, store)).toMatchObject({ best: 300, rank: 1, improved: true, prev: 0 });
    expect(await recordDeepDepth("b", 300, w, 2000, store)).toMatchObject({ best: 300, rank: 2 });
    expect(await recordDeepDepth("a", 200, w, 3000, store)).toMatchObject({ best: 300, rank: 1, improved: false, prev: 300 });
    expect(await recordDeepDepth("b", 420, w, 4000, store)).toMatchObject({ best: 420, rank: 1, improved: true });
    expect(await recordDeepDepth("c", 0, w, 4000, store)).toBeNull();
    expect((await store.top("dive", w, 5)).map((e) => [e.accountId, e.score])).toEqual([
      ["b", 420],
      ["a", 300],
    ]);
    // 결재권자 피해량은 따로
    await recordTrenchDamage("a", 9_000_000, w, 5000, store);
    expect(await store.mine("trench", w, "a")).toEqual({ rank: 1, score: 9_000_000 });
    expect(await store.mine("dive", w, "c")).toBeNull();
    expect(await store.scores("dive", w, 10, "a")).toEqual({ top: [420, 300], mine: 300 });
  });

  it("판 안 「이대로면 n위」 (내 예전 기록은 빼고 센다)", () => {
    expect(deepRaceRankFor([900, 500, 300], 400, null)).toBe(3);
    expect(deepRaceRankFor([900, 500, 300], 950, null)).toBe(1);
    expect(deepRaceRankFor([900, 500, 300], 100, 500)).toBe(2);
    expect(deepRaceRankFor([], 10, null)).toBe(1);
  });
});
