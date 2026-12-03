import {
  ARENA_LOSE_P,
  ARENA_REWARD_DAILY,
  ARENA_SAME_OPP_DAILY,
  ARENA_STAKE_MIN_AGE_DAYS,
  ARENA_WIN_P,
  type ArenaTeam,
} from "@tomb/protocol";

// 12/3 눈싸움 배틀존 웹 규칙 (순수 — 저장소 Lua·메모리가 같은 식을 쓴다). 규칙 값은 @tomb/protocol arena.ts
//  - 참가 보상: 하루(게임 날짜) ARENA_REWARD_DAILY판까지, 같은 상대와는 하루 ARENA_SAME_OPP_DAILY판까지 (2대2는 상대 팀 사람마다 — 한 명이라도 넘으면 없음).
//    이기면 ARENA_WIN_P, 지거나 비기면 ARENA_LOSE_P. 무효 판은 보상도 셈도 없다. 상대별 판 수는 무효가 아닌 판마다 오른다
//  - 칭호·주간 랭킹에 세는 승(「센 승」): 같은 상대 하루 한도 안의 판만 (부계정끼리 몰아 이기기로 칭호·주간 1위를 따지 못하게). 하루 보상 한도와는 상관없다
//  - 누적 승·패·무(내 기록)는 무효가 아닌 판을 모두 센다

/** 승수 칭호 (센 승 기준) */
export const ARENA_WIN_TITLES = [
  { wins: 10, id: "t_arena10", name: "눈밭 망나니" },
  { wins: 50, id: "t_arena50", name: "눈싸움 야차" },
  { wins: 200, id: "t_arena200", name: "설원의 저승사자" },
  { wins: 1_000, id: "t_arena1000", name: "눈보라 염라대왕" },
] as const;

/** 주간 승 수 1~3위 (다음 한 주 동안 칭호 + 포인트 — 12/3 주간 레이스 1위 1,000P의 1.5배) */
export const ARENA_WEEK_PRIZES = [
  { rank: 1, id: "t_arenaW1", title: "지난주 눈싸움 대마왕", points: 1_500 },
  { rank: 2, id: "t_arenaW2", title: "지난주 눈싸움 야차왕", points: 900 },
  { rank: 3, id: "t_arenaW3", title: "지난주 눈싸움 도깨비", points: 450 },
] as const;
export const ARENA_WEEK_TITLE_IDS: readonly string[] = ARENA_WEEK_PRIZES.map((p) => p.id);

/** 처음 주간 정리를 하는 주 (이 기능을 연 주 — 그 전 주는 건너뛴다) */
export const ARENA_FIRST_WEEK = "20261130";

/** 포인트 걸기 안 맡긴 돈을 돌려주는 시간 (결과가 안 온 판 — 실시간 서버가 경기 중 다시 켜졌을 때) */
export const ARENA_ESCROW_REFUND_MS = 30 * 60_000;
/** 판 기록 보관 */
export const ARENA_MATCH_TTL_SEC = 180 * 86_400;
export const ARENA_HISTORY_MAX = 50;
export const ARENA_RECENT_MAX = 500;
/** 포인트 걸기 기록 (관리자 같은 두 사람 보기 — 7일 보고 하루 여유) */
export const ARENA_STAKE_LOG_MS = 8 * 86_400_000;
export const ARENA_PAIR_WINDOW_MS = 7 * 86_400_000;
export const ARENA_PAIR_MIN = 3;
/** 하루 기록 (게임 날짜) 보관 */
export const ARENA_DAY_TTL_SEC = 2 * 86_400;

export const ARENA_REASON = {
  win: "arena:눈싸움 승리",
  lose: "arena:눈싸움 참가",
  draw: "arena:눈싸움 무승부",
  stake: "arena:포인트 걸기 맡김",
  prize: "arena:포인트 걸기 상금",
  back: "arena:포인트 걸기 돌려받음",
  week: "arena:눈싸움 주간 순위 보상",
} as const;

/** 경제 통계 칸 (관리자 경제 탭) */
export const ARENA_ECON = {
  earn: "earn:arena",
  stakeIn: "spend:arenaStake",
  stakeOut: "earn:arenaStake",
  back: "earn:arenaBack",
  burn: "burn:arenaStake",
  week: "earn:arenaWeek",
} as const;

export const ARENA_STAKE_AGE_MS = ARENA_STAKE_MIN_AGE_DAYS * 86_400_000;

/**
 * 포인트 걸기를 할 수 있는 계정인가 (가입 ARENA_STAKE_MIN_AGE_DAYS일 넘음). createdAt 0 = 기록 전 옛 계정 → 됨.
 * okAt = 되는 시각 (아직이면)
 */
export function stakeAgeOk(createdAt: number, now: number): { ok: boolean; okAt?: number } {
  if (!createdAt || createdAt + ARENA_STAKE_AGE_MS <= now) return { ok: true };
  return { ok: false, okAt: createdAt + ARENA_STAKE_AGE_MS };
}

export type ArenaOutcome = "win" | "loss" | "draw";
export function outcomeOf(team: ArenaTeam, win: ArenaTeam | -1): ArenaOutcome {
  return win === -1 ? "draw" : win === team ? "win" : "loss";
}

/**
 * 한 선수 참가 보상 (무효가 아닌 판). rewarded = 오늘 보상 받은 판 수, pairs = 이 판 상대마다 오늘 함께한 판 수 (이 판 전).
 * → p = 포인트, why = 없던 까닭 (하루 한도가 먼저), ranked = 센 승·패로 칠지 (같은 상대 한도 안)
 */
export function participation(outcome: ArenaOutcome, rewarded: number, pairs: readonly number[]): { p: number; why?: "day" | "opp"; ranked: boolean } {
  const ranked = pairs.every((n) => n < ARENA_SAME_OPP_DAILY);
  if (rewarded >= ARENA_REWARD_DAILY) return { p: 0, why: "day", ranked };
  if (!ranked) return { p: 0, why: "opp", ranked };
  return { p: outcome === "win" ? ARENA_WIN_P : ARENA_LOSE_P, ranked };
}

/** 센 승이 before → after로 오를 때 새로 닿은 칭호 (여러 개면 높은 것) */
export function winTitleCrossed(before: number, after: number): string | undefined {
  let id: string | undefined;
  for (const t of ARENA_WIN_TITLES) if (before < t.wins && after >= t.wins) id = t.id;
  return id;
}

/** 다음 승수 칭호 (다 땄으면 null) */
export function nextWinTitle(wins: number): { wins: number; id: string; name: string } | null {
  const t = ARENA_WIN_TITLES.find((x) => wins < x.wins);
  return t ? { wins: t.wins, id: t.id, name: t.name } : null;
}

/** 두 계정 쌍 키 (작은 id 먼저) */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** 게임 주(월요일 YYYYMMDD) → "2026-W49" (ISO 주 번호 — 월요일이 그 주의 시작이라 그대로 맞는다) */
export function weekLabel(week: string): string {
  const y = Number(week.slice(0, 4));
  const d = new Date(Date.UTC(y, Number(week.slice(4, 6)) - 1, Number(week.slice(6, 8))));
  // ISO: 그 주 목요일이 속한 해
  const thu = new Date(d.getTime() + 3 * 86_400_000);
  const iy = thu.getUTCFullYear();
  const jan4 = new Date(Date.UTC(iy, 0, 4));
  const w1 = jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86_400_000;
  const n = Math.floor((d.getTime() - w1) / (7 * 86_400_000)) + 1;
  return `${iy}-W${String(n).padStart(2, "0")}`;
}
