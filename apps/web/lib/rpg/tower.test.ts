import { describe, expect, it } from "vitest";
import { MONSTERS, type MonsterId } from "./catalog";
import { monsterStats } from "./formulas";
import { tCurveV1toV2 } from "./endgame";
import { huntSpawnable } from "./plan";
import { signTicket, verifyTicket } from "./ticket";
import {
  climbTime,
  checkTowerStart,
  CURSES,
  cursesAt,
  evalTower, towerClean,
  floorMinSec,
  floorTExp,
  isBossFloor,
  TOWER_CHESTS_PER_DAY,
  towerFloorPoints,
  towerFloorPointsText,
  towerFloorsPoints,
  towerFitFloor,
  towerPointFrom,
  towerRunPoints,
  TOWER_POWER,
  TOWER_STEEP_FROM,
  TOWER_TAUNTS,
  TOWER_WAVE_GAP_SEC,
  towerHpMul,
  towerChestDrops,
  towerCheckpoints,
  towerCurseFx,
  towerFloorSec,
  towerOfScore,
  towerPlan,
  towerScale,
  towerArrival,
  towerReachedLabel,
  TOWER_EPOCH,
  towerScore,
  towerSettle,
  towerTaunt,
  TOWER_THEMES,
  towerBlock,
  towerZone,
  type TowerState,
  isCheckpoint,
  isChestFloor,
  TOWER_CHECKPOINT_EVERY,
  TOWER_CHEST_FROM,
  TOWER_LOW_CHECKPOINTS,
  TOWER_SUPER_START,
  checkpointsUpTo,
  nextCheckpoint,
  TOWER_EASY_ATK,
  TOWER_EASY_HP,
} from "./tower";
// 11/19 상자 층 경계는 상수에서 (경계가 바뀌어도 그대로 통과하게)
const floorsOf = (start: number, n: number) => Array.from({ length: n }, (_, i) => start + i);
const chestsIn = (start: number, n: number) => floorsOf(start, n).filter(isChestFloor);
/** f층 이상에서 처음 고를 수 있는 시작 층 (체크포인트) */
const cpFrom = (f: number) => (isCheckpoint(f) ? f : nextCheckpoint(f));
// 11/19 엘리베이터: 1층 다음은 51층(CP_MID)·101층(CP_HIGH), 그 위로 TOWER_CHECKPOINT_EVERY층마다
const [, CP_MID, CP_HIGH] = TOWER_LOW_CHECKPOINTS;

import { MemoryTowerStore } from "./towerStore";
import type { HuntResult } from "./types";

// 11/15 야근 빌딩 (lib/rpg/tower): 층 배율·저주, 체크포인트, 층 계획·결과 검증, 층 EXP·4층 = 1판, 상자 하루 한도, 기록·랭킹 점수, 서버 최초·꼭대기 층

const base: TowerState = {
  tRuns: 0,
  tBank: 0,
  tFl: 0,
  tChest: 0,
  fBest: 0,
  fBestMs: 0,
  fWkBest: 0,
  fWkMs: 0,
};
const DAY = "20261116";
const WEEK = "20261116";

/** start층부터 floors층을 깬 결과 (계획 몬스터를 모두 잡음 + 지금 층에서 extra) */
function climb(
  seed: number,
  start: number,
  floors: number,
  extra: Partial<HuntResult> = {},
): HuntResult {
  const kills: Partial<Record<MonsterId, number>> = {};
  for (let i = 0; i < floors; i++)
    for (const w of towerPlan(seed, start + i, start))
      for (const m of w.monsters) kills[m] = (kills[m] ?? 0) + 1;
  return {
    game: "hunt",
    durationMs: floors * 45_000 + 5_000,
    kills,
    wavesCleared: 0,
    died: true,
    potionsUsed: {},
    floors,
    floorMs: floors * 45_000,
    ...extra,
  };
}

describe("층 배율·테마·저주", () => {
  it("11/19 레이스형 곡선: 1층 ×0.7, 100층까지 체력 ×1.018·공격 ×1.008·방어 ×1.01, 그 위로 체력 ×1.075·공격 ×1.12·방어 ×1.023 (기본 세기 하나)", () => {
    // 11/19 1~100층 체력은 TOWER_EASY_HP배 (실제 게임 재현으로 낮춤), 100→130층에서 1배로
    const e = TOWER_EASY_HP;
    expect(towerScale(1)).toMatchObject({ hp: 0.7 * e, atk: 0.7 * TOWER_EASY_ATK, def: 1 });
    expect(towerScale(10).hp).toBeCloseTo(0.7 * 1.018 ** 9 * e);
    expect(towerScale(10).atk).toBeCloseTo(0.7 * 1.008 ** 9 * TOWER_EASY_ATK);
    expect(towerScale(10).def).toBeCloseTo(1.01 ** 9);
    expect(towerScale(100).hp).toBeCloseTo(0.7 * 1.018 ** 99 * e);
    expect(towerScale(110).hp).toBeCloseTo(0.7 * 1.018 ** 99 * 1.075 ** 10 * (e + ((1 - e) * 10) / 30));
    expect(towerScale(130).hp).toBeCloseTo(0.7 * 1.018 ** 99 * 1.075 ** 30);
    expect(towerScale(110).atk).toBeCloseTo(0.7 * 1.008 ** 99 * 1.12 ** 10 * (TOWER_EASY_ATK + ((1 - TOWER_EASY_ATK) * 10) / 30));
    expect(towerScale(110).def).toBeCloseTo(1.01 ** 99 * 1.023 ** 10);
    // 예전(×1.06^층) 1층·10층보다 약하고, 100층도 예전 25층 남짓
    expect(towerHpMul(1)).toBeLessThan(1.06);
    expect(towerHpMul(10)).toBeLessThan(1.06 ** 10);
    expect(towerHpMul(100)).toBeLessThan(1.06 ** 25);
    const at = (f: number) =>
      monsterStats("hr_chair", "hell", TOWER_POWER, towerScale(f)).maxHp;
    for (let f = 1; f < 140; f++) expect(at(f + 1)).toBeGreaterThan(at(f));
    // 100층 위 열 층은 100층 아래 열 층보다 훨씬 가파르다
    expect(towerHpMul(120) / towerHpMul(110)).toBeGreaterThan(1.5 * (towerHpMul(100) / towerHpMul(90)));
    expect(towerScale(120).atk / towerScale(110).atk).toBeGreaterThan(2.5 * (towerScale(100).atk / towerScale(90).atk));
    expect(
      monsterStats("hr_chair", "hell", TOWER_POWER, towerScale(20)).exp,
    ).toBe(monsterStats("hr_chair", "hell", TOWER_POWER).exp);
  });

  it("11/15 테마 순서는 판 시드로: 다섯 층씩 같은 테마, 바로 앞 블록과 겹치지 않고, 처음엔 안 나온 테마부터 (테마 수 × 5층이면 모두 한 번씩)", () => {
    const n = TOWER_THEMES.length;
    const orders = new Set<string>();
    for (let seed = 1; seed <= 200; seed++)
      for (const start of [1, CP_MID, CP_HIGH]) {
        const zones: string[] = [];
        for (let b = 0; b < n * 3; b++) {
          const f = start + b * 5;
          const at = towerBlock(seed, start, f);
          for (let k = 1; k < 5; k++) expect(towerBlock(seed, start, f + k).zone).toBe(at.zone);
          expect(towerBlock(seed, start, f + 4).pos).toBe(4);
          if (b > 0) expect(at.zone, `${seed}/${start} ${f}층`).not.toBe(zones[b - 1]);
          // 그 판에서 몇 번째로 왔나
          expect(at.visit).toBe(zones.filter((z) => z === at.zone).length);
          zones.push(at.zone);
        }
        expect(new Set(zones.slice(0, n)).size, `${seed}/${start}`).toBe(n);
        if (start === 1) orders.add(zones.slice(0, n).join());
      }
    // 판마다 순서가 다르다
    expect(orders.size).toBeGreaterThan(20);
    // 같은 판이면 같은 순서 (몇 층까지 물었는지와 상관없이)
    expect(towerZone(77, 1, 26).id).toBe(towerZone(77, 1, 26).id);
    expect(towerBlock(5, CP_MID, CP_MID + 29)).toEqual(towerBlock(5, CP_MID, CP_MID + 29));
  });

  it("11/15 서버·게임이 같은 계획: 층 계획의 몬스터는 그 판 그 층 테마 것만, 우두머리 층은 그 테마 우두머리 — 다 잡은 판은 시작 층과 상관없이 통과", () => {
    for (let seed = 1; seed <= 25; seed++)
      for (const start of [1, CP_MID, CP_HIGH]) {
        const kills: Partial<Record<MonsterId, number>> = {};
        for (let f = start; f < start + TOWER_THEMES.length * 5; f++) {
          const z = towerZone(seed, start, f);
          const ok = new Set<MonsterId>([...z.pool, z.boss, z.summon.id, ...(z.elite ? [z.elite] : []), ...(z.mid ? [z.mid] : [])]);
          const p = towerPlan(seed, f, start);
          for (const w of p) {
            for (const m of w.monsters) {
              expect(ok.has(m), `${seed}/${start} ${f}층 ${m} (${z.id})`).toBe(true);
              kills[m] = (kills[m] ?? 0) + 1;
            }
            for (const a of w.adds ?? []) expect(a.id.slice(0, 3), `${z.id} adds ${a.id}`).toBe([...ok][0].slice(0, 3));
          }
          if (isBossFloor(f)) expect(p.at(-1)!.monsters[0]).toBe(z.boss);
        }
        const floors = TOWER_THEMES.length * 5;
        const r: HuntResult = { game: "hunt", durationMs: floors * 45_000 + 5_000, kills, wavesCleared: 0, died: true, potionsUsed: {}, floors, floorMs: floors * 45_000 };
        const v = evalTower({ seed, level: 50, start }, r, r.durationMs + 1000, { lax: true });
        expect(v.ok, `${seed}/${start}`).toBe(true);
        // 다른 판 시드의 티켓으로는 (테마 순서가 달라서) 대개 맞지 않는다
        const k = Object.keys(kills)[0] as MonsterId;
        expect(towerClean(evalTower({ seed, level: 50, start }, { ...r, kills: { ...kills, [k]: kills[k]! - 1 } }, r.durationMs + 1000, { lax: true }))).toBe(false);
      }
  });

  it("11/19 저주는 층대마다 쌓인다: 30 물약 절반 · 60 금지 · 80 이동 · 100 회복 절반 · 220 공격 속도 · 280 시간 −20% · 320 정예 섞임 (12/11 완화 곡선으로 옮김)", () => {
    expect(cursesAt(29)).toEqual([]);
    expect(cursesAt(30)).toEqual(["potion_half"]);
    expect(cursesAt(99)).toEqual(["potion_half", "no_potion", "mon_move"]);
    expect(cursesAt(100)).toEqual(["potion_half", "no_potion", "heal_half", "mon_move"]);
    expect(cursesAt(320)).toEqual([
      "potion_half",
      "no_potion",
      "heal_half",
      "mon_move",
      "mon_atk",
      "time_20",
      "elite_mix",
    ]);
    // 안내 창(components/overlay/GuideDialog)에 「30층부터 저주」「100층부터 빠르게」가 숫자로 적혀 있다 — 바꾸면 거기도
    expect(CURSES[0].from).toBe(30);
    expect(TOWER_STEEP_FROM).toBe(100);
    expect(towerCurseFx(1)).toEqual({
      potionMul: 1,
      potions: true,
      healMul: 1,
      timeMul: 1,
      revive: false,
      monMove: 1,
      monAtk: 1,
      eliteMix: false,
    });
    expect(towerCurseFx(85)).toMatchObject({
      potionMul: 0.5,
      potions: false,
      healMul: 1,
      monMove: 1.2,
      monAtk: 1,
    });
    expect(towerCurseFx(100).healMul).toBe(0.5);
    expect(towerCurseFx(219).monAtk).toBe(1);
    expect(towerCurseFx(225).monAtk).toBe(1.2);
    expect(towerScale(85).speed).toBe(1.2);
    expect(towerScale(45).speed).toBe(1);
    // 층 시간 60초 · 우두머리 층 90초, 280층부터 −20%
    expect(towerFloorSec(279)).toBe(60);
    expect(towerFloorSec(280)).toBe(72);
    expect(towerFloorSec(281)).toBe(48);
    expect(towerCurseFx(319).eliteMix).toBe(false);
    expect(towerCurseFx(320).eliteMix).toBe(true);
  });
});

describe("층 계획", () => {
  it("시드·층마다 같고, 5층마다 우두머리 층 (마지막 웨이브 맨 앞 = 그 테마 우두머리)", () => {
    expect(towerPlan(77, 3, 1)).toEqual(towerPlan(77, 3, 1));
    expect(towerPlan(77, 3, 1)).not.toEqual(towerPlan(77, 4, 1));
    expect(isBossFloor(5) && isBossFloor(10) && !isBossFloor(11)).toBe(true);
    const boss = towerPlan(77, 15, 1);
    expect(boss.at(-1)!.boss).toBe(true);
    expect(boss.at(-1)!.monsters[0]).toBe(towerZone(77, 1, 15).boss);
    expect(towerPlan(77, 14, 1).some((w) => w.boss)).toBe(false);
    // 11/19 둘째 웨이브 3초 + 엘리베이터 2초
    expect(floorMinSec(towerPlan(77, 2, 1))).toBe(TOWER_WAVE_GAP_SEC + 2);
    expect(towerPlan(77, 2, 1)[1].earliestSec).toBe(3);
  });

  it("「임원 순시」(320층)부터 우두머리 웨이브 빼고 웨이브마다 정예", () => {
    for (const f of [321, 322, 323, 324])
      for (const w of towerPlan(9, f, 321)) expect(w.elite).toBeDefined();
    expect(towerPlan(9, 325, 321).at(-1)!.elite).toBeUndefined();
  });
});

describe("체크포인트·시작 검사", () => {
  it("11/19 1층 · 51층 · 101층, 그 위로 20층마다 — 바로 아래층까지 깨야 열린다 (50층을 깨면 51층, 슈퍼 계정은 101층까지)", () => {
    const E = TOWER_CHECKPOINT_EVERY;
    expect([CP_MID, CP_HIGH]).toEqual([51, 101]);
    expect(towerCheckpoints(0)).toEqual([1]);
    expect(towerCheckpoints(CP_MID - 2)).toEqual([1]);
    expect(towerCheckpoints(CP_MID - 1)).toEqual([1, CP_MID]);
    expect(towerCheckpoints(CP_HIGH - 2)).toEqual([1, CP_MID]);
    expect(towerCheckpoints(CP_HIGH - 1)).toEqual([1, CP_MID, CP_HIGH]);
    expect(towerCheckpoints(CP_HIGH + E - 2)).toEqual([1, CP_MID, CP_HIGH]);
    expect(towerCheckpoints(CP_HIGH + E - 1)).toEqual([1, CP_MID, CP_HIGH, CP_HIGH + E]);
    expect(towerCheckpoints(CP_HIGH + 2 * E + 3)).toEqual([1, CP_MID, CP_HIGH, CP_HIGH + E, CP_HIGH + 2 * E]);
    expect(towerCheckpoints(3, true).at(-1)).toBe(TOWER_SUPER_START);
    expect(towerCheckpoints(CP_HIGH + E, true)).toEqual(towerCheckpoints(CP_HIGH + E));
    // 예전 10층마다(11·21·31 …)는 이제 엘리베이터가 아니다
    for (const f of [11, 21, 31, 41, 61, 111, 131]) expect(isCheckpoint(f), `${f}층`).toBe(false);
    for (const f of [1, CP_MID, CP_HIGH, CP_HIGH + E, CP_HIGH + 5 * E]) expect(isCheckpoint(f), `${f}층`).toBe(true);
    expect([nextCheckpoint(1), nextCheckpoint(CP_MID - 1), nextCheckpoint(CP_MID), nextCheckpoint(CP_HIGH), nextCheckpoint(CP_HIGH + E - 1)]).toEqual([CP_MID, CP_MID, CP_HIGH, CP_HIGH + E, CP_HIGH + E]);
    expect(checkpointsUpTo(CP_HIGH + 2 * E)).toEqual([1, CP_MID, CP_HIGH, CP_HIGH + E, CP_HIGH + 2 * E]);
  });

  it("레벨 50 · 체크포인트 층만 · 최고 기록 위로는 못 간다", () => {
    const ok = { level: 50, start: 1, best: 0, sup: false };
    expect(checkTowerStart(ok)).toBeNull();
    expect(checkTowerStart({ ...ok, level: 49 })?.code).toBe("LEVEL_LOW");
    expect(checkTowerStart({ ...ok, start: 5 })?.code).toBe("INVALID_INPUT");
    // 예전 엘리베이터 층(11층)은 이제 체크포인트가 아니다
    expect(checkTowerStart({ ...ok, start: 11, best: 30 })?.code).toBe("INVALID_INPUT");
    expect(checkTowerStart({ ...ok, start: CP_MID, best: CP_MID - 2 })?.code).toBe(
      "TOWER_LOCKED",
    );
    expect(checkTowerStart({ ...ok, start: CP_MID, best: CP_MID - 1 })).toBeNull();
    expect(checkTowerStart({ ...ok, start: CP_HIGH, best: CP_HIGH - 2 })?.code).toBe("TOWER_LOCKED");
    expect(checkTowerStart({ ...ok, start: CP_HIGH, best: CP_HIGH + 3 })).toBeNull();
    const E = TOWER_CHECKPOINT_EVERY;
    expect(checkTowerStart({ ...ok, start: CP_HIGH + E, best: CP_HIGH + E - 2 })?.code).toBe("TOWER_LOCKED");
    expect(checkTowerStart({ ...ok, start: CP_HIGH + E, best: CP_HIGH + E - 1 })).toBeNull();
    // 슈퍼 계정은 기록 없이도 101층까지, 그 위는 기록대로
    expect(checkTowerStart({ ...ok, start: CP_MID, sup: true })).toBeNull();
    expect(checkTowerStart({ ...ok, start: TOWER_SUPER_START, sup: true })).toBeNull();
    expect(checkTowerStart({ ...ok, start: CP_HIGH + E, sup: true })?.code).toBe("TOWER_LOCKED");
  });
});

describe("결과 검증 (층마다)", () => {
  const t = { seed: 1234, level: 50, start: 1 };

  it("깬 층의 몬스터를 다 잡은 정직한 판은 통과 (쓰러져도)", () => {
    const r = climb(1234, 1, 6);
    const v = evalTower(t, r, r.durationMs + 1_000);
    expect(v).toEqual({
      ok: true,
      floors: 6,
      best: 6,
      floorMs: 270_000,
      kills: Object.values(r.kills).reduce((a, b) => a + (b ?? 0), 0),
      points: 6 * 8, // 11/20 1~50층은 층마다 8P
      // 11/16 의심 판이 아니면 몬스터 도감에 더할 처치 수
      mobs: r.kills,
    });
    // 지금 층에서 잡은 몬스터도 나올 수 있었던 만큼은 된다
    const cur = towerPlan(1234, 7, 1)[0].monsters[0];
    const more = {
      ...r,
      kills: { ...r.kills, [cur]: (r.kills[cur] ?? 0) + 1 },
    };
    expect(towerClean(evalTower(t, more, r.durationMs + 1_000))).toBe(true);
  });

  it("층을 부풀리거나, 몬스터를 덜 잡았거나, 너무 빨리 올랐으면 거절", () => {
    const r = climb(1234, 1, 6);
    expect(towerClean(evalTower(t, { ...r, floors: 7 }, r.durationMs + 1_000))).toBe(
      false,
    );
    const k = Object.keys(r.kills)[0] as MonsterId;
    expect(
      towerClean(evalTower(
        t,
        { ...r, kills: { ...r.kills, [k]: r.kills[k]! - 1 } },
        r.durationMs + 1_000,
      )),
    ).toBe(false);
    // 6층을 20초에 (11/19 층마다 최소 5초 = 둘째 웨이브 3초 + 엘리베이터 2초)
    const fast = { ...r, durationMs: 20_000, floorMs: 20_000 };
    expect(towerClean(evalTower(t, fast, 21_000))).toBe(false);
    // 기록 시간이 서버가 잰 시간보다 길다
    expect(towerClean(evalTower(t, r, r.durationMs - 10_000))).toBe(false);
    // 있을 수 없는 몬스터
    expect(
      towerClean(evalTower(
        t,
        { ...r, kills: { ...r.kills, exam_paper: 1 } },
        r.durationMs + 1_000,
      )),
    ).toBe(false);
  });

  it("처치 수 상한: 나올 수 있는 수 (분열·졸개 포함)를 넘으면 거절", () => {
    const r = climb(1234, 1, 2);
    const can = huntSpawnable(
      [...towerPlan(1234, 1, 1), ...towerPlan(1234, 2, 1), ...towerPlan(1234, 3, 1)],
      Infinity,
    );
    const id = Object.keys(can)[0] as MonsterId;
    expect(MONSTERS[id]).toBeDefined();
    expect(
      towerClean(evalTower(
        t,
        { ...r, kills: { ...r.kills, [id]: can[id]! + 1 } },
        r.durationMs + 1_000,
      )),
    ).toBe(false);
  });

  it("8초 미만 판은 보상 없이 (층은 못 깬다)", () => {
    expect(
      evalTower(
        t,
        { ...climb(1234, 1, 0), durationMs: 5_000, floorMs: 0 },
        6_000,
      ),
    ).toMatchObject({ ok: true, floors: 0, points: 0 });
    expect(
      // 11/19 층 최소 시간 5초보다 빠르게 한 층
      towerClean(evalTower(t, { ...climb(1234, 1, 1), durationMs: 3_000 }, 4_000)),
    ).toBe(false);
  });

  it("체크포인트에서 시작한 판은 그 층부터 센다", () => {
    const r = climb(55, CP_MID, 3);
    expect(
      evalTower({ seed: 55, level: 50, start: CP_MID }, r, r.durationMs + 1_000),
    ).toMatchObject({ ok: true, floors: 3, best: CP_MID + 2 });
    // 다른 시작 층의 계획으로는 맞지 않는다
    expect(
      towerClean(evalTower({ seed: 55, level: 50, start: 1 }, r, r.durationMs + 1_000)),
    ).toBe(false);
  });
});

describe("보상 정산 (층 EXP · 4층 = 1판 · 상자 하루 15개 · 기록)", () => {
  it("층 EXP ≈ 320 × (1 + 0.02 × 층), 11/19 1~100층은 1/4 · 101층부터 1/2", () => {
    expect([floorTExp(1), floorTExp(30), floorTExp(50), floorTExp(100), floorTExp(101), floorTExp(150)]).toEqual([82, 128, 160, 240, 483, 640]);
    // 낮은 층 4층 ≈ 지옥 한 판(100% 구간, 같이 1/4로 약 320)
    const four = floorTExp(1) + floorTExp(2) + floorTExp(3) + floorTExp(4);
    expect(four).toBeGreaterThan(310);
    expect(four).toBeLessThan(350);
  });

  it("깬 4층마다 초월 판 1판, 남은 층은 다음 판으로 이어진다 (쓰러져도 깬 만큼)", () => {
    const a = towerSettle(base, {
      day: DAY,
      week: WEEK,
      start: 1,
      floors: 6,
      floorMs: 300_000,
    });
    expect(a.runs).toBe(1);
    expect(a.patch).toMatchObject({ tRuns: 1, tFl: 2 });
    expect(a.tExp).toBe(
      [1, 2, 3, 4, 5, 6].reduce((n, f) => n + floorTExp(f), 0),
    );
    const b = towerSettle(
      { ...base, ...a.patch },
      { day: DAY, week: WEEK, start: 1, floors: 2, floorMs: 90_000 },
    );
    expect(b.runs).toBe(1);
    expect(b.patch).toMatchObject({ tRuns: 2, tFl: 0 });
  });

  it("11/15 하루 판 수 제한 없음: 많이 오른 날에도 층마다 100%", () => {
    const r = towerSettle({ ...base, tDay: DAY, tRuns: 19, tFl: 3 }, { day: DAY, week: WEEK, start: 1, floors: 2, floorMs: 60_000 });
    expect(r.tiers).toEqual(["full", "full"]);
    expect(r.tExp).toBe(floorTExp(1) + floorTExp(2));
    const late = towerSettle({ ...base, tDay: DAY, tRuns: 60 }, { day: DAY, week: WEEK, start: 1, floors: 4, floorMs: 60_000 });
    expect(late.tExp).toBe(floorTExp(1) + floorTExp(2) + floorTExp(3) + floorTExp(4));
  });

  it("11/15 우두머리 상자는 하루 개수 제한 없음 — 많이 연 날에도 우두머리 층마다 열린다 (11/19 상자는 50층부터)", () => {
    // 상자가 열리기 전 엘리베이터에서 시작해 상자 층을 몇 개 넘긴다
    const s0 = checkpointsUpTo(TOWER_CHEST_FROM - 1).at(-1)!;
    const n0 = TOWER_CHEST_FROM - s0 + 2 * TOWER_CHECKPOINT_EVERY;
    const want = chestsIn(s0, n0);
    expect(want.length).toBeGreaterThanOrEqual(2);
    const r = towerSettle(
      { ...base, tDay: DAY, tChest: 13 },
      { day: DAY, week: WEEK, start: s0, floors: n0, floorMs: 900_000 },
    );
    expect(r.chests).toEqual(want);
    expect(r.emptyChests).toBe(0);
    expect(r.patch.tChest).toBe(13 + want.length);
    expect(TOWER_CHESTS_PER_DAY).toBe(Infinity);
    const s1 = cpFrom(TOWER_CHEST_FROM);
    const next = towerSettle(
      { ...base, ...r.patch },
      { day: "20261117", week: WEEK, start: s1, floors: 5, floorMs: 200_000 },
    );
    expect(next.chests).toEqual(chestsIn(s1, 5));
    expect(next.chests.length).toBeGreaterThan(0);
    // TOWER_CHEST_FROM층 아래 우두머리 층은 상자가 없다
    expect(towerSettle({ ...base, tDay: DAY }, { day: DAY, week: WEEK, start: 1, floors: TOWER_CHEST_FROM - 1, floorMs: 900_000 }).chests).toEqual([]);
    // 상자 굴림은 층 시드로 정해진다 (게임 연출과 서버가 같다)
    expect(towerChestDrops(42, want[0], s0)).toEqual(towerChestDrops(42, want[0], s0));
  });

  it("최고 기록·이번 주 기록: 11/16 층이 오를 때만 (같은 층은 더 빨라도 그대로). 주가 바뀌면 이번 주는 0부터", () => {
    // 11/19 51층 엘리베이터에서 시작해 기록을 넘는다
    const B = CP_MID + 1;
    const s = {
      ...base,
      fBest: B,
      fBestMs: 500_000,
      fWk: WEEK,
      fWkBest: B,
      fWkMs: 500_000,
    };
    const same = towerSettle(s, {
      day: DAY,
      week: WEEK,
      start: 1,
      floors: B,
      floorMs: 400_000,
    });
    // 11/16 같은 층을 더 빨리 올라도 기록·랭킹은 그대로 (먼저 도달한 기록을 지킨다)
    expect([same.newBest, same.newWeek]).toEqual([false, false]);
    expect(same.patch).toMatchObject({ fBest: B, fBestMs: 500_000, fWkBest: B, fWkMs: 500_000 });
    const higher = towerSettle(s, { day: DAY, week: WEEK, start: CP_MID, floors: 3, floorMs: 200_000 });
    expect([higher.best, higher.newBest, higher.newWeek]).toEqual([B + 1, true, true]);
    expect(higher.patch).toMatchObject({ fBest: B + 1, fBestMs: 200_000, fWkBest: B + 1, fWkMs: 200_000 });
    const slower = towerSettle(s, {
      day: DAY,
      week: WEEK,
      start: 1,
      floors: B,
      floorMs: 600_000,
    });
    expect([slower.newBest, slower.newWeek]).toEqual([false, false]);
    expect(slower.patch).toMatchObject({ fBest: B, fBestMs: 500_000 });
    const nextWeek = towerSettle(s, {
      day: "20261123",
      week: "20261123",
      start: 1,
      floors: 3,
      floorMs: 100_000,
    });
    expect([nextWeek.newBest, nextWeek.newWeek]).toEqual([false, true]);
    expect(nextWeek.patch).toMatchObject({
      fWk: "20261123",
      fWkBest: 3,
      fBest: B,
    });
    const none = towerSettle(s, {
      day: DAY,
      week: WEEK,
      start: 1,
      floors: 0,
      floorMs: 0,
    });
    expect([none.best, none.newBest, none.newWeek]).toEqual([0, false, false]);
  });

  it("11/16 이번 주 첫 판은 전체 최고보다 낮아도 주간 기록이 생긴다 (그 주에 다시 같은 층이면 그대로)", () => {
    const s = { ...base, fBest: 40, fBestMs: 900_000, fWk: "20261109", fWkBest: 40, fWkMs: 900_000 };
    const first = towerSettle(s, { day: DAY, week: WEEK, start: 1, floors: 7, floorMs: 300_000 });
    expect([first.newBest, first.newWeek]).toEqual([false, true]);
    expect(first.patch).toMatchObject({ fWk: WEEK, fWkBest: 7, fWkMs: 300_000, fBest: 40 });
    const again = towerSettle({ ...s, ...first.patch }, { day: DAY, week: WEEK, start: 1, floors: 7, floorMs: 200_000 });
    expect([again.newBest, again.newWeek]).toEqual([false, false]);
    expect(again.patch).toMatchObject({ fWkBest: 7, fWkMs: 300_000 });
  });

  it("11/16 랭킹 점수: 층이 먼저, 같은 층이면 먼저 도달한 쪽이 위", () => {
    const t0 = Date.UTC(2026, 10, 16, 5, 32); // 11/16 오후 2:32 KST
    expect(towerScore(30, t0 + 86_400_000)).toBeGreaterThan(towerScore(29, t0));
    expect(towerScore(30, t0)).toBeGreaterThan(towerScore(30, t0 + 1000));
    // 초 단위: 같은 초 안이면 같은 점수
    expect(towerScore(30, t0 + 400)).toBe(towerScore(30, t0));
    expect(towerOfScore(towerScore(73, t0))).toEqual({ floor: 73, at: t0 });
    expect(towerOfScore(towerScore(73, t0 + 999))).toEqual({ floor: 73, at: t0 });
    // 기준 시각 앞은 기준 시각으로, 15년 뒤까지 나머지 칸 안
    expect(towerOfScore(towerScore(5, TOWER_EPOCH - 5000))).toEqual({ floor: 5, at: TOWER_EPOCH });
    const far = TOWER_EPOCH + 15 * 365 * 86_400_000;
    expect(towerOfScore(towerScore(400, far))).toEqual({ floor: 400, at: far });
    expect(towerOfScore(towerScore(10_000, far)).floor).toBe(10_000);
    expect(towerScore(10_000, far)).toBeLessThan(Number.MAX_SAFE_INTEGER);
  });

  it("11/16 옛 점수 (층 × 1e9 + 1e9 − 1 − 판 시간 ms): 알아보고, 같은 층이면 새 점수보다 위, 옛 점수끼리는 예전 순서", () => {
    const legacy = (f: number, ms: number) => f * 1e9 + (1e9 - 1 - ms);
    expect(towerOfScore(legacy(97, 1_234_567))).toEqual({ floor: 97, at: null, legacyMs: 1_234_567 });
    // 판 시간 최대(티켓 12시간 + 여유)여도 옛 점수로 읽힌다
    expect(towerOfScore(legacy(97, 43_300_000)).at).toBeNull();
    const now = Date.UTC(2026, 10, 16, 5, 32);
    expect(legacy(97, 43_300_000)).toBeGreaterThan(towerScore(97, TOWER_EPOCH));
    expect(legacy(97, 43_300_000)).toBeGreaterThan(towerScore(97, now));
    expect(legacy(97, 600_000)).toBeGreaterThan(legacy(97, 900_000));
    // 한 층 위 새 점수는 아래층 옛 점수보다 위
    expect(towerScore(98, now)).toBeGreaterThan(legacy(97, 0));
    expect(towerOfScore(legacy(0, 0))).toEqual({ floor: 0, at: null, legacyMs: 0 });
  });

  it("11/16 도달 시각 문구 (한국 시간)·판에서 꼭대기 층을 깬 시각", () => {
    expect(towerReachedLabel(Date.UTC(2026, 10, 16, 5, 32))).toBe("11월 16일 오후 2:32에 도달");
    expect(towerReachedLabel(Date.UTC(2026, 10, 16, 0, 5))).toBe("11월 16일 오전 9:05에 도달");
    expect(towerReachedLabel(Date.UTC(2026, 10, 15, 15, 7))).toBe("11월 16일 오전 12:07에 도달");
    expect(towerReachedLabel(Date.UTC(2026, 10, 16, 3, 0))).toBe("11월 16일 오후 12:00에 도달");
    expect(towerReachedLabel(Date.UTC(2026, 11, 31, 14, 59))).toBe("12월 31일 오후 11:59에 도달");
    expect(towerReachedLabel(null)).toBe("11월 16일 이전에 도달");
    expect(towerArrival(1_000_000, 300_000, 2_000_000)).toBe(1_300_000);
    expect(towerArrival(1_000_000, 5_000_000, 2_000_000)).toBe(2_000_000);
    expect(towerArrival(1_000_000, -5, 2_000_000)).toBe(1_000_000);
  });
});

describe("기록 저장소 (서버 최초 · 꼭대기 층 · 주간 랭킹)", () => {
  it("서버 최초는 처음 한 사람만", async () => {
    const st = new MemoryTowerStore();
    expect(await st.claimFirst("t_first30", "a", 1)).toBe(true);
    expect(await st.claimFirst("t_first30", "b", 2)).toBe(false);
    expect(await st.claimFirst("t_first50", "b", 2)).toBe(true);
    expect(await st.firsts()).toEqual({ t_first30: "a", t_first50: "b" });
  });

  it("꼭대기 층: 더 높은 층만 빼앗는다 (같은 층은 먼저 오른 사람)", async () => {
    const st = new MemoryTowerStore();
    expect(await st.claimTop("a", 30, 1, 1)).toEqual({
      took: true,
      prev: null,
    });
    expect((await st.claimTop("b", 30, 0, 2)).took).toBe(false);
    const r = await st.claimTop("b", 31, 5, 3);
    expect(r.took).toBe(true);
    expect(r.prev?.accountId).toBe("a");
    expect(await st.topHolder()).toMatchObject({ accountId: "b", floor: 31 });
  });

  it("주간·전체 랭킹 순서 (층 → 먼저 도달한 순), 주마다 따로", async () => {
    const st = new MemoryTowerStore();
    const T = Date.UTC(2026, 10, 16, 3);
    await st.record(
      "a",
      WEEK,
      towerScore(20, T + 600_000),
      towerScore(20, T + 600_000),
    );
    await st.record("b", WEEK, towerScore(20, T + 500_000), null);
    await st.record(
      "c",
      WEEK,
      towerScore(25, T + 900_000),
      towerScore(25, T + 900_000),
    );
    await st.record("d", "20261123", towerScore(40, T), null);
    expect((await st.top(5, WEEK)).map((e) => e.accountId)).toEqual([
      "c",
      "b",
      "a",
    ]);
    expect((await st.top(5)).map((e) => e.accountId)).toEqual(["c", "a"]);
    expect(await st.countAbove(towerScore(20, T + 600_000), WEEK)).toBe(2);
  });
});

describe("티켓", () => {
  it("시작 층(tw)은 지옥 사냥·체크포인트만, 초월 구간(tt)과 같이 실리지 않는다", async () => {
    const claims = {
      n: "x",
      a: "acc",
      g: "hunt" as const,
      d: "hell" as const,
      t: 1,
      s: 5,
      lv: 50,
      st: { agi: 1, dex: 1, luk: 1 },
      z: towerZone(5, CP_MID, CP_MID).id,
      tw: CP_MID,
    };
    expect((await verifyTicket("s", await signTicket("s", claims)))?.tw).toBe(
      CP_MID,
    );
    expect(
      await verifyTicket("s", await signTicket("s", { ...claims, tw: CP_MID + 1 })),
    ).toBeNull();
    // 예전 엘리베이터 층(11층)도 이제 거절
    expect(
      await verifyTicket("s", await signTicket("s", { ...claims, tw: 11 })),
    ).toBeNull();
    expect(
      await verifyTicket(
        "s",
        await signTicket("s", { ...claims, d: "hard" as const, z: undefined }),
      ),
    ).toBeNull();
    expect(
      await verifyTicket(
        "s",
        await signTicket("s", { ...claims, tt: "full" as const }),
      ),
    ).toBeNull();
  });
});

describe("입구 경비원", () => {
  it("한마디는 8개 넘게, 모두 레벨 50 안내", () => {
    expect(TOWER_TAUNTS.length).toBeGreaterThanOrEqual(8);
    expect(TOWER_TAUNTS.every((t) => t.includes("50"))).toBe(true);
    expect(TOWER_TAUNTS).toContain(towerTaunt(0.99));
  });
});

describe("11/15 테마 졸개 (옥상 정전기 불꽃)", () => {
  it("층마다 계획 밖 졸개를 MINION_FLOOR_ALLOW만큼 더 잡아도 깨끗이 통과 (그 판에 온 테마 졸개만)", async () => {
    const { evalTower, MINION_FLOOR_ALLOW, towerClean, towerPlan, towerZone } = await import("./tower");
    const { huntSpawnable } = await import("./plan");
    const start = TOWER_LOW_CHECKPOINTS[1];
    const floors = 3;
    // 51층 블록이 옥상인 판
    let seed = 77;
    while (towerZone(seed, start, start).id !== "rf_rooftop") seed++;
    const kills: Record<string, number> = {};
    for (let i = 0; i <= floors; i++)
      for (const [id, n] of Object.entries(huntSpawnable(towerPlan(seed, start + i, start), Infinity))) kills[id] = (kills[id] ?? 0) + (n ?? 0);
    // 이 판에 온 테마의 졸개 하나
    const zones = new Set(Array.from({ length: floors + 1 }, (_, i) => towerZone(seed, start, start + i)));
    const minion = (Object.keys(MONSTERS) as MonsterId[]).find((id) => MONSTERS[id].minion && [...zones].some((z) => id.startsWith(z.boss.split("_")[0] + "_")))!;
    kills[minion] = (kills[minion] ?? 0) + (floors + 1) * MINION_FLOOR_ALLOW;
    const v = evalTower({ seed, level: 50, start, gp: 3 }, { game: "hunt", durationMs: 3_000_000, kills, floors, floorMs: 2_900_000, wavesCleared: 0, died: true, potionsUsed: {} } as never, 3_100_000, { lax: true });
    expect(towerClean(v), JSON.stringify(v)).toBe(true);
  });
});

describe("11/16 오른 시간 글자", () => {
  it("시계 모양 대신 「분 초」로", () => {
    expect(climbTime(20 * 60_000 + 14_000)).toBe("20분 14초");
    expect(climbTime(42_000)).toBe("42초");
    expect(climbTime(3_785_000)).toBe("1시간 3분 5초");
    expect(climbTime(3_600_000)).toBe("1시간 0분 0초");
    expect(climbTime(13_400)).toBe("14초");
  });
});

describe("11/19 초월 레벨마다 적정 층 포인트", () => {
  it("12/6 ★(50+t)의 적정 층은 옛 곡선으로 친 초월 레벨 × 2층(올림), 그보다 10층 넘게 낮은 층은 포인트가 없다", () => {
    expect(towerFitFloor(0)).toBe(1);
    expect(towerPointFrom(0)).toBe(1);
    expect(towerFitFloor(30)).toBe(34);
    expect(towerPointFrom(30)).toBe(24);
    // 옛 ★58 ≈ 새 ★64 → 6층, 옛 ★63 ≈ 새 ★73 → 16층 (예전과 같은 대접)
    expect([14, 23, 35, 40, 45, 50].map(towerPointFrom)).toEqual([6, 16, 30, 36, 69, 85]);
    // 곡선이 바뀌어 ★가 오른 사람은 포인트 시작 층이 예전보다 높아지지 않는다
    for (let t = 0; t <= 50; t++) expect(towerPointFrom(tCurveV1toV2(t, 0).tLevel)).toBeLessThanOrEqual(Math.max(1, 2 * t - 10));
  });
  it("시작 층부터 깬 층 중 적정 아래는 0, 나머지는 층마다 그대로", () => {
    // ★93: 60층부터 포인트 — 1층부터 70층을 깨면 1~59층은 0, 60~70층 11층만 (11/20 51~100층은 14P)
    expect(towerRunPoints(1, 70, 43)).toEqual({ points: 11 * 14, free: 59 });
    // 61층에서 시작하면 전부 받는다
    expect(towerRunPoints(61, 10, 43)).toEqual({ points: 10 * 14, free: 0 });
    // 적정 아래에서 끝나면 0
    expect(towerRunPoints(1, 20, 43)).toEqual({ points: 0, free: 20 });
    // 아직 초월 전이면 모두 받는다
    expect(towerRunPoints(1, 8, 0)).toEqual({ points: 8 * 8, free: 0 });
  });
});

describe("11/20 야근 빌딩 층 구간마다 포인트 (1~50층 8P · 51~100층 14P · 101층부터 23P)", () => {
  it("층 구간 경계", () => {
    expect([1, 50, 51, 100, 101, 180].map(towerFloorPoints)).toEqual([8, 8, 14, 14, 23, 23]);
    expect(towerFloorPointsText()).toBe("1~50층 8P, 51~100층 14P, 101층부터 23P");
  });
  it("구간을 걸친 판은 층마다 더한다", () => {
    expect(towerFloorsPoints(48, 6)).toBe(3 * 8 + 3 * 14);
    expect(towerFloorsPoints(99, 4)).toBe(2 * 14 + 2 * 23);
    expect(towerFloorsPoints(1, 0)).toBe(0);
  });
  it("적정 층 아래 0은 그대로, 나머지는 구간 값", () => {
    // ★100: 85층부터 포인트 (12/6) — 81~100층을 깨면 81~84층은 0, 85~100층 16층 × 14P
    expect(towerRunPoints(81, 20, 50)).toEqual({ points: 16 * 14, free: 4 });
    // 91~110층: 91~100층 14P, 101~110층 23P
    expect(towerRunPoints(91, 20, 50)).toEqual({ points: 10 * 14 + 10 * 23, free: 0 });
    expect(towerRunPoints(101, 4, 50)).toEqual({ points: 4 * 23, free: 0 });
  });
});

import { activeCurses, CURSES_BY_FLOOR, curseNotice, curseText, newCurses, nextCurse } from "./tower";

// 11/27 판 HUD 저주 줄 · 새 저주 알림
describe("저주 줄과 새 저주 알림", () => {
  it("걸린 저주는 층 순서, 짧은 이름이 다 있다", () => {
    expect(CURSES_BY_FLOOR.map((c) => c.from)).toEqual([30, 60, 80, 100, 220, 280, 320]);
    for (const c of CURSES_BY_FLOOR) {
      expect(c.short.length).toBeGreaterThan(0);
      // PC 저주 판 한 줄 (「연차 반려 · 회복 절반」)
      expect(c.brief.length).toBeGreaterThan(0);
      expect(c.brief.length).toBeLessThanOrEqual(14);
    }
    expect(CURSES_BY_FLOOR.find((c) => c.id === "no_potion")!.brief).toBe("물약 못 마심");
    expect(new Set(CURSES_BY_FLOOR.map((c) => c.short)).size).toBe(CURSES_BY_FLOOR.length);
    expect(activeCurses(29)).toEqual([]);
    expect(activeCurses(101).map((c) => c.name)).toEqual(["탕비실 절약", "탕비실 폐쇄", "독촉 메일", "연차 반려"]);
    for (const f of [1, 30, 59, 60, 99, 100, 161, 300, 321]) expect(new Set(activeCurses(f).map((c) => c.id))).toEqual(new Set(cursesAt(f)));
  });

  it("다음 저주: 지금 층보다 위에서 처음 걸리는 것", () => {
    expect(nextCurse(1)).toMatchObject({ from: 30, name: "탕비실 절약" });
    expect(nextCurse(60)).toMatchObject({ from: 80, name: "독촉 메일" });
    expect(nextCurse(79)).toMatchObject({ from: 80 });
    expect(nextCurse(101)).toMatchObject({ from: 220, name: "연달아 회의" });
    expect(nextCurse(320)).toBeNull();
  });

  it("새 저주: 판 시작은 시작 층에 걸린 전부, 그 뒤는 새로 넘은 층의 것만 (한 번씩)", () => {
    expect(newCurses(null, 1)).toEqual([]);
    expect(newCurses(null, 51).map((c) => c.id)).toEqual(["potion_half"]);
    expect(newCurses(null, 101).map((c) => c.id)).toEqual(["potion_half", "no_potion", "mon_move", "heal_half"]);
    expect(newCurses(29, 30).map((c) => c.id)).toEqual(["potion_half"]);
    expect(newCurses(30, 31)).toEqual([]);
    expect(newCurses(99, 100).map((c) => c.id)).toEqual(["heal_half"]);
    // 1층부터 320층까지 한 층씩 오르면 저주마다 꼭 한 번
    const seen: string[] = [];
    for (let f = 1, prev: number | null = null; f <= 330; prev = f, f++) seen.push(...newCurses(prev, f).map((c) => c.id));
    expect(seen).toEqual(CURSES_BY_FLOOR.map((c) => c.id));
  });

  it("알림 문구: 60층 「탕비실 폐쇄」가 물약 안내를 겸한다", () => {
    expect(curseNotice(null, 1)).toBeNull();
    expect(curseNotice(30, 31)).toBeNull();
    expect(curseNotice(99, 100)).toEqual({ title: "새 저주: 연차 반려", lines: ["스킬, 재생, 지형, 우두머리 층 회복까지 모두 절반이 돼요"] });
    const at60 = curseNotice(59, 60)!;
    expect(at60.title).toBe("새 저주: 탕비실 폐쇄");
    expect(at60.lines[0]).toMatch(/^60층부터는 물약을 마실 수 없어요/);
    const start = curseNotice(null, 101)!;
    expect(start.title).toBe("저주 4개가 걸린 채 시작해요");
    expect(start.lines).toHaveLength(4);
    expect(start.lines[1]).toBe(`탕비실 폐쇄: ${curseText(CURSES_BY_FLOOR[1])}`);
    // 폰 판 시작은 한 줄
    expect(start.brief).toBe("저주 4개: 절약·폐쇄·독촉·연차 (칩을 누르면 설명)");
    expect(curseNotice(59, 60)!.brief).toBeUndefined();
  });
});
