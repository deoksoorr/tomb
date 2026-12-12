import { RAFT_AUTO_EVERY_MS } from "@tomb/protocol";
import type { Season, TimePhase, Weather } from "../ambience";
import { OPEN_SEA_FISH_IDS } from "./openSeaData";
import { bagIdOf, speciesById, type FishGrade, type Species } from "./catalog";
import { hash01, rareBoostMul, rareSpawnMul, rollFishSize10, sizeGrade, type Cond } from "./rules";
import { autoSize10, type AutoSession } from "./auto";
import { autoFishCapOn } from "./fishRankRule";
import { openSeaAutoTable, openSeaDirectTable, openSeaTable, type OpenSeaGround } from "../yacht/openSeaFish";

// 12/10 요트 2차 「먼바다」 낚기 (서버 순수 함수 — 먼바다 맵이 생기면 그 낚시 자리에서 부르기만 하면 된다).
//  - 한 마리 고르기: openSeaRoll — 지금 시간대·계절·날씨 + 큰 어군(금빛 물결) 위인지로 lib/yacht/openSeaFish 표(전설 → 등급 몫 → 무게)에서 고른다.
//  - 직접 낚시: openSeaDirect — 크기는 바닷가와 같은 규칙(rollFishSize10 — 칭호·요리 「대물 확률」을 더한다), 대물·월척은 크기로 (rules sizeGrade).
//    가방 칸은 등급마다 (bagIdOf), 도감·최대어는 종 그대로 — 지금 reelIn 길 그대로 쓰면 된다 (최대어는 물고기별 판에만 — fishRank OPEN_SEA_ALL_BOARD).
//  - 자동 낚시: 세션에 os(먼바다 표시)를 달면 정산(lib/forage/autoSettle grantRange)이 바다 후보 대신 이 표로 굴린다 (시드 + 번호 — 같은 정산은 같은 결과).
//    속도 = 좌대급 (15초마다 — RAFT_AUTO_EVERY_MS, 35% → 한 시간 약 84마리), 「함께 낚시」 +10%는 요트 갑판 낚시와 같은 규칙(lib/forage/yachtFish yachtTogetherCut)이 효과 일정으로 더한다.
//    큰 어군 위에 있던 시간은 os.big 구간 [시작, 끝]으로 적어 두면 그 시각의 시도는 큰 어군 표로 (맵 작업이 어군 위에 닻을 내릴 때·떠날 때 openSeaMarkBig).

export type OpenSeaCtx = {
  /** 큰 어군(금빛 물결) 위에서 낚는지 */
  bigSchool: boolean;
  time: TimePhase;
  season: Season;
  weather: Weather;
  /** [0,1) 난수 (서버 crypto — service dice) */
  rng: () => number;
  /** 12/3 요리 버프 「희귀 획득 확률 +10%」 (희귀 이상 몫 ×(1+값) 뒤 다시 나눈다). 없으면 0 */
  rareUp?: number;
  /** 12/10 낚는 시각 — 12/14 주부터(fishRankRule autoFishCapOn)는 직접 낚시 표(전설·만타가 조건 밖에서도 아주 드물게). 없으면 원래 표 */
  at?: number;
  /** 12/10 요트 선장 희귀 + (lib/yacht/captain — 먼바다 10%). 없으면 0 */
  capRare?: number;
};

const groundOf = (big: boolean): OpenSeaGround => (big ? "big" : "normal");
const condOf = (c: Pick<OpenSeaCtx, "time" | "season" | "weather">): Cond => ({ phase: c.time, season: c.season, weather: c.weather });

/** 어느 표로 뽑나: base = 원래 표 (12/14 주 전) · auto·direct = 12/14 주부터 자동·직접 낚시 표 (lib/yacht/openSeaFish — 전설 4종·만타가오리가 조건 밖에서도 아주 드물게) */
export type OpenSeaTableKind = "base" | "auto" | "direct";
const TABLE_OF = { base: openSeaTable, auto: openSeaAutoTable, direct: openSeaDirectTable } as const;

/** 12/10 요트 선장 희귀 +: ★3 이상 확률 ×(1+rate), 늘어난 몫은 ★1~2에서 (rules rareBoostMul) */
function boostRare(raw: { s: Species; p: number }[], rate: number): { s: Species; p: number }[] {
  const pOf = new Map(raw.map((x) => [x.s, x.p]));
  const cap = rareBoostMul([...pOf.keys()], (sp) => pOf.get(sp)!, rate);
  return raw.map((x) => ({ s: x.s, p: x.p * cap(x.s) }));
}

/** 뽑기 전 표 (종·확률, 합 1): kind 표에 12/10 선장 희귀 +(capRare)까지 (요리 희귀 +는 openSeaPick이 따로) */
export function openSeaPickTable(c: Cond, big: boolean, kind: OpenSeaTableKind = "base", capRare = 0): { s: Species; p: number }[] {
  const raw = TABLE_OF[kind](c, groundOf(big)).map((x) => ({ s: speciesById(x.id)!, p: x.p }));
  return capRare > 0 ? boostRare(raw, capRare) : raw;
}

/**
 * 표에서 u([0,1))로 한 종 (희귀 이상 몫을 rareUp만큼 늘려 다시 나눈다).
 * capRare = 12/10 요트 선장 희귀 + (★3 이상 확률을 정확히 (1+값)배, 늘어난 몫은 ★1~2에서 — rules rareBoostMul. 전설 「직접 ≥ 자동 × 2」 비율 그대로)
 */
export function openSeaPick(c: Cond, big: boolean, u: number, rareUp = 0, kind: OpenSeaTableKind = "base", capRare = 0): Species {
  const table = openSeaPickTable(c, big, kind, capRare);
  const w = table.map((x) => x.p * rareSpawnMul(x.s, rareUp));
  const sum = w.reduce((n, x) => n + x, 0);
  let left = u * sum;
  for (let i = 0; i < table.length; i++) if ((left -= w[i]) < 0) return table[i].s;
  return table[table.length - 1].s;
}

/** 먼바다에서 한 마리 고르기 (직접·자동 공통) */
export const openSeaRoll = (ctx: OpenSeaCtx): Species =>
  openSeaPick(condOf(ctx), ctx.bigSchool, ctx.rng(), ctx.rareUp ?? 0, ctx.at !== undefined && autoFishCapOn(ctx.at) ? "direct" : "base", ctx.capRare ?? 0);

/**
 * 직접 낚시 한 마리: 종 · 크기(cm × 10 — 다른 낚시와 같다) · 등급(대물 1 · 월척 2) · 가방 칸 id.
 * bigUp = 칭호·요리·각인 「대물 확률」 합 (castLine bigUp과 같은 값 — 크기를 한 번 더 굴려 큰 쪽)
 */
export function openSeaDirect(ctx: OpenSeaCtx & { bigUp?: number }): { id: string; size: number; grade: FishGrade; bagId: string } {
  const s = openSeaRoll(ctx);
  const size = rollFishSize10(s, ctx.rng, ctx.bigUp ?? 0);
  const grade = sizeGrade(s, size);
  return { id: s.id, size, grade, bagId: bagIdOf(s.id, grade) };
}

// ── 자동 낚시 (세션 os) ──

/** 먼바다 자동 낚시 찌 간격 = 좌대 (15초) */
export const OPEN_SEA_AUTO_EVERY_MS = RAFT_AUTO_EVERY_MS;
/** 세션에 적어 두는 큰 어군 구간 수 상한 (오래된 것부터 버린다 — 이미 정산한 구간이라 상관없다) */
export const OPEN_SEA_BIG_WINDOWS_MAX = 16;

/** 먼바다 자동 낚시 세션 표시: big = 큰 어군 위에 있던 시간 [시작, 끝] (끝이 아직이면 Infinity 대신 AUTO_NO_END 같은 먼 시각) */
export type OpenSeaAutoMark = { big?: [number, number][] };

/** 새 자동 낚시 세션을 먼바다 세션으로 (켤 때 — 좌대급 간격 · 먼바다 표). 켤 때 큰 어군 위면 bigFrom = 지금 */
export function openSeaAutoSession(s: AutoSession, bigFrom?: number): AutoSession {
  return { ...s, every: OPEN_SEA_AUTO_EVERY_MS, os: bigFrom !== undefined ? { big: [[bigFrom, Number.MAX_SAFE_INTEGER]] } : {} };
}

/** 큰 어군에 들어감(on)·벗어남(off) — 마지막 구간을 닫거나 새로 연다 (같은 상태면 그대로) */
export function openSeaMarkBig(s: AutoSession, on: boolean, now: number): AutoSession {
  if (!s.os) return s;
  const big = (s.os.big ?? []).map((w) => [w[0], w[1]] as [number, number]);
  const last = big[big.length - 1];
  const open = !!last && last[1] > now;
  if (on === open) return s;
  if (on) big.push([now, Number.MAX_SAFE_INTEGER]);
  else last![1] = now;
  while (big.length > OPEN_SEA_BIG_WINDOWS_MAX) big.shift();
  return { ...s, os: { ...s.os, big } };
}

/** 그 시각에 큰 어군 위였는지 */
export const openSeaBigAt = (m: OpenSeaAutoMark | undefined, t: number): boolean => !!m?.big?.some(([a, b]) => t >= a && t < b);

/**
 * k번째 시도에 걸린 먼바다 물고기 (lib/forage/auto rollAutoCatch와 같은 열쇠·크기 규칙 — 같은 입력 → 같은 결과).
 * 12/10 12/14 주부터 걸린 것은 자동 낚시 표(전설 4종·만타가오리는 조건과 상관없이 아주 드물게 — openSeaAutoTable)로, 크기는 대물 선 아래에서만 (auto autoSize10).
 * free = 12/12 요트 갑판 세션 — 대물 크기 제한 없음 (전설·만타 자동 표는 그대로)
 */
export function rollOpenSeaCatch(seed: number, k: number, at: number, cond: Cond, big: boolean, capRare = 0, free = false): { id: string; size: number; at: number } {
  const s = openSeaPick(cond, big, hash01(`auto|${seed}|${k}|sp`), 0, autoFishCapOn(at) ? "auto" : "base", capRare);
  return { id: s.id, size: autoSize10(s, hash01(`auto|${seed}|${k}|sz`), at, free), at };
}

/** 먼바다 물고기 id인지 */
const ID_SET = new Set(OPEN_SEA_FISH_IDS);
export const isOpenSeaFishId = (id: string): boolean => ID_SET.has(id);
