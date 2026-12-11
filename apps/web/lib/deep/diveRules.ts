import { seeded } from "../rpg/formulas";
import { floorTExp, towerMonsterStats } from "../rpg/tower";
import type { MonsterId } from "../rpg/catalog";
import type { DvMonsterId } from "./diveMonsters";
import { DEEP_FINISH_SLACK_MS } from "./rules";
import { DEEP_GEAR_ODDS, rollDeepGear } from "./diveGear";

// 12/5 달물결 심해 「심해 잠수」(★62+) 규칙 — 서버·게임·창·테스트가 같은 표를 쓴다 (Phaser·저장소 없음 — 화면 번들에 들어간다).
// 판 끝 보상·저장은 lib/deep/dive.ts (서버 전용). 기준: ~/Desktop/목요일작업/심해구현/기획서.md 「3. 심해 잠수」. 숫자는 기획서 처음 값 그대로:
//  - 아래로 헤엄쳐 계속 내려간다 (초당 약 3m — 100m에 약 35초). 20m마다 몬스터 떼가 통로를 막고, 다 잡아야 열린다. 100m마다는 「심해 수문장」
//  - 산소 100 (최대 100) · 초당 −1 · 맞으면 −5 · 산소 거품 기둥 (주기적으로 터져 그 안에서 찬다)
//    12/6 운영자 3차 「산소 떨어지는 속도·채우는 것·양을 제때 먹으면 안 죽게」: 2차의 ×1.5를 되돌리고, 공기 방울을 통로 5m 위(싸우는 자리)에
//    꼭 둔다 — 40m마다 + 수문장 통로 앞 + 460m부터는 통로마다. 회복은 다음 공기 방울까지 쓰는 산소 + 여유 = 50 × 수압 (diveAirPocket)
//    12/6: 수문장 처치 +25 · 수문장 싸움 중 산소 감소 절반 (DIVE_WARDEN_O2 · DIVE_WARDEN_DRAIN)
//  - 수압: 250m부터 산소 감소 ×1.5, 500m부터 ×2
//  - 12/6 포인트: 10m당 3P + 수문장 처치마다 10P (진주와 같은 가방 — 구조선이면 절반)
//  - 진주: 10m당 1 (500m부터 2) + 떼(통로) 하나 다 잡을 때마다 1 (수문장 통로 포함) + 잠긴 보물 상자 10 (12/6 운영자: 「처치당 1」은 300m 판이 120개쯤이라 기획서 「보통 판당 30~70」에 맞게 통로당 1로) — 모두 「잠수 가방」에 쌓이고 [올라가기](10초)로 수면에 닿아야 다 가져간다
//  - 산소 0·쓰러짐·그만두기 = 구조선: 가방 진주 절반, 가방 안 장비는 절반 확률로 잃음, 보상 판은 쓴 것. 12/6 운영자: 주간 레이스 「심해 깊이」에는 도달한 최고 깊이 그대로 올린다 (보상만 절반)
//  - 잠수 장비: 수문장 처치당 4% (판당 최대 2) · 잠긴 상자 6%
//  - 몬스터 세기: 0m = 야근 빌딩 110층, 100m마다 +5층 (끝 없음 — 800m = 150층). 12/6 운영자: +8층이면 ★63도 500m 아래서 한 방에 쓰러져 +5층으로 낮추고, 한 방 피해는 최대 HP의 45%까지 (DIVE_HIT_CAP)

// ── 숫자 ──

/** 내려가는 속도 (m/s) */
export const DIVE_SPEED = 3;
/** 몬스터 떼가 막는 간격 (m) */
export const DIVE_GATE_M = 20;
/** 심해 수문장 간격 (m) */
export const DIVE_WARDEN_M = 100;
/** 산소 */
export const DIVE_O2_MAX = 100;
/** 12/6 운영자 2차에 1.5로 올렸다가 3차 「너무 빠르다」로 1로 되돌림 (대신 공기 방울을 꼭 나오게 — diveHasPocket) */
export const DIVE_O2_DRAIN = 1;
export const DIVE_O2_HIT = 5;
/**
 * 공기 방울 회복량: 50 × 수압 (얕은 바다~해초 숲 50 · 250m부터 75 · 500m부터 100). 실제 판(★67 현실 캐릭터) 통로 하나 약 18~28초 기준 —
 * 40m(통로 둘) 동안 쓰는 산소 약 36(×1) · 약 66(×1.5) + 여유, 460m부터는 통로마다 하나라 약 56(×2) + 여유
 */
export const DIVE_AIR_POCKET = 50;
export const diveAirPocket = (press: number) => Math.round(DIVE_AIR_POCKET * Math.max(1, press));
/** 20m 칸 k(→ (k+1)×20m 통로)에 공기 방울이 있나: 40m마다 · 수문장 통로 앞 · 460m부터는 통로마다 */
export const DIVE_POCKET_EVERY_FROM_M = 460;
export const diveHasPocket = (k: number) => {
  const gate = (k + 1) * DIVE_GATE_M;
  return gate >= DIVE_POCKET_EVERY_FROM_M || k % 2 === 1 || gate % DIVE_WARDEN_M === 0;
};
/**
 * 12/6 2차 검증 운영자 「알아서 추천대로」: 수문장 처치 때 산소 +25 (최대를 넘지 않게) · 수문장 싸움 중(나와서 쓰러질 때까지)에는 산소 감소 절반.
 * 수문장 싸움(★62 현실 캐릭터 100m 18~22초 · 200m 44초)에 산소를 다 써서 250~300m에서 끝나던 판을 조금 더 내려가게 (진주 판당 30~70의 가운데 40~55)
 */
export const DIVE_WARDEN_O2 = 25;
export const DIVE_WARDEN_DRAIN = 0.5;
/** 산소 감소 (초당): 기본 × 수압 배율 × (수문장 싸움 중이면 절반) — 거품 기둥 안은 0 (게임이 따로 본다) */
export const diveO2Drain = (press: number, wardenFight: boolean) => DIVE_O2_DRAIN * press * (wardenFight ? DIVE_WARDEN_DRAIN : 1);
/** 수문장 처치 산소 (최대를 넘지 않게) */
export const diveWardenO2 = (o2: number, o2Max: number) => Math.min(o2Max, o2 + DIVE_WARDEN_O2);
/** 산소 거품 기둥: 이만큼마다 터져서 이만큼 동안, 그 안에 있으면 초당 이만큼 찬다 (기획서엔 숫자가 없어 정함) */
export const DIVE_COLUMN_EVERY_MS = 7000;
export const DIVE_COLUMN_BURST_MS = 2600;
export const DIVE_COLUMN_RATE = 12;
/** 수압 (산소 감소 배율) */
export const divePressure = (m: number) => (m >= 500 ? 2 : m >= 250 ? 1.5 : 1);
/** [올라가기] 떠오르는 시간 (기획서 10초 · 잠수 장비 5부위 6초) */
export const DIVE_ASCEND_SEC = 10;
/** 12/6 운영자 「올라가는 게 너무 느리다」: 실제로는 그 시간의 5배속으로 올라간다 (10초 → 2초). 올라가는 동안은 몬스터·피해 없고 산소도 멈춘다 */
export const DIVE_ASCEND_SPEEDUP = 5;
/** 판 길이 상한 (산소가 끝날 때까지 — 사냥 판 시계·티켓 수명 안에서) */
export const DIVE_RUN_SEC = 30 * 60;
/** 세계 끝 (끝없는 깊이 — 실제로는 산소가 먼저 끝난다) */
export const DIVE_MAX_M = 3000;

// ── 깊이 구간 5개 ──

export type DiveZoneIdx = 0 | 1 | 2 | 3 | 4;
export const DIVE_ZONES = [
  { name: "얕은 바다", from: 0, to: 100, tip: "아래로 헤엄쳐 계속 내려가요 · 초당 약 3m", gimmick: "빛줄기 · 물고기 떼 · 연습 구간" },
  { name: "해초 숲", from: 100, to: 250, tip: "해류에 밀려요 · 독 해파리 떼를 피해요", gimmick: "해류 · 독 해파리 떼" },
  { name: "난파선 무덤", from: 250, to: 450, tip: "250m부터 수압 — 산소 감소 ×1.5 · 갈림길", gimmick: "갈림길 · 잠긴 보물 상자" },
  { name: "열수 지대", from: 450, to: 700, tip: "화상 장판(산소 −5) · 아지랑이 · 열수 게", gimmick: "화상 장판 · 아지랑이" },
  { name: "심연", from: 700, to: Infinity, tip: "칠흑 — 손전등 배터리가 닳아요 · 포식자 추격", gimmick: "손전등 배터리 · 포식자 추격" },
] as const;
export const diveZoneOf = (m: number): DiveZoneIdx => (m >= 700 ? 4 : m >= 450 ? 3 : m >= 250 ? 2 : m >= 100 ? 1 : 0);

/** 몬스터 세기: 0m = 야근 빌딩 110층, 100m마다 +5층 (800m = 150층) */
export const DIVE_EQ_BASE = 110;
export const DIVE_EQ_PER_100 = 5;
/** 한 방 피해 상한: 그 판 내 최대 HP의 이만큼 (떼·정예·수문장·그림자·기믹 모두 — 게임 HuntScene.hurtPlayer) */
export const DIVE_HIT_CAP = 0.45;
export const diveHitCap = (dmg: number, maxHp: number) => Math.min(dmg, Math.max(1, Math.floor(maxHp * DIVE_HIT_CAP)));
export const diveEqFloor = (m: number) => DIVE_EQ_BASE + Math.floor((Math.max(0, m) * DIVE_EQ_PER_100) / 100);

/** 「심연의 그림자」가 쫓아오기 시작하는 깊이 */
export const DIVE_SHADOW_M = 500;

// ── 통로 (20m마다) ──

/** 구간마다 떼 몬스터 (얕은 바다 → 심연) */
export const DIVE_POOLS: readonly (readonly DvMonsterId[])[] = [
  ["ds_lantern", "ds_ironfish"],
  ["ds_lantern", "ds_toxjelly", "ds_ironfish"],
  ["ds_lantern", "ds_ghostsquid", "ds_ironfish", "ds_toxjelly"],
  ["ds_ventcrab", "ds_ironfish", "ds_ghostsquid", "ds_lantern"],
  ["ds_abysseel", "ds_lantern", "ds_ghostsquid", "ds_ventcrab"],
];
/** 구간마다 떼 마릿수 (처음 5·5·6·6·7 → 12/6 운영자 2차 「몬스터 더 많이」 ×1.5) */
export const DIVE_SWARM = [8, 8, 9, 9, 11] as const;
export const DIVE_WARDEN: DvMonsterId = "ds_warden";
export const DIVE_CHEST: DvMonsterId = "ds_dv_chest";
/** 난파선 무덤 갈림길: 이 깊이 통로를 지나면 아래 20m가 두 갈래 (왼쪽 짧은 길 / 오른쪽 위험한 길 — 엘리트가 많고 잠긴 상자) */
export const DIVE_BRANCHES = [260, 320, 420] as const;
/** 위험한 길: 정예 수 · 짧은 길은 떼가 이만큼 적다 */
export const DIVE_RISKY_ELITES = 2;
export const DIVE_SHORT_LESS = 2;
/** 판 끝 검증: 통로 하나에서 잡을 수 있는 마릿수 상한 (떼 + 정예 + 소환을 넉넉히) */
export const DIVE_KILL_CAP_GATE = 20;

export type DiveGate = { m: number; warden: boolean; ids: DvMonsterId[]; elites: number; elite: DvMonsterId | null; lane: "short" | "risky" | null };

const gateRand = (seed: number, k: number, salt = 0) => seeded((seed ^ Math.imul(k + 1, 0x9e3779b1) ^ salt) >>> 0);

/** k번째 통로 (k = 1 → 20m). lane = 갈림길 아래 통로면 고른 길 (게임이 같은 계획으로 낸다) */
export function diveGate(seed: number, k: number, lane: "short" | "risky" | null = null): DiveGate {
  const m = k * DIVE_GATE_M;
  if (m % DIVE_WARDEN_M === 0) return { m, warden: true, ids: [DIVE_WARDEN], elites: 0, elite: null, lane: null };
  const z = diveZoneOf(m - 1);
  const r = gateRand(seed, k);
  const pool = DIVE_POOLS[z];
  const branch = DIVE_BRANCHES.some((b) => b + DIVE_GATE_M === m);
  const ln = branch ? (lane ?? "short") : null;
  const n = DIVE_SWARM[z] - (ln === "short" ? DIVE_SHORT_LESS : 0);
  const ids = Array.from({ length: n }, () => pool[Math.floor(r() * pool.length)]);
  return { m, warden: false, ids, elites: ln === "risky" ? DIVE_RISKY_ELITES : 0, elite: ln === "risky" ? "ds_lantern" : null, lane: ln };
}

/** 20m 칸 하나의 기믹 자리 (판 시드로 — 공기 주머니는 판마다 무작위로 흩어진다). k = 0 → 0~20m. x는 0..1 (판 폭 비율) */
export type DiveCell = { pocket: { x: number; m: number } | null; column: { x: number; m: number; ph: number } | null; current: { m: number; dir: 1 | -1 } | null; jelly: { x: number; m: number } | null; vent: boolean };
export function diveCell(seed: number, k: number): DiveCell {
  const r = gateRand(seed, k, 0x41495220);
  const m0 = k * DIVE_GATE_M;
  const z = diveZoneOf(m0 + 1);
  // 12/6 3차: 공기 방울은 정해진 칸에 꼭 — 통로 4~6m 위 (떼와 싸우는 자리), 가운데 칸막이(갈림길)를 피해 왼쪽·오른쪽 안쪽
  // 갈림길 칸(위가 갈림길 통로)은 칸막이가 시작되기 전 가운데에 (한쪽 길에만 두면 다른 길에선 못 먹는다 — 12/6 ★100 실제 판 440m에서 막힘)
  const px = r();
  const fork = (DIVE_BRANCHES as readonly number[]).includes(m0);
  const pocket = !diveHasPocket(k) ? null : fork ? { x: 0.42 + px * 0.16, m: m0 + 1 + r() } : { x: px < 0.5 ? 0.2 + px * 0.3 : 0.65 + (px - 0.5) * 0.3, m: m0 + 14 + r() * 2 };
  const column = k > 0 && r() < 0.32 ? { x: 0.2 + r() * 0.6, m: m0 + 6 + r() * 10, ph: r() } : null;
  const current = z === 1 && r() < 0.6 ? { m: m0 + 5 + r() * 10, dir: (r() < 0.5 ? -1 : 1) as 1 | -1 } : null;
  const jelly = z === 1 && r() < 0.45 ? { x: 0.2 + r() * 0.6, m: m0 + 4 + r() * 12 } : null;
  return { pocket, column, current, jelly, vent: z === 3 };
}

/**
 * 심해 수문장 체력: 그 깊이 야근 빌딩 세기 × DIVE_WARDEN_TOWER_MUL — 깊이로만 정한다 (12/6 운영자: 「최대 초당 피해」 같은 이론 최대치로 키우면
 * 센 사람도 똑같이 오래 걸린다). 12/6 실제 판에서 잼 (무적 없이 붙어서 기본 공격 + 자동 스킬): ★62 현실 캐릭터(회의 세트 과장급 +10) 100m 16~28초,
 * ★100 운영자 100m 4초 · 300m 13초. 처음 값 ×3은 ★62가 54초 걸려 ×1.2로 낮췄다.
 * 서버 통과 시각 검사는 이 체력 ÷ 내 최대 초당 피해 (센 사람은 짧게).
 */
export const DIVE_WARDEN_TOWER_MUL = 1.2;
export const diveWardenHp = (m: number) => Math.round(towerMonsterStats(DIVE_WARDEN as MonsterId, diveEqFloor(m)).maxHp * DIVE_WARDEN_TOWER_MUL);

// ── 진주 · 장비 · 경험치 ──

/** 10m당 1, 500m부터 10m당 2 */
export const divePearlsForDepth = (m: number) => Math.floor(Math.min(Math.max(0, m), 500) / 10) + 2 * Math.floor(Math.max(0, m - 500) / 10);
/** 떼(통로) 하나를 다 잡을 때마다 (수문장 통로 포함) */
export const DIVE_PEARL_GATE = 1;
/**
 * 12/6 운영자 「심해 포인트도 야근 빌딩처럼 진행에 따라 (시간당 약 1,200P)」: 10m당 3P + 수문장 처치마다 10P.
 * 진주와 같은 가방 규칙 — 수면까지 올라오면 전부, 구조선(산소 0·쓰러짐·그만두기)이면 절반(5부위 세트 70%)
 */
export const DIVE_POINT_PER_10M = 3;
export const DIVE_POINT_WARDEN = 10;
export const divePoints = (depth: number, wardens: number) => DIVE_POINT_PER_10M * Math.floor(Math.max(0, depth) / 10) + DIVE_POINT_WARDEN * Math.max(0, Math.floor(wardens));
export const DIVE_PEARL_CHEST = 10;
/** 구조선: 가방 진주 이만큼 남김 (5부위 세트면 70% — lib/deep/diveGear deepSetFx keepBag) · 가방 장비 잃을 확률 (기본 절반) */
export const DIVE_RESCUE_KEEP = 0.5;
/** 초월 경험치: 야근 빌딩과 같은 분당 기준 — 통로 하나(헤엄 7초 + 떼 정리) ≈ 15초 = 그 깊이 층 ¼, 수문장 통로는 ½. 보상 판을 다 쓴 판은 절반 */
export const DIVE_GATE_TEXP = 0.25;
export const DIVE_WARDEN_TEXP = 0.5;
export function diveTExp(gates: number, reward: boolean): number {
  let n = 0;
  for (let k = 1; k <= gates; k++) {
    const m = k * DIVE_GATE_M;
    n += floorTExp(diveEqFloor(m)) * (m % DIVE_WARDEN_M === 0 ? DIVE_WARDEN_TEXP : DIVE_GATE_TEXP);
  }
  return Math.round(reward ? n : n / 2);
}

// ── 판 결과 · 검증 ──

export type DiveResult = {
  /** 도달한 최대 깊이 (m) */
  depth: number;
  /** 통로를 지난 시각 (판 시작부터 게임 ms, 오름차순 — 지난 통로 수만큼) */
  gateMs: number[];
  durationMs: number;
  kills: Partial<Record<string, number>>;
  /** 수면까지 올라왔다 ([올라가기] 10초) */
  surfaced: boolean;
  died: boolean;
  quit?: boolean;
  potionsUsed?: Record<string, number>;
  /** 개발 서버 깊이 건너뛰기 (운영 빌드에선 거절) */
  devSkip?: boolean;
};

export type DiveVerdict = { ok: true } | { ok: false; why: string };
/** 올라가기 최소 시간 (5부위 세트 6초를 넉넉히) */
export const DIVE_ASCEND_MIN_MS = 1_000;
/**
 * 판 시작 깊이 (m) — 잠수종에서 내려서는 자리. 12/6 2차 검증: 게임은 2m에서 시작하는데 서버는 0m로 셈해
 * 첫 통로(실제로는 18m 헤엄 = 6.0초)를 「20m를 6.33초보다 빨리」로, 곧바로 그만둔 판을 「너무 빨리 내려감」으로 거절했다 (정직한 판이 422)
 */
export const DIVE_START_M = 2;
/** 통로 하나를 지나는 최소 시간: 20m 헤엄(5% 여유 — 첫 통로는 시작 깊이를 뺀 18m) · 수문장 통로는 나오기(8m 전) + 수문장 체력 ÷ 최대 초당 피해(10% 여유) */
export function diveGateMinMs(k: number, dm: number): number {
  const swim = (((k <= 1 ? DIVE_GATE_M - DIVE_START_M : DIVE_GATE_M) / DIVE_SPEED) * 1000 * 0.95) | 0;
  const m = k * DIVE_GATE_M;
  if (m % DIVE_WARDEN_M !== 0) return swim;
  const lead = (((DIVE_GATE_M - DIVE_SPAWN_AHEAD_M) / DIVE_SPEED) * 1000 * 0.95) | 0;
  return Math.max(swim, lead + Math.ceil((diveWardenHp(m) / Math.max(1, dm)) * 900));
}
/** 떼가 나오는 때: 통로 이만큼 앞 (m) */
export const DIVE_SPAWN_AHEAD_M = 8;

export function checkDiveFinish(r: DiveResult, a: { ageMs: number; dm: number; skipTiming?: boolean }): DiveVerdict {
  if (!Number.isFinite(r.depth) || r.depth < 0 || r.depth > DIVE_MAX_M) return { ok: false, why: `깊이 ${r.depth}` };
  if (!Array.isArray(r.gateMs)) return { ok: false, why: "통로 시각 없음" };
  const gates = r.gateMs.length;
  if (r.depth < gates * DIVE_GATE_M - 0.5 || r.depth > (gates + 1) * DIVE_GATE_M + 0.5) return { ok: false, why: `깊이 ${r.depth}m와 지난 통로 ${gates}개가 맞지 않음` };
  if (!Number.isFinite(r.durationMs) || r.durationMs < 0 || r.durationMs > DIVE_RUN_SEC * 1000 + DEEP_FINISH_SLACK_MS) return { ok: false, why: `판 시간 ${r.durationMs}` };
  if (r.durationMs > a.ageMs + DEEP_FINISH_SLACK_MS) return { ok: false, why: `판 시간이 실제보다 김 ${r.durationMs} > ${a.ageMs}` };
  if (!a.skipTiming) {
    if (r.depth - DIVE_START_M > (r.durationMs / 1000) * DIVE_SPEED * 1.05 + 1) return { ok: false, why: `너무 빨리 내려감 ${r.depth}m / ${r.durationMs}ms` };
    let prev = 0;
    for (let i = 0; i < gates; i++) {
      const t = r.gateMs[i];
      if (!Number.isFinite(t) || t < prev) return { ok: false, why: `통로 시각 순서 ${i}` };
      const min = diveGateMinMs(i + 1, a.dm);
      if (t - prev < min) return { ok: false, why: `${(i + 1) * DIVE_GATE_M}m 통로를 너무 빨리 지남 ${t - prev}ms < ${min}ms` };
      if (t > r.durationMs + 500) return { ok: false, why: `통로 시각이 판 시간보다 늦음 ${i}` };
      prev = t;
    }
    if (r.surfaced && r.durationMs < prev + DIVE_ASCEND_MIN_MS) return { ok: false, why: "올라가기가 너무 빠름" };
  }
  let kills = 0;
  for (const [id, n] of Object.entries(r.kills ?? {})) {
    if (!/^ds_/.test(id) || !Number.isInteger(n) || (n ?? 0) < 0) return { ok: false, why: `처치 기록 ${id}` };
    kills += n ?? 0;
  }
  if (kills > (gates + 1) * DIVE_KILL_CAP_GATE) return { ok: false, why: `처치 수 ${kills}` };
  // 12/12 수문장은 그 통로(100m 배수) 바로 위 구간에서 싸운다 → 깊이 298m에서 300m 수문장을 잡고 끝낼 수 있다 (실서버 거절 「수문장 처치 3」 @298.68m). 다음 통로 한 칸까지 센다
  if ((r.kills[DIVE_WARDEN] ?? 0) > Math.floor((r.depth + DIVE_GATE_M) / DIVE_WARDEN_M)) return { ok: false, why: `수문장 처치 ${r.kills[DIVE_WARDEN]}` };
  if ((r.kills[DIVE_CHEST] ?? 0) > diveBranchesReached(r.depth)) return { ok: false, why: `상자 ${r.kills[DIVE_CHEST]}` };
  return { ok: true };
}
/** 이 깊이까지 지나온 갈림길 수 (위험한 길 상자 상한) */
export const diveBranchesReached = (depth: number) => DIVE_BRANCHES.filter((b) => depth > b + 1).length;

/** 잠수 가방 (판 끝 서버 계산 — 화면도 같은 식으로 보여 준다). points = 가방 포인트 (12/6 — 진주 total과 따로) */
export type DiveBag = { depthPearls: number; gatePearls: number; chestPearls: number; total: number; points: number };
/** gates = 다 잡고 지난 통로 수 (판 결과 gateMs 길이) */
export function diveBag(r: Pick<DiveResult, "depth" | "kills"> & { gates: number }): DiveBag {
  const chests = r.kills[DIVE_CHEST] ?? 0;
  const depthPearls = divePearlsForDepth(r.depth);
  const gatePearls = Math.max(0, Math.floor(r.gates)) * DIVE_PEARL_GATE;
  const chestPearls = chests * DIVE_PEARL_CHEST;
  return { depthPearls, gatePearls, chestPearls, total: depthPearls + gatePearls + chestPearls, points: divePoints(r.depth, r.kills[DIVE_WARDEN] ?? 0) };
}

/**
 * 잠수 장비 굴리기 (서버 드롭 시드 — lib/deep/diveGear rollDeepGear): 수문장 처치마다 3% (판당 최대 2) · 잠긴 상자마다 2% (12/6 강점 정리).
 * 구조선이면 가방 안 장비를 하나씩 keep 확률로만 남긴다 (기본 0.5 · 5부위 세트 0.7)
 */
export function diveGearRoll(seed: number, wardens: number, chests: number, surfaced: boolean, keep = DIVE_RESCUE_KEEP): { got: string[]; kept: string[] } {
  const r = seeded((seed ^ 0x44495645) >>> 0);
  const got: string[] = [];
  let w = 0;
  for (let i = 0; i < wardens; i++) {
    const g = rollDeepGear(r, DEEP_GEAR_ODDS.warden);
    if (g && w < DEEP_GEAR_ODDS.wardenMaxPerRun) {
      w++;
      got.push(g);
    }
  }
  for (let i = 0; i < chests; i++) {
    const g = rollDeepGear(r, DEEP_GEAR_ODDS.lockedChest);
    if (g) got.push(g);
  }
  const kept = surfaced ? got : got.filter(() => r() < keep);
  return { got, kept };
}

export type DiveRewardInfo = {
  depth: number;
  surfaced: boolean;
  /** 가방 (구조선이면 진주 절반 전) */
  bag: DiveBag;
  /** 실제로 받은 진주 (구조선 절반 · ★가 높으면 절반 뒤) */
  pearls: number;
  /** 굴려서 나온 잠수 장비 · 남은 것 (세트 장비 드롭 id — sgSpec) */
  gearGot: string[];
  gearKept: string[];
  /** 동료 물고기 (판당 한 번 굴림 — 초롱아귀 2% · 해마 1%, 깊이와 상관없이) */
  mate?: { kind: "new" | "scale"; species: string; scales: number };
  /** 12/6 잡은 심해 수문장 수 (서버가 깊이로 검사한 것 — 처치마다 산소 +25였다) */
  wardens?: number;
  /** 주간 레이스 「심해 깊이」에 올렸다 · 이번 주 내 최고 · 순위 */
  raced: boolean;
  weekBest: number | null;
  weekRank: number | null;
};
