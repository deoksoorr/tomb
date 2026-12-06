import { findBan } from "../ban";
import { gameWeek } from "../gameDay";
import { staffAccountId } from "../staff";
import { getAccounts, NO_NAME } from "../store";
import type { ChampAvatar } from "../types";
import { champLookOf } from "../weeklyChamp";
import { DEEP_RACE_IDS, getDeepRace, type DeepRaceId } from "./race";
import { deepDuoOf } from "./raceRewards";
import { ensureDeepSettled, getDeepSettle, lastDepthRecord, type DeepWinner } from "./raceSettle";

// 12/5 레이스 창 [심해 레이스] 탭 (GET /api/deep/race · /api/deep/race/hall) — 회장님 독대 탭(lib/chairman/service chairRank)과 같은 짜임.
//  - 레이스마다 이번 주 1~3위(시상대 — 모습 포함)와 내 줄 (상은 1~3위뿐이라 4위부터 목록은 싣지 않는다)
//  - 운영자는 순위에 들지 않는다 (staff: true → 「운영자는 순위에 들지 않아요」). 정지 계정도 시상대에서 뺀다
//  - 행선지 창 카드의 「이번 주 내 레이스 순위」(lib/deep/service deepStatus weekRank)도 여기 myDeepRanks를 쓴다

/** 시상대 한 칸 */
export type DeepRaceTopRow = { rank: number; name: string; score: number; me: boolean; avatar?: ChampAvatar; /** 12/6 결재권자: 처치한 판이면 처치 시간 ms (처치한 사람은 늘 위 · 처치끼리는 짧은 순) */ killMs?: number };
export type DeepRaceBoard = { rows: DeepRaceTopRow[]; mine: { rank: number; score: number; killMs?: number } | null };
export type DeepRaceResponse = {
  week: string;
  boards: Record<DeepRaceId, DeepRaceBoard>;
  staff: boolean;
  /** 지난주 깊이 1위 기록 (칭호 「지난주 심해 ○○m」 이름 — 없으면 null) */
  lastDepth: number | null;
};

const PODIUM = 3;
const EXTRA = 10;
const CACHE_MS = 30_000;
type Board = { at: number; rows: (DeepRaceTopRow & { accountId: string })[] };
const rc = globalThis as typeof globalThis & { __tombDeepRaceRank?: Map<string, Board> };

/** 그 주 레이스 1~3위 (운영자·정지 제외, 이름·모습 — 인스턴스가 30초 기억) */
async function board(race: DeepRaceId, week: string, now: number): Promise<Board> {
  const cache = (rc.__tombDeepRaceRank ??= new Map());
  const key = `${race}:${week}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < CACHE_MS) return hit;
  const staffId = await staffAccountId();
  const top = (await getDeepRace().top(race, week, PODIUM + EXTRA)).filter((e) => e.score > 0 && e.accountId !== staffId);
  const banned = await Promise.all(top.map(async (e) => !!(await findBan(e.accountId, null).catch(() => null))));
  const list = top.filter((_, i) => !banned[i]).slice(0, PODIUM);
  const [sums, looks] = await Promise.all([list.length ? getAccounts().summaries(list.map((e) => e.accountId)) : [], Promise.all(list.map((e) => champLookOf(e.accountId, now).catch(() => null)))]);
  const b: Board = { at: now, rows: list.map((e, i) => ({ rank: i + 1, accountId: e.accountId, name: sums[i]?.name ?? NO_NAME, score: e.score, me: false, ...(e.killMs !== undefined ? { killMs: e.killMs } : {}), ...(looks[i] ? { avatar: looks[i] } : {}) })) };
  cache.set(key, b);
  return b;
}

/** 시험·로컬 도우미: 순위·명예의 전당 기억을 지운다 */
export function resetDeepRankCache(): void {
  rc.__tombDeepRaceRank?.clear();
  delete (globalThis as { __tombDeepHall?: unknown }).__tombDeepHall;
}

/** 내 이번 주 순위 (레이스마다 — 시상대 안이면 그 순위, 아니면 저장소 순위. 운영자는 null) */
type MyRank = { rank: number; score: number; killMs?: number };
export async function myDeepRanks(me: string, now = Date.now()): Promise<Record<DeepRaceId, MyRank | null>> {
  const week = gameWeek(now);
  const out = {} as Record<DeepRaceId, MyRank | null>;
  const staffId = await staffAccountId();
  if (staffId === me) {
    for (const r of DEEP_RACE_IDS) out[r] = null;
    return out;
  }
  await Promise.all(
    DEEP_RACE_IDS.map(async (r) => {
      const [b, raw, st] = await Promise.all([board(r, week, now), getDeepRace().mine(r, week, me), staffId ? getDeepRace().mine(r, week, staffId) : null]);
      const hit = b.rows.find((x) => x.accountId === me);
      // 시상대 밖이면 저장소 순위 (보드는 30초 기억이라 방금 낸 기록은 저장소가 더 새것). 운영자 기록도 저장소에는 있어서 내 위면 한 칸 뺀다
      const kill = (k?: number) => (k !== undefined ? { killMs: k } : {});
      out[r] = hit ? { rank: hit.rank, score: hit.score, ...kill(hit.killMs) } : raw && raw.score > 0 ? { rank: raw.rank - (st && st.rank < raw.rank ? 1 : 0), score: raw.score, ...kill(raw.killMs) } : null;
    }),
  );
  return out;
}

export async function deepRaceRank(me: string | null, now = Date.now()): Promise<DeepRaceResponse> {
  await ensureDeepSettled(now);
  const week = gameWeek(now);
  const staff = !!me && (await staffAccountId()) === me;
  const [mine, lastDepth, ...boards] = await Promise.all([me && !staff ? myDeepRanks(me, now) : null, lastDepthRecord(now).catch(() => null), ...DEEP_RACE_IDS.map((r) => board(r, week, now))]);
  const out = {} as Record<DeepRaceId, DeepRaceBoard>;
  DEEP_RACE_IDS.forEach((r, i) => {
    out[r] = { rows: boards[i].rows.map(({ accountId, ...x }) => ({ ...x, me: accountId === me })), mine: mine?.[r] ?? null };
  });
  return { week, boards: out, staff, lastDepth };
}

// ── 명예의 전당 ──

/** 한 줄: 지난 한 주 그 레이스 1위 (duo = 두 레이스 모두 1위 — score = 깊이, boss = 피해량) */
export type DeepHallRow = { week: string; key: DeepRaceId | "duo"; name: string; score: number; boss?: number };
export type DeepHallResponse = { rows: DeepHallRow[]; lastDepth: number | null };

const HALL_WEEKS = 52;
const HALL_CACHE_MS = 60_000;
const gh = globalThis as typeof globalThis & { __tombDeepHall?: { week: string; at: number; v: DeepHallResponse } };

export async function deepRaceHall(now = Date.now()): Promise<DeepHallResponse> {
  await ensureDeepSettled(now);
  const week = gameWeek(now);
  const hit = gh.__tombDeepHall;
  if (hit && hit.week === week && now - hit.at < HALL_CACHE_MS) return hit.v;
  const recs = await getDeepSettle().hall(HALL_WEEKS);
  const wins = recs.flatMap((rec): { week: string; key: DeepRaceId | "duo"; w: DeepWinner; b?: DeepWinner }[] => {
    if (deepDuoOf(rec.ranks)) return [{ week: rec.week, key: "duo", w: rec.ranks.dive[0], b: rec.ranks.trench[0] }];
    return DEEP_RACE_IDS.flatMap((r) => (rec.ranks[r][0] ? [{ week: rec.week, key: r, w: rec.ranks[r][0] }] : []));
  });
  const ids = [...new Set(wins.map((x) => x.w.accountId))];
  const sums = ids.length ? await getAccounts().summaries(ids) : [];
  const names = new Map(ids.map((id, i) => [id, sums[i]?.name]));
  const v: DeepHallResponse = {
    rows: wins.map(({ week: wk, key, w, b }) => ({ week: wk, key, name: names.get(w.accountId) || w.name || NO_NAME, score: w.score, ...(b ? { boss: b.score } : {}) })),
    lastDepth: await lastDepthRecord(now).catch(() => null),
  };
  gh.__tombDeepHall = { week, at: now, v };
  return v;
}

// ── 관리자 순위 빼기 (눈싸움 arenaUnrank와 같다 — 점검 계정을 이번 주 심해 레이스 두 곳에서 지운다. 운영에서도 된다) ──

export async function deepUnrank(acct: string, now = Date.now()): Promise<Record<DeepRaceId, boolean>> {
  const week = gameWeek(now);
  const out = {} as Record<DeepRaceId, boolean>;
  for (const r of DEEP_RACE_IDS) out[r] = await getDeepRace().remove(r, week, acct);
  resetDeepRankCache();
  return out;
}
