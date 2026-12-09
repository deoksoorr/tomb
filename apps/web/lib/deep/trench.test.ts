import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { maxDealPerSec } from "../rpg/dealCap";
import { floorTExp } from "../rpg/tower";
import { getRpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import { kstWeek } from "../store/accounts";
import { getDeepRace, TRENCH_KILL_BASE, TRENCH_KILL_SPAN_MS, trenchLeadOf, trenchRaceDecode, trenchRaceValue } from "./race";
import { deepStatus, devDeep, finishDeep, startDeep } from "./service";
import { TRENCH_TOP_N, type TrenchFinishResponse } from "./trench";
import {
  checkTrenchFinish,
  KYUL_DEPTS,
  KYUL_PATS,
  KYUL_PAT_IDS,
  KYUL_BAG_IDS,
  trenchBetterOf,
  trenchRankCmp,
  type TrenchRankRec,
  KyulBag,
  KyulPicker,
  kyulPairOk,
  TRENCH_BOXES,
  TRENCH_FINAL_SEC,
  TRENCH_HP,
  TRENCH_EQ_FLOOR,
  TRENCH_PHASES,
  trenchBossHp,
  trenchBoxesOf,
  trenchDamageCap,
  trenchLiveRank,
  trenchLoot,
  trenchHoldSeals,
  TRENCH_HOLD_SEC,
  TRENCH_HOLD_MAX,
  trenchMan,
  trenchPhaseAt,
  trenchTExp,
  transferLine,
  kyulDmgMul,
  KYUL_OT_MUL,
  KYUL_RAGE_DMG_MUL,
  KYUL_GHOST_MAX,
  KYUL_GHOSTS,
  KYUL_LINE_HOLE,
  KYUL_PRESS_MOVE,
  KYUL_PRESS_MS,
  KYUL_PRESS_SAFE_R,
  KYUL_TRANSFER_CELL,
  KYUL_TRANSFER_REACH,
  KYUL_TRANSFER_MS,
  kyulAnySpot,
  kyulGhostSpot,
  kyulInCell,
  kyulInHole,
  kyulLineHoles,
  kyulMixSpot,
  kyulRectDist,
  kyulSeenKey,
  kyulSpotNear,
  kyulTransferCells,
  kyulTransferSafe,
  TRENCH_BOX_POINTS,
  TRENCH_KILL_POINTS,
  TRENCH_SURVIVE_POINTS,
  trenchPoints,
  trenchSurvived,
  type TrenchResult,
} from "./trenchRules";
import type { ShipResult } from "./rules";
import { DEEP_GEAR_ZONE_ODDS, DEEP_SET_INDEX } from "./diveGear";
import { forgetEgLife } from "./engraveLife";
import { itemOfSpec } from "../rpg/setGear";
import { forgetTitles } from "../titlesServer";
import { deepPower } from "./power";

// 12/5 해구의 결재권자: 체력(12/6 5,000만 고정) · 단계(시간) · 피해 구간 상자 · 인장 · 서버 검증(피해 상한) · 주간 레이스 기록 (메모리 저장소)

beforeAll(() => {
  for (const k of ["KV_REST_API_URL", "UPSTASH_REDIS_REST_URL"]) vi.stubEnv(k, "");
});
const g = globalThis as Record<string, unknown>;
beforeEach(() => {
  for (const k of ["__tombAccounts", "__tombRpg", "__tombStore", "__tombForage", "__tombDeepRace"]) delete g[k];
});

describe("규칙 · 체력 · 단계", () => {
  it("체력 5,000만 고정 (1위 기록과 상관없이)", () => {
    expect(TRENCH_HP).toBe(50_000_000);
    expect(trenchBossHp()).toBe(TRENCH_HP);
  });
  it("단계는 시간: 0:00~1:40 · 1:40~3:20 · 3:20~5:00 (분노), 단계 대사 그대로", () => {
    expect(trenchPhaseAt(0)).toBe(0);
    expect(trenchPhaseAt(99_999)).toBe(0);
    expect(trenchPhaseAt(100_000)).toBe(1);
    expect(trenchPhaseAt(199_999)).toBe(1);
    expect(trenchPhaseAt(200_000)).toBe(2);
    expect(trenchPhaseAt(300_000)).toBe(2);
    expect(TRENCH_FINAL_SEC).toEqual([150, 240]);
    expect(TRENCH_PHASES[1].line).toBe("야근 각이네요.");
    expect(TRENCH_PHASES[2].line).toBe("이제부터 제가 직접 봅니다.");
  });
  it("패턴 8개 이름·대사·피하는 법 (기획서 표 그대로) · 단계마다 나오는 패턴", () => {
    expect(Object.values(KYUL_PATS).map((p) => p.name)).toEqual(["결재 들어갑니다", "전부 반려입니다", "압박 면담", "전결 처리합니다", "오늘 야근 연장이요", "잠깐 회의 좀 할까요?", "인사 발령 났습니다", "결재 라인 타세요"]);
    expect(KYUL_PATS.approve.line).toBe("결재. 결재. ...결재!");
    expect(KYUL_PATS.meeting.how).toBe("바깥으로 구르거나 걸어 나와요(끌려가는 동안 이동 −50%)");
    expect(KYUL_PATS.overtime.how).toBe("결재서를 빨리 때려 부숴요");
    // 인사 발령 대사는 안전한 칸에 따라
    expect(KYUL_DEPTS.map((_, i) => transferLine(i))).toEqual(["영업팀만 남으세요.", "인사팀만 남으세요.", "총무팀만 남으세요.", "심해 파견팀만 남으세요."]);
  });
});

describe("패턴 주머니 (필살기 뺀 7개를 섞어 하나씩)", () => {
  it("주머니에는 필살기 「전결 처리합니다」가 없다 · 처음부터 7개가 다 나오고, 같은 패턴이 연달아 나오지 않는다 (20판 × 49번)", () => {
    expect(KYUL_BAG_IDS).toEqual(KYUL_PAT_IDS.filter((id) => id !== "final"));
    expect(KYUL_BAG_IDS.length).toBe(7);
    const count: Record<string, number> = {};
    let r = 12345;
    const rng = () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
    for (let run = 0; run < 20; run++) {
      const bag = new KyulBag(rng);
      let prev = "";
      const first7 = new Set<string>();
      for (let i = 0; i < 49; i++) {
        const id = bag.next();
        expect(id).not.toBe(prev);
        expect(id).not.toBe("final");
        prev = id;
        if (i < 7) first7.add(id);
        count[id] = (count[id] ?? 0) + 1;
      }
      expect(first7.size).toBe(7);
    }
    // 주머니라 고르게 (49번 = 주머니 7개)
    for (const id of KYUL_BAG_IDS) {
      expect(count[id]).toBeGreaterThanOrEqual(130);
      expect(count[id]).toBeLessThanOrEqual(150);
    }
    expect(count.final).toBeUndefined();
  });
  it("3단계 짝: 필살기는 혼자, 자리를 다투는 것끼리는 안 짝짓는다", () => {
    expect(kyulPairOk("reject", "line")).toBe(true);
    expect(kyulPairOk("final", "approve")).toBe(false);
    expect(kyulPairOk("press", "transfer")).toBe(false);
    const bag = new KyulBag();
    for (let i = 0; i < 200; i++) {
      const a = bag.next();
      const b = bag.nextWith(a);
      expect(b).not.toBe("final");
      if (b) expect(kyulPairOk(a, b)).toBe(true);
    }
  });
});

describe("필살기 「전결 처리합니다」: 2:30·4:00에만 — 한 판 최대 2번", () => {
  const lcg = (seed: number) => {
    let r = seed;
    return () => ((r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296);
  };
  /** 판 하나: 시전마다 시간이 step ms씩 흐른다 (5분까지) */
  const play = (rng: () => number, step: number) => {
    const p = new KyulPicker(rng);
    const out: { t: number; ids: string[] }[] = [];
    for (let t = 0; t <= 300_000; t += step) {
      p.time(t);
      out.push({ t, ids: p.pick(trenchPhaseAt(t)) });
    }
    return { p, out };
  };
  it("2:30 전에는 한 번도 안 나오고, 2:30·4:00 뒤 한 번씩 (1,000판) — 짝(3단계)에도 안 섞인다", () => {
    const rng = lcg(4242);
    for (let run = 0; run < 1000; run++) {
      const { p, out } = play(rng, 2500 + (run % 7) * 900);
      const finals = out.filter((c) => c.ids.includes("final"));
      expect(finals.length).toBe(2);
      expect(p.finals).toBe(2);
      for (const c of finals) expect(c.ids).toEqual(["final"]);
      expect(finals[0].t).toBeGreaterThanOrEqual(150_000);
      expect(finals[0].t).toBeLessThan(240_000);
      expect(finals[1].t).toBeGreaterThanOrEqual(240_000);
      // 연달아 같은 패턴 없음 (필살기 포함)
      for (let i = 1; i < out.length; i++) expect(out[i].ids.some((x) => out[i - 1].ids.includes(x))).toBe(false);
    }
  });
  it("한꺼번에 2:30·4:00을 같이 지나도 두 번 (연달아는 아니게 한 차례 사이) · 2:30 전이면 0번", () => {
    const p = new KyulPicker(lcg(7));
    expect(p.pick(0)).not.toContain("final");
    p.time(250_000);
    expect(p.queued).toBe(true);
    expect(p.pick(2)).toEqual(["final"]);
    expect(p.pick(2)).not.toContain("final");
    expect(p.pick(2)).toEqual(["final"]);
    for (let i = 0; i < 50; i++) {
      p.time(299_000);
      expect(p.pick(2)).not.toContain("final");
    }
    expect(p.finals).toBe(2);
    const q = new KyulPicker(lcg(8));
    for (let i = 0; i < 200; i++) {
      q.time(149_999);
      expect(q.pick(1)).not.toContain("final");
    }
    expect(q.finals).toBe(0);
  });
});

describe("피해 구간 상자 · 인장 · 잠수 장비", () => {
  it("피해량 200만·500만·1,000만·2,000만·3,500만: 진주 5·5·5·5·10 (상자는 진주·포인트만) · 인장은 2분 30초 버틸 때마다 1 · 잠수 장비는 끝난 판 15% + 처치 15% (12/6 허들 없애기) · 처치하면 상자 다", () => {
    expect(TRENCH_BOXES.map((b) => b.dmg)).toEqual([2_000_000, 5_000_000, 10_000_000, 20_000_000, 35_000_000]);
    expect(trenchBoxesOf(1_999_999)).toEqual([]);
    expect(trenchBoxesOf(2_000_000).map((b) => b.dmg)).toEqual([2_000_000]);
    expect(TRENCH_BOXES.some((b) => "seals" in b || "gear" in b)).toBe(false);
    // 피해와 상관없이: 끝난 판이면 잠수 장비 15% 한 번, 인장은 버틴 시간으로
    expect(trenchLoot(1_000_000, { durationMs: 300_000 })).toEqual({ boxes: [], pearls: 0, seals: 2, gearChances: [0.15] });
    expect(trenchLoot(0, { durationMs: 160_000, died: true })).toEqual({ boxes: [], pearls: 0, seals: 1, gearChances: [0.15] });
    expect(trenchLoot(3_000_000, { durationMs: 120_000, died: true })).toEqual({ boxes: [2_000_000], pearls: 5, seals: 0, gearChances: [0.15] });
    expect(trenchLoot(10_000_000, { durationMs: 300_000 })).toEqual({ boxes: [2_000_000, 5_000_000, 10_000_000], pearls: 15, seals: 2, gearChances: [0.15] });
    expect(trenchLoot(35_000_000, { durationMs: 299_000 })).toEqual({ boxes: TRENCH_BOXES.map((b) => b.dmg), pearls: 30, seals: 2, gearChances: [0.15] });
    // 시작 직후 그만둔 판(1분 미만)은 잠수 장비 없음
    expect(trenchLoot(0, { durationMs: 59_000, quit: true }).gearChances).toEqual([]);
    // 처치: 상자 다섯 + 인장 2 + 잠수 장비 15% 두 번 (3분 전 처치도)
    expect(trenchLoot(50_000_000, { durationMs: 100_000, killed: true })).toEqual({ boxes: TRENCH_BOXES.map((b) => b.dmg), pearls: 30, seals: 2, gearChances: [0.15, 0.15] });
    expect(trenchLoot(100, { killed: true }).boxes).toHaveLength(5);
    expect(DEEP_GEAR_ZONE_ODDS.trenchRun).toBe(0.15);
    expect(DEEP_GEAR_ZONE_ODDS.trenchKill).toBe(0.15);
    expect(TRENCH_BOXES.reduce((a, b) => a + b.pearls, 0)).toBe(30);
    expect(TRENCH_BOXES.map((b) => trenchMan(b.dmg))).toEqual(["200만", "500만", "1,000만", "2,000만", "3,500만"]);
    expect(trenchMan(45_120_000)).toBe("4,512만");
  });
  it("인장: 2분 30초 버틸 때마다 1 (2:30 · 5:00, 최대 2) — 쓰러지거나 그만두면 그때까지 · 처치하면 2 · 5:00 버팀은 시계 오차 1.5초", () => {
    expect([TRENCH_HOLD_SEC, TRENCH_HOLD_MAX]).toEqual([150, 2]);
    const h = (durationMs: number, o: Partial<TrenchResult> = {}) => trenchHoldSeals({ durationMs, died: false, killed: false, ...o });
    expect(h(149_999, { died: true })).toBe(0);
    expect(h(150_000, { died: true })).toBe(1);
    expect(h(290_000, { quit: true })).toBe(1);
    expect(h(298_600)).toBe(2);
    expect(h(300_000)).toBe(2);
    expect(h(60_000, { killed: true })).toBe(2);
  });
  it("초월 경험치: 야근 빌딩 분당 기준 (5분 = 130층 5개 몫), 연습 판 절반", () => {
    expect(trenchTExp(300_000, true)).toBe(Math.round(floorTExp(TRENCH_EQ_FLOOR) * 5));
    expect(trenchTExp(300_000, false)).toBe(Math.round((floorTExp(TRENCH_EQ_FLOOR) * 5) / 2));
    expect(trenchTExp(9e9, true)).toBe(trenchTExp(300_000, true));
  });
  it("판 안 「이대로면 이번 주 n위」", () => {
    const rows = [
      { score: 900, me: false },
      { score: 500, me: false },
      { score: 300, me: true },
    ];
    expect(trenchLiveRank(rows, { score: 300 }, { score: 0 })).toBe(3);
    expect(trenchLiveRank(rows, { score: 300 }, { score: 600 })).toBe(2);
    expect(trenchLiveRank(rows, { score: 300 }, { score: 1000 })).toBe(1);
    // 12/6 처치한 판은 피해와 상관없이 처치 못 한 판보다 위 · 처치끼리는 처치 시간 짧은 순
    const kRows = [
      { score: 2_000_000, killMs: 200_000, me: false },
      { score: 5_000_000, me: false },
      { score: 1_500_000, killMs: 90_000, me: false },
    ];
    expect(trenchLiveRank(kRows, null, { score: 4_000_000 })).toBe(4);
    expect(trenchLiveRank(kRows, null, { score: 1_000_000, killMs: 250_000 })).toBe(3);
    expect(trenchLiveRank(kRows, null, { score: 1_000_000, killMs: 100_000 })).toBe(2);
    expect(trenchLiveRank(kRows, null, { score: 1_000_000, killMs: 60_000 })).toBe(1);
    // 이번 주 내 기록(처치)이 이번 판(처치 못 함)보다 좋으면 그 기록으로
    expect(trenchLiveRank(kRows, { score: 1_000_000, killMs: 100_000 }, { score: 4_500_000 })).toBe(2);
  });
});

describe("판 끝 검증", () => {
  const dm = 50_000;
  const ok = (damage: number, durationMs = 300_000): TrenchResult => ({ damage, durationMs, killed: false, died: false, kills: { ds_wait_ghost: 30 } });
  it("정상 판은 통과", () => {
    expect(checkTrenchFinish(ok(1_000_000), { ageMs: 310_000, dm, hp: 5_000_000 })).toEqual({ ok: true });
  });
  it("피해 상한(dealCap × 3 × 판 시간)을 넘으면 · 판이 5분을 넘거나 서버 시계보다 길면 · 처치인데 피해가 모자라면 · 처치 수가 너무 많으면 거절", () => {
    expect(checkTrenchFinish(ok(trenchDamageCap(dm, 300_000) + 1), { ageMs: 310_000, dm, hp: 1e12 }).ok).toBe(false);
    expect(checkTrenchFinish(ok(10, 360_000), { ageMs: 400_000, dm, hp: 1e9 }).ok).toBe(false);
    expect(checkTrenchFinish(ok(10, 300_000), { ageMs: 200_000, dm, hp: 1e9 }).ok).toBe(false);
    expect(checkTrenchFinish({ ...ok(10), killed: true }, { ageMs: 310_000, dm, hp: 1e6 }).ok).toBe(false);
    expect(checkTrenchFinish({ ...ok(10), kills: { ds_wait_ghost: 999 } }, { ageMs: 310_000, dm, hp: 1e6 }).ok).toBe(false);
    expect(checkTrenchFinish({ ...ok(10), kills: { prod_dragon: 1 } }, { ageMs: 310_000, dm, hp: 1e6 }).ok).toBe(false);
    expect(checkTrenchFinish({ ...ok(Number.NaN) }, { ageMs: 310_000, dm, hp: 1e6 }).ok).toBe(false);
  });
});

/** ★star 캐릭터 · 이름 있는 계정 */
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
/** 결재권자 판 결과 (서버로 보내는 모양 — floors 0 · floorMs []) */
const run = (damage: number, o: Partial<TrenchResult> = {}): ShipResult & { damage: number; killed: boolean } => ({ floors: 0, floorMs: [], durationMs: 300_000, kills: { ds_wait_ghost: 24, ds_ot_paper: 1 }, died: false, damage, killed: false, ...o } as ShipResult & { damage: number; killed: boolean });

describe("서비스: ★67 · 주 3판 · 상자·인장 저장 · 주간 레이스", () => {
  it("★50(초월 전)은 403, 초월(★51+)은 들어가고 보스 체력·순위 칸·5분 판을 받는다", async () => {
    const low = await player("kyullow", 50);
    await expect(startDeep(low, "boss")).rejects.toMatchObject({ status: 403 });
    const id = await player("kyulhi", 67);
    const s = await startDeep(id, "boss", Date.parse("2026-12-08T03:00:00Z"));
    expect(s.timeLimitSec).toBe(300);
    expect(s.trench?.hp).toBe(TRENCH_HP);
    expect(s.trench?.top).toEqual([]);
    expect((await deepStatus(id)).zones.find((z) => z.id === "boss")).toMatchObject({ unlocked: true, open: true });
  });

  it("상자: 진주·인장이 캐릭터 저장 칸에, 주간 레이스 기록 · 다음 판 보스 체력도 5,000만 그대로", async () => {
    const a = await player("kyula", 68);
    const b = await player("kyulb", 69);
    await devDeep(a, { kit: true });
    await devDeep(b, { kit: true });
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(a, "boss", t0);
    const dmgA = 12_000_000;
    // 피해 1,200만 → 상자 200만·500만·1,000만 (진주 15) · 5:00 버팀 인장 2 (12/6 인장은 버틴 시간으로만)
    const { res } = (await finishDeep(a, s.ticket, run(dmgA), "ip", t0 + 305_000)) as unknown as { res: TrenchFinishResponse };
    expect(res.trench.boxes).toEqual([2_000_000, 5_000_000, 10_000_000]);
    expect(res.reward.pearls).toBe(15);
    expect(res.trench.seals).toBe(2);
    expect(res.trench.race).toMatchObject({ best: dmgA, rank: 1, improved: true });
    expect(res.seals).toBe(2);
    const c = await getRpgStore().get(a);
    expect(c.dp?.pr).toBe(15);
    expect(c.dp?.sl).toBe(2);
    expect(c.dp?.mb).toEqual(expect.arrayContaining(["ds_wait_ghost"]));
    expect(c.dp?.mb).not.toContain("ds_kyul");
    // 다른 사람의 다음 판: 보스 체력은 1위 기록과 상관없이 5,000만, 순위 칸에 a
    const s2 = await startDeep(b, "boss", t0 + 3_600_000);
    expect(s2.trench!.hp).toBe(TRENCH_HP);
    expect(s2.trench!.top.map((r) => r.name)).toEqual(["kyula"]);
    expect(s2.trench!.top.length).toBeLessThanOrEqual(TRENCH_TOP_N);
    // b가 처치 (상자 다섯 개 다: 진주 30 · 처치 인장 2)
    const hp2 = s2.trench!.hp;
    const { res: r2 } = (await finishDeep(b, s2.ticket, run(hp2, { killed: true }), "ip", t0 + 3_600_000 + 305_000)) as unknown as { res: TrenchFinishResponse };
    expect(r2.trench).toMatchObject({ boxes: TRENCH_BOXES.map((x) => x.dmg), seals: 2, killed: true, pct: 100 });
    expect(r2.reward.pearls).toBe(30);
    expect((await getRpgStore().get(b)).dp?.mb).toContain("ds_kyul");
    const board = await getDeepRace().board("trench", kstWeek(t0), 5, null);
    expect(board.rows.map((r) => r.name)).toEqual(["kyulb", "kyula"]);
    // 12/6 판 수 제한 없음 (다른 작업) — 몇 판을 더 해도 보상 판, 주간 레이스는 그 주 가장 높은 한 판
    for (let i = 1; i < 4; i++) {
      const at = t0 + i * 7_200_000;
      const si = await startDeep(a, "boss", at);
      expect(si.reward).toBe(true);
      const { res: ri } = (await finishDeep(a, si.ticket, run(3_000_000), "ip", at + 305_000)) as unknown as { res: TrenchFinishResponse };
      expect(ri.trench.race).toMatchObject({ best: dmgA, improved: false });
      expect(ri.trench.boxes).toEqual([2_000_000]);
    }
    // 주간 레이스는 그 주 가장 높은 한 판 (합산 아님)
    expect((await getDeepRace().board("trench", kstWeek(t0), 5, a)).mine?.value).toBe(dmgA);
  });

  it("잠수 장비: 끝난 판 15% + 처치 15% (판당 최대 2개, 피해·버틴 시간과 상관없이) — 가방에 들고 결과 drops에 실린다 · 시작 직후 그만둔 판은 없음", async () => {
    const id = await player("kyulgear", 70);
    await devDeep(id, { kit: true });
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    let got = 0;
    let runs2 = 0;
    for (let i = 0; i < 60; i++) {
      const at = t0 + i * 3_600_000;
      const si = await startDeep(id, "boss", at);
      // 0: 30초에 그만둠 (없음) · 1: 150만에 쓰러짐 (15%) · 2: 1,200만 버팀 (15%)
      const k = i % 3;
      const r0 = k === 0 ? run(100_000, { quit: true, durationMs: 30_000 }) : k === 1 ? run(1_500_000, { died: true, durationMs: 200_000 }) : run(12_000_000);
      const { res } = (await finishDeep(id, si.ticket, r0, "ip", at + 305_000)) as unknown as { res: TrenchFinishResponse };
      const gearDrops = res.reward.drops.filter((d) => d.kind === "set" && itemOfSpec(d.id, 0)?.s === DEEP_SET_INDEX);
      expect(res.trench.gear).toBe(gearDrops.length);
      expect(res.trench.gear).toBeLessThanOrEqual(2);
      if (k === 0) expect(res.trench.gear).toBe(0);
      got += res.trench.gear;
      if (res.trench.gear === 2) runs2++;
    }
    // 40판 × 15% ≈ 6개 — 하나도 없으면 연결이 끊긴 것
    expect(got).toBeGreaterThan(0);
    expect(got).toBeLessThan(25);
    expect(runs2).toBeLessThan(6);
  });

  it("슬롯 각인 「심해 진주 획득」이 상자 진주에 곱해진다 (무기 심연 6%)", async () => {
    const id = await player("kyulegp", 70);
    await devDeep(id, { kit: true, eg: { weapon: "pearl3" } });
    forgetEgLife(id);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s = await startDeep(id, "boss", t0);
    // 1,200만 → 상자 진주 15 → ×1.06
    const { res } = (await finishDeep(id, s.ticket, run(12_000_000), "ip", t0 + 305_000)) as unknown as { res: TrenchFinishResponse };
    expect(res.reward.pearls).toBe(Math.round(15 * 1.06));
  });

  it("거짓 피해(피해 상한 넘음)는 422, 진주·레이스 없음 · 쓰러져도 그때까지 피해량 기록", async () => {
    const id = await player("kyulcheat", 70);
    const dm = await dmOf(id);
    const t0 = Date.parse("2026-12-09T03:00:00Z");
    const s = await startDeep(id, "boss", t0);
    await expect(finishDeep(id, s.ticket, run(Math.ceil(trenchDamageCap(dm, 60_000)) + 10, { durationMs: 60_000 }), "ip", t0 + 70_000)).rejects.toMatchObject({ status: 422 });
    expect((await getRpgStore().get(id)).dp?.pr ?? 0).toBe(0);
    expect(await getDeepRace().board("trench", kstWeek(t0), 5, id)).toMatchObject({ mine: null });
    const s2 = await startDeep(id, "boss", t0 + 3_600_000);
    // ★67 현실 캐릭터가 5분 안에 넣는 만큼 (약 300만) — 상자 하나
    const dmg = Math.min(3_000_000, Math.floor(trenchDamageCap(dm, 120_000)));
    const { res } = (await finishDeep(id, s2.ticket, run(dmg, { died: true, durationMs: 120_000 }), "ip", t0 + 3_600_000 + 130_000)) as unknown as { res: TrenchFinishResponse };
    expect(res.trench.damage).toBe(dmg);
    expect(res.trench.boxes).toEqual(dmg >= 2_000_000 ? [2_000_000] : []);
    expect(res.trench.race?.best).toBe(dmg);
  });
});

describe("주간 레이스 「결재권자 피해량」: 처치한 사람이 늘 위 · 처치끼리는 처치 시간 · 나머지는 피해 (12/6 운영자)", () => {
  const W = "20261207";
  const t0 = Date.parse("2026-12-08T03:00:00Z");
  it("비교: 처치 > 못 함 (피해와 상관없이) · 처치끼리 처치 시간 짧은 순 · 못 한 판끼리 피해 순", () => {
    const rows: TrenchRankRec[] = [
      { score: 9_000_000 },
      { score: 1_700_000, killMs: 240_000 },
      { score: 4_200_000, killMs: 100_000 },
      { score: 3_000_000 },
      { score: 2_000_000, killMs: 100_500 },
    ];
    expect([...rows].sort(trenchRankCmp).map((r) => [r.score, r.killMs])).toEqual([
      [4_200_000, 100_000],
      [2_000_000, 100_500],
      [1_700_000, 240_000],
      [9_000_000, undefined],
      [3_000_000, undefined],
    ]);
    expect(trenchRankCmp({ score: 5 }, { score: 5 })).toBe(0);
    expect(trenchBetterOf({ score: 5 }, { score: 5, killMs: 1 })).toEqual({ score: 5, killMs: 1 });
    expect(trenchBetterOf({ score: 5, killMs: 100 }, { score: 9_000_000 })).toEqual({ score: 5, killMs: 100 });
  });
  it("저장 점수: 처치 판은 10억 + (자리 − 처치 시간) — 어떤 피해보다 크고 짧을수록 크다 · 옛 모양(처치 판인데 점수 = 피해)·새 모양·못 한 판 모두 풀어 읽는다", () => {
    expect(trenchRaceValue(4_000_000, 90_000)).toBe(TRENCH_KILL_BASE + TRENCH_KILL_SPAN_MS - 90_000);
    expect(trenchRaceValue(1, 90_000)).toBeGreaterThan(trenchRaceValue(1, 91_000));
    expect(trenchRaceValue(1, 299_999)).toBeGreaterThan(trenchRaceValue(TRENCH_HP * 10));
    expect(trenchRaceValue(5_000_000)).toBe(5_000_000);
    // 처치 못 한 판 피해는 밑값 아래로 자른다 (개발 도우미가 큰 피해를 넣어도 처치 판으로 읽히지 않게)
    expect(trenchRaceValue(5e9)).toBe(TRENCH_KILL_BASE - 1);
    // 새 모양 (+ 소수부)
    expect(trenchRaceDecode(trenchRaceValue(3_808_000, 72_000) + 0.83, 72_000, 3_808_000)).toEqual({ score: 3_808_000, killMs: 72_000 });
    // 새 모양인데 HASH가 비었으면: 처치 시간은 점수에서, 피해는 1 (0점 줄 거르기에 빠지지 않게)
    expect(trenchRaceDecode(trenchRaceValue(3_808_000, 72_000) + 0.5)).toEqual({ score: 1, killMs: 72_000 });
    // 옛 모양: 점수 = 피해, 처치 시간만 :kill에
    expect(trenchRaceDecode(3_808_000.77, 95_000)).toEqual({ score: 3_808_000, killMs: 95_000 });
    // 처치 못 한 판
    expect(trenchRaceDecode(2_500_000.4)).toEqual({ score: 2_500_000 });
    // 옛 모양·새 모양·못 한 판이 섞여도 비교는 같다
    const mixed = [trenchRaceDecode(9_000_000.1), trenchRaceDecode(3_808_000.77, 95_000), trenchRaceDecode(trenchRaceValue(2_000_000, 120_000) + 0.2, 120_000, 2_000_000), trenchRaceDecode(trenchRaceValue(2_000_000, 80_000) + 0.2, 80_000, 2_000_000)];
    expect(mixed.sort(trenchRankCmp).map((r) => r.killMs ?? r.score)).toEqual([80_000, 95_000, 120_000, 9_000_000]);
  });
  it("저장소: 처치한 사람이 피해가 작아도 위 · 처치끼리 처치 시간 · 기록은 더 좋을 때만 바뀐다 · 깊이 레이스는 그대로", async () => {
    const { MemoryDeepRace } = await import("./race");
    const s = new MemoryDeepRace();
    await s.put("trench", W, "a", 3_808_000, t0, 95_000);
    await s.put("trench", W, "b", 3_808_000, t0 + 1000, 72_000);
    await s.put("trench", W, "c", 3_808_000, t0 - 1000);
    // 체력이 낮은 주에 처치한 d (피해 170만)도, 처치 못 한 큰 피해 e(420만)보다 위
    await s.put("trench", W, "d", 1_700_000, t0 + 2000, 250_000);
    await s.put("trench", W, "e", 4_200_000, t0 + 3000);
    const top = await s.top("trench", W, 5);
    expect(top.map((e) => [e.accountId, e.killMs])).toEqual([["b", 72_000], ["a", 95_000], ["d", 250_000], ["e", undefined], ["c", undefined]]);
    // 처치 못 한 판은 처치 기록을 바꾸지 못한다 (피해가 더 커도)
    expect((await s.put("trench", W, "d", 4_280_000, t0 + 4000)).improved).toBe(false);
    expect(await s.mine("trench", W, "d")).toEqual({ rank: 3, score: 1_700_000, killMs: 250_000 });
    // 처치 못 한 사람이 처치하면 바뀐다 · 더 느린 처치는 그대로 · 더 빠른 처치는 바뀐다
    expect(await s.put("trench", W, "e", 3_000_000, t0 + 5000, 200_000)).toMatchObject({ improved: true, killMs: 200_000, rank: 3 });
    expect((await s.put("trench", W, "a", 3_808_000, t0 + 5000, 120_000)).improved).toBe(false);
    const up = await s.put("trench", W, "a", 3_808_000, t0 + 6000, 60_000);
    expect(up).toMatchObject({ improved: true, killMs: 60_000, rank: 1 });
    expect((await s.mine("trench", W, "a"))?.killMs).toBe(60_000);
    // 처치 못 한 사람끼리는 피해 순
    await s.put("trench", W, "f", 3_900_000, t0 + 7000);
    expect((await s.top("trench", W, 7)).map((e) => e.accountId)).toEqual(["a", "b", "e", "d", "f", "c"]);
    // 판 시작 체력 기준은 위 줄 가장 큰 피해 (1위는 처치 시간 기준이라 피해가 가장 크지 않을 수 있다)
    expect(trenchLeadOf(await s.top("trench", W, 5))).toBe(3_900_000);
    // 처치 시간은 결재권자 판에만 (깊이 레이스는 같은 깊이면 먼저 낸 사람)
    await s.put("dive", W, "x", 500, t0);
    await s.put("dive", W, "y", 500, t0 + 1000);
    expect((await s.top("dive", W, 2)).map((e) => [e.accountId, e.killMs])).toEqual([["x", undefined], ["y", undefined]]);
  });
  it("판 끝: 처치한 판은 처치 시간이 레이스·결과에 실리고, 다음 판 순위 칸에도", async () => {
    const a = await player("kyulfast", 68);
    const b = await player("kyulslow", 68);
    // 처치할 만한 캐릭터 (피해 상한 검사를 넘게 — 시험용 전투 준비)
    await devDeep(a, { kit: true });
    await devDeep(b, { kit: true });
    const sa = await startDeep(a, "boss", t0);
    const sb = await startDeep(b, "boss", t0 + 1000);
    const hp = sa.trench!.hp;
    expect(sb.trench!.hp).toBe(hp);
    const { res: rb } = (await finishDeep(b, sb.ticket, run(hp, { killed: true, durationMs: 150_000 }), "ip", t0 + 160_000)) as unknown as { res: TrenchFinishResponse };
    const { res: ra } = (await finishDeep(a, sa.ticket, run(hp, { killed: true, durationMs: 80_000 }), "ip", t0 + 170_000)) as unknown as { res: TrenchFinishResponse };
    expect(rb.trench.race).toMatchObject({ killMs: 150_000 });
    expect(ra.trench.race).toMatchObject({ killMs: 80_000, rank: 1 });
    const s3 = await startDeep(b, "boss", t0 + 3_600_000);
    expect(s3.trench!.top.map((r) => [r.name, r.killMs])).toEqual([["kyulfast", 80_000], ["kyulslow", 150_000]]);
    expect(s3.trench!.mine).toMatchObject({ rank: 2, killMs: 150_000 });
  });
});

// 12/6 운영자 확정: 3단계(분노)만 보스 패턴 피해 −20% (야근 모드 ×1.5와 곱한다)
describe("결재권자 3단계 피해", () => {
  it("1·2단계 그대로, 3단계 ×0.8, 야근 모드와 곱", () => {
    expect(KYUL_RAGE_DMG_MUL).toBe(0.8);
    expect(kyulDmgMul(0, false)).toBe(1);
    expect(kyulDmgMul(1, false)).toBe(1);
    expect(kyulDmgMul(1, true)).toBe(KYUL_OT_MUL);
    expect(kyulDmgMul(2, false)).toBeCloseTo(0.8);
    expect(kyulDmgMul(2, true)).toBeCloseTo(KYUL_OT_MUL * 0.8);
  });
});

// 12/6 운영자 2차: 인사 발령 칸 · 결재 라인 빈칸 · 압박 면담 · 부하 수 · 패턴 자리 (판 전체에 고르게)
describe("결재권자 패턴 2차 (운영자 테스트 지적)", () => {
  /** 같은 씨앗이면 같은 값 (테스트용 굴림) */
  const seeded = (seed: number) => () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  // 판 크기: PC 1915×920 실측 (걷는 곳 x 12~436 · y 100~240) · 낮은 가로 폰 (y 100~170)
  const F = { x0: 12, x1: 436, y0: 100, y1: 240 };
  const LOW = { x0: 12, x1: 436, y0: 100, y1: 170 };
  it("부하: 한 번에·동시에 약 2배 (6 → 12) · 판 가장자리 사방에서, 캐릭터에서 90px 넘게", () => {
    expect(KYUL_GHOST_MAX).toBe(12);
    expect(KYUL_GHOSTS[0]).toBeGreaterThanOrEqual(KYUL_GHOST_MAX);
    const rng = seeded(7);
    const me = { x: 224, y: 170 };
    const pts = Array.from({ length: 400 }, () => kyulGhostSpot(F, me, rng));
    for (const q of pts) {
      expect(Math.hypot(q.x - me.x, q.y - me.y)).toBeGreaterThan(90);
      expect(q.x).toBeGreaterThanOrEqual(F.x0);
      expect(q.x).toBeLessThanOrEqual(F.x1);
      expect(q.y).toBeGreaterThanOrEqual(F.y0);
      expect(q.y).toBeLessThanOrEqual(F.y1);
    }
    // 네 방향 다 나온다 (왼쪽·오른쪽 가장자리 · 위·아래)
    expect(pts.some((q) => q.x < 30)).toBe(true);
    expect(pts.some((q) => q.x > 420)).toBe(true);
    expect(pts.some((q) => q.y > 225)).toBe(true);
    expect(pts.some((q) => q.y < 110)).toBe(true);
  });
  it("패턴 자리: 판 전체 무작위가 판 네 구역에 고르게 · 캐릭터 둘레는 정한 거리 안", () => {
    const rng = seeded(11);
    const quad = [0, 0, 0, 0];
    for (let i = 0; i < 2000; i++) {
      const q = kyulAnySpot(F, rng);
      quad[(q.x < 224 ? 0 : 1) + (q.y < 170 ? 0 : 2)]++;
    }
    for (const n of quad) expect(n).toBeGreaterThan(380);
    const me = { x: 224, y: 170 };
    for (let i = 0; i < 300; i++) {
      const q = kyulSpotNear(F, me, rng, 90, 220, 24, 22);
      expect(q.x).toBeGreaterThanOrEqual(F.x0 + 24);
      expect(q.y).toBeLessThanOrEqual(F.y1 - 22);
    }
    // 섞기: 0이면 늘 판 아무 데나, 1이면 늘 캐릭터 둘레
    const near = Array.from({ length: 200 }, () => kyulMixSpot(F, { x: 40, y: 120 }, rng, 1, 60));
    expect(near.every((q) => Math.hypot(q.x - 40, (q.y - 120) / 0.62) <= 60.5 || q.x >= F.x0)).toBe(true);
  });
  it("인사 발령: 칸은 예전(104×52) 절반 넓이 · 네 구역에 하나씩 · 서로 안 겹침 · 판 안", () => {
    expect(KYUL_TRANSFER_CELL.w * KYUL_TRANSFER_CELL.h).toBeLessThanOrEqual(104 * 52 * 0.55);
    expect(KYUL_TRANSFER_CELL.w * KYUL_TRANSFER_CELL.h).toBeGreaterThanOrEqual(104 * 52 * 0.45);
    const rng = seeded(3);
    for (const f of [F, LOW]) {
      for (let i = 0; i < 200; i++) {
        const cs = kyulTransferCells(f, rng);
        expect(cs).toHaveLength(4);
        const mx = (f.x0 + f.x1) / 2;
        const my = (f.y0 + f.y1) / 2;
        cs.forEach((c, k) => {
          expect(c.x).toBeGreaterThanOrEqual(f.x0);
          expect(c.x + c.w).toBeLessThanOrEqual(f.x1);
          expect(c.y).toBeGreaterThanOrEqual(f.y0);
          expect(c.y + c.h).toBeLessThanOrEqual(f.y1);
          // 영업 왼위 · 인사 오위 · 총무 왼아래 · 심해 파견 오아래
          expect(c.x + c.w / 2 < mx).toBe(k % 2 === 0);
          expect(c.y + c.h / 2 < my).toBe(k < 2);
        });
        for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) expect(cs[a].x < cs[b].x + cs[b].w && cs[b].x < cs[a].x + cs[a].w && cs[a].y < cs[b].y + cs[b].h && cs[b].y < cs[a].y + cs[a].h).toBe(false);
      }
    }
  });
  it("인사 발령: 안전 칸은 3초 안에 닿는 칸 중에서 (★67 이동 81px/초) · 판정은 칸 안만", () => {
    // 3초 동안 걸어서 가는 거리 (읽는 시간 0.6초 빼고)
    expect(KYUL_TRANSFER_REACH).toBeLessThanOrEqual(81 * (KYUL_TRANSFER_MS / 1000 - 0.6));
    const rng = seeded(5);
    for (let i = 0; i < 300; i++) {
      const cs = kyulTransferCells(F, rng);
      const me = kyulAnySpot(F, rng, 0, 0);
      const k = kyulTransferSafe(cs, me, rng);
      expect(kyulRectDist(cs[k], me)).toBeLessThanOrEqual(KYUL_TRANSFER_REACH);
    }
    // 어디에서도 안 닿으면 가장 가까운 칸
    const far = [
      { x: 0, y: 0, w: 10, h: 10 },
      { x: 900, y: 0, w: 10, h: 10 },
      { x: 0, y: 900, w: 10, h: 10 },
      { x: 900, y: 900, w: 10, h: 10 },
    ];
    expect(kyulTransferSafe(far, { x: 800, y: 850 }, rng)).toBe(3);
    // 화면에 보이는 칸이 닿는 거리 안에 있으면 그 칸만 (폰)
    const cs2 = kyulTransferCells(F, rng);
    for (let i = 0; i < 50; i++) expect(kyulTransferSafe(cs2, { x: 224, y: 170 }, rng, 400, (c) => c.x < 224)).toBeOneOf([0, 2]);
    const c = { x: 10, y: 10, w: 74, h: 37 };
    expect(kyulInCell(c, { x: 40, y: 30 })).toBe(true);
    expect(kyulInCell(c, { x: 90, y: 30 })).toBe(false);
    expect(kyulInCell(c, { x: 40, y: 50 })).toBe(true);
    expect(kyulInCell(c, { x: 40, y: 53 })).toBe(false);
  });
  // 거리: 초롱(224, 3) → 바닥 위 끝 97+14 · 아래 귀퉁이 hypot(212, 237) − 24 ≈ 294 (PC) · 낮은 판 hypot(212, 167) − 24 ≈ 246
  it("결재 라인: 빈칸 2~3개 · 바닥을 지나는 거리 안 · 서로 떨어짐 · 낮은 판도 2~3개", () => {
    const rng = seeded(9);
    const seen = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const hs = kyulLineHoles(rng, 111, 294);
      seen.add(hs.length);
      expect(hs.length).toBeGreaterThanOrEqual(2);
      expect(hs.length).toBeLessThanOrEqual(3);
      for (const h of hs) {
        expect(h).toBeGreaterThanOrEqual(111);
        expect(h).toBeLessThanOrEqual(294);
      }
      for (let k = 1; k < hs.length; k++) expect(hs[k] - hs[k - 1]).toBeGreaterThanOrEqual(KYUL_LINE_HOLE * 2);
    }
    expect([...seen].sort()).toEqual([2, 3]);
    // 판 자리 무작위
    expect(new Set(Array.from({ length: 30 }, () => kyulLineHoles(rng, 111, 330)[0])).size).toBeGreaterThan(10);
    expect(kyulLineHoles(rng, 111, 246).length).toBeGreaterThanOrEqual(2);
    // 아주 낮은 판(빈칸이 다 안 들어감)도 2개는 낸다
    expect(kyulLineHoles(rng, 111, 140).length).toBe(2);
    expect(kyulInHole([150], 160)).toBe(true);
    expect(kyulInHole([150], 175)).toBe(false);
  });
  it("압박 면담: 남는 원 96 → 64 · 다 좁힌 뒤 3초 움직임 · 움직이는 속도는 캐릭터(81px/초)가 따라갈 만큼", () => {
    expect(KYUL_PRESS_SAFE_R).toBeLessThan(96);
    expect(KYUL_PRESS_MS.hold - KYUL_PRESS_MS.close).toBeGreaterThanOrEqual(3000);
    expect(KYUL_PRESS_MOVE).toBeLessThanOrEqual(81 / 2);
  });
  it("바뀐 패턴 안내문 · 「처음 보는 기술」을 한 번 더 띄우는 열쇠", () => {
    expect(KYUL_PATS.press.how).toContain("원이 움직여요");
    expect(KYUL_PATS.transfer.how).toContain("초록 칸");
    expect(KYUL_PATS.line.how).toContain("빈칸");
    expect(kyulSeenKey("press")).toBe("kyul-press-v2");
    expect(kyulSeenKey("transfer")).toBe("kyul-transfer-v2");
    expect(kyulSeenKey("line")).toBe("kyul-line-v2");
    expect(kyulSeenKey("approve")).toBe("kyul-approve");
  });
});

// 12/6 운영자 확정: 상자 하나마다 20P (5개 100P) + 5:00까지 버티면 80P (처음 30P에서 올림) · 처치하면 상자 5개 + 처치 150P(처음 50P — 처치가 버티기보다 늘 많게) — 일반 사냥과 같은 적립 길
describe("결재권자 판 포인트", () => {
  it("규칙: 상자마다 20P · 버팀 80P · 처치 150P (처치면 버팀 대신)", () => {
    expect([TRENCH_BOX_POINTS, TRENCH_SURVIVE_POINTS, TRENCH_KILL_POINTS]).toEqual([20, 80, 150]);
    expect(TRENCH_BOXES.map((b) => b.points)).toEqual([20, 20, 20, 20, 20]);
    expect(trenchPoints(0, false, 0).total).toBe(0);
    expect(trenchPoints(0, false, 2)).toEqual({ boxes: 0, survive: 80, kill: 0, total: 80 });
    expect(trenchPoints(0, false, 1).total).toBe(40); // 2:30만 버티고 쓰러져도 40P (문턱 없음)
    expect(trenchPoints(2_400_000, false, 2).total).toBe(100);
    expect(trenchPoints(12_000_000, false, 0).total).toBe(60);
    expect(trenchPoints(36_000_000, false, 2).total).toBe(180);
    expect(trenchPoints(TRENCH_HP, true, 2)).toEqual({ boxes: 100, survive: 80, kill: 150, total: 330 });
    
    expect(trenchPoints(TRENCH_HP, true, 2).total).toBeGreaterThan(trenchPoints(36_000_000, false, 2).total);
    // 버팀: 쓰러지지도·그만두지도·처치하지도 않고 5:00
    expect(trenchSurvived({ durationMs: 300_000, died: false, killed: false })).toBe(true);
    expect(trenchSurvived({ durationMs: 298_600, died: false, killed: false })).toBe(true);
    expect(trenchSurvived({ durationMs: 250_000, died: false, killed: false })).toBe(false);
    expect(trenchSurvived({ durationMs: 300_000, died: true, killed: false })).toBe(false);
    expect(trenchSurvived({ durationMs: 300_000, died: false, quit: true, killed: false })).toBe(false);
  });
  it("서버: 상자 + 버틴 2:30 구간마다 40P + 처치 150P · 쓰러져도 버틴 구간까지 · 결과에 나눔", async () => {
    const id = await player("kyulpts", 67);
    await devDeep(id, { kit: true });
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    const s1 = await startDeep(id, "boss", t0);
    const { res: r1 } = (await finishDeep(id, s1.ticket, run(2_400_000), "ip", t0 + 305_000)) as unknown as { res: TrenchFinishResponse };
    expect(r1.reward.pointsRaw).toBe(100);
    expect(r1.reward.points).toBeGreaterThan(0);
    expect(r1.trench.pts).toEqual({ boxes: 20, survive: 80, kill: 0 });
    const t1 = t0 + 3_600_000;
    const s2 = await startDeep(id, "boss", t1);
    const { res: r2 } = (await finishDeep(id, s2.ticket, run(6_000_000, { died: true, durationMs: 200_000 }), "ip", t1 + 205_000)) as unknown as { res: TrenchFinishResponse };
    // 3:20에 쓰러짐: 상자 2개 40P + 2:30 한 구간 40P
    expect(r2.reward.pointsRaw).toBe(80);
    expect(r2.trench.pts.survive).toBe(40);
    const t2 = t1 + 3_600_000;
    const s3 = await startDeep(id, "boss", t2);
    const { res: r3 } = (await finishDeep(id, s3.ticket, run(s3.trench!.hp, { killed: true, durationMs: 280_000 }), "ip", t2 + 285_000)) as unknown as { res: TrenchFinishResponse };
    expect(r3.reward.pointsRaw).toBe(330);
    expect(r3.trench.pts).toEqual({ boxes: 100, survive: 80, kill: 150 });
  });
});

describe("12/8 소각 칭호 「공격력 +%」: 심해 네 곳 판 시작 titleAtk · 최대 피해 검사 · 몬스터 세기", () => {
  const wear = async (id: string, title: "t_burn1m" | null) => {
    await getAccounts().setTitle(id, title);
    // 12/9 능력은 능력 칭호 칸 기준
    await getAccounts().setPerkTitle(id, title);
    forgetTitles(id);
  };
  it("판 시작 응답 titleAtk · 티켓 dm(최대 피해 검사)도 같은 배율 · 내 세기(공격 비)에 칭호 공격력 포함", async () => {
    const plain = await player("ttlplain", 67);
    const fire = await player("ttlfire", 67);
    await wear(fire, "t_burn1m");
    const dm = await dmOf(plain);
    expect(await dmOf(fire)).toBe(dm);
    const t0 = Date.parse("2026-12-08T03:00:00Z");
    for (const [i, z] of (["ship", "maze", "dive", "boss"] as const).entries()) {
      const a = await startDeep(plain, z, t0 + i * 60_000);
      const b = await startDeep(fire, z, t0 + i * 60_000);
      expect(a.titleAtk).toBeUndefined();
      expect(b.titleAtk).toBe(0.2);
      expect(a.dm).toBe(Math.ceil(dm));
      expect(b.dm).toBe(Math.ceil(dm * 1.2));
      expect(b.pw.d).toBeCloseTo(a.pw.d * 1.2, 2);
      expect(b.pw.e).toBe(a.pw.e);
    }
    const c = await getRpgStore().get(fire);
    expect(deepPower(c, c.level, 0.2).d).toBeCloseTo(deepPower(c).d * 1.2, 2);
  });

  it("결재권자 피해 검증: 칭호 없는 상한을 넘어도 칭호 배율 안이면 통과 · 그 위는 422", async () => {
    const plain = await player("ttlbossa", 67);
    const fire = await player("ttlbossb", 67);
    await wear(fire, "t_burn1m");
    const dm = await dmOf(fire);
    const t0 = Date.parse("2026-12-09T03:00:00Z");
    const over = Math.ceil(trenchDamageCap(dm, 60_000) * 1.1);
    const sa = await startDeep(plain, "boss", t0);
    await expect(finishDeep(plain, sa.ticket, run(over, { durationMs: 60_000, died: true }), "ip", t0 + 70_000)).rejects.toMatchObject({ status: 422 });
    const sb = await startDeep(fire, "boss", t0);
    const { res } = (await finishDeep(fire, sb.ticket, run(over, { durationMs: 60_000, died: true }), "ip", t0 + 70_000)) as unknown as { res: TrenchFinishResponse };
    expect(res.trench.damage).toBe(over);
    const sc = await startDeep(fire, "boss", t0 + 3_600_000);
    const tooMuch = Math.ceil(trenchDamageCap(dm * 1.2, 60_000) * 1.01);
    await expect(finishDeep(fire, sc.ticket, run(tooMuch, { durationMs: 60_000, died: true }), "ip", t0 + 3_600_000 + 70_000)).rejects.toMatchObject({ status: 422 });
  });
});
