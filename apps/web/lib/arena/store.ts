import type { Redis } from "@upstash/redis";
import { nanoid } from "nanoid";
import {
  ARENA_LOSE_P,
  ARENA_REWARD_DAILY,
  ARENA_SAME_OPP_DAILY,
  ARENA_STAKE_DAILY_CAP,
  ARENA_WIN_P,
  arenaStakeBurn,
  arenaStakePayout,
  type ArenaPay,
  type ArenaResultBody,
  type ArenaTeam,
} from "@tomb/protocol";
import { WALLET_MAX } from "../economy";
import { env } from "../env";
import { redisClient } from "../redisUsage";
import { getAccounts } from "../store";
import { econKeyFor, kstDay, WEEK_RANK_TTL_SEC, WEEK_TIE_SCALE } from "../store/accounts";
import type { MemoryAccounts } from "../store/accounts-memory";
import { K } from "../store/keys";
import { getTitleStats, titleStatsKey, type MemoryTitleStats } from "../store/titleStats";
import { ECON_TTL_SEC } from "../store/types";
import {
  ARENA_DAY_TTL_SEC,
  ARENA_ECON,
  ARENA_HISTORY_MAX,
  ARENA_MATCH_TTL_SEC,
  ARENA_REASON,
  ARENA_RECENT_MAX,
  ARENA_STAKE_AGE_MS,
  ARENA_STAKE_LOG_MS,
  ARENA_WIN_TITLES,
  outcomeOf,
  participation,
  winTitleCrossed,
} from "./rules";

// 12/3 눈싸움 배틀존 저장소. 실시간 서버가 서명해 보낸 경기 시작·끝만 여기까지 온다 (app/api/internal/arena).
// 포인트 걸기 맡기기와 결과 정산은 각각 Lua 하나로 (메모리는 await 없이 한 번에): 두 번 와도 한 번만 주고, 맡긴 돈은 정산·돌려주기 중 한 번만 나간다.
//
// Redis 키
//  - arena:m:{판}            STRING 판 기록 JSON (ArenaMatchRecord — 정산 끝 표시를 겸한다: 있으면 같은 답을 돌려준다). 180일
//  - arena:esc:{판}          STRING 맡긴 포인트 `빨강|파랑|건 포인트|맡긴 시각` (정산·돌려주기에서 지운다). 2일
//  - arena:escs              ZSET   판 → 맡긴 시각 (결과가 안 온 판을 30분 뒤 돌려주려고 훑는다)
//  - arena:d:{날짜}:{계정}   HASH   n(끝낸 판) · r(보상 받은 판) · s(건 포인트 합) · o:{상대}(그 상대와 함께한 판). 게임 날짜, 2일
//  - arena:st:{계정}         HASH   w · l · d (누적 승·패·무)
//  - arena:h:{계정}          LIST   최근 판 id (50)
//  - arena:recent            LIST   최근 판 id (500)
//  - arena:stakes            ZSET   `판|빨강|파랑|건 포인트|이긴 쪽(0 빨강·1 파랑·-1 무승부)` → 시각 (관리자 같은 두 사람 보기, 8일)
//  - arena:wk:{주}           ZSET   계정 → 그 주 센 승 (+ 동점 정리 소수부 — 먼저 달성한 사람이 위). 3주
//  - arena:wkl:{주}          HASH   계정 → 그 주 센 패. 3주
//  - arena:wset:{주}         STRING 주간 정리 기록 JSON (1~3위 — 처음 정한 것만). 400일
//  - arena:wpay:{주}:{계정}  STRING 주간 보상 지급 표시 (한 번만). 60일
//  - arena:wlock:{주}        STRING 주간 정리 잠금 (60초)
//  - titles:stats:{계정}     HASH   arenaW (센 승 — 승수 칭호)
//  - 포인트: acct·ledger·econ (지갑에만 — 모은 포인트·포인트 랭킹엔 넣지 않는다. 경제 통계 earn:arena · spend:arenaStake · earn:arenaStake · earn:arenaBack · burn:arenaStake · earn:arenaWeek)

export const arenaKeys = {
  match: (id: string) => `arena:m:${id}`,
  esc: (id: string) => `arena:esc:${id}`,
  escs: "arena:escs",
  day: (day: string, acct: string) => `arena:d:${day}:${acct}`,
  stats: (acct: string) => `arena:st:${acct}`,
  hist: (acct: string) => `arena:h:${acct}`,
  recent: "arena:recent",
  stakes: "arena:stakes",
  week: (week: string) => `arena:wk:${week}`,
  weekLoss: (week: string) => `arena:wkl:${week}`,
  weekSettle: (week: string) => `arena:wset:${week}`,
  weekPay: (week: string, acct: string) => `arena:wpay:${week}:${acct}`,
  weekLock: (week: string) => `arena:wlock:${week}`,
};
const ESC_TTL_SEC = 2 * 86_400;
const WEEK_SETTLE_TTL_SEC = 400 * 86_400;
const WEEK_PAY_TTL_SEC = 60 * 86_400;
const LOCK_SEC = 60;

export type ArenaStartIn = { id: string; a: string; b: string; stake: number; now: number; day: string };
export type ArenaStartFail = "stakeAge" | "stakeCap" | "stakePoints" | "web";
export type ArenaStartOut = { ok: true } | { ok: false; why: ArenaStartFail; who?: string };
/** 판 기록 (esc: 0 = 걸기 없음·정상, 1 = 걸기 판인데 맡긴 기록 없음, 2 = 맡긴 기록이 다른 판 것이라 손대지 않음) */
export type ArenaMatchRecord = Omit<ArenaResultBody, never> & { done: number; pay: Record<string, ArenaPay>; esc?: number };
export type ArenaSettled = { fresh: boolean; rec: ArenaMatchRecord };
export type ArenaEscrow = { id: string; a: string; b: string; stake: number; at: number };
export type ArenaStakeLog = { id: string; a: string; b: string; stake: number; w: number; at: number };
export type ArenaMeRaw = { w: number; l: number; d: number; played: number; rewarded: number; staked: number; weekWins: number; weekRank: number | null; titleWins: number };
export type ArenaWeekRow = { accountId: string; wins: number; losses: number };
export type ArenaWeekWinner = { rank: number; accountId: string; name: string; wins: number; losses: number; points: number; title: string };
export type ArenaWeekSettle = { week: string; at: number; ranks: ArenaWeekWinner[] };

export interface ArenaStore {
  /** 포인트 걸기 맡기기 (1대1, stake > 0). 같은 판·같은 두 사람이 다시 오면 그대로 ok (이미 맡겼다) */
  start(x: ArenaStartIn): Promise<ArenaStartOut>;
  /** 경기 결과 정산 (판마다 한 번 — 다시 오면 처음 기록 그대로, fresh = false). noRank = 주간 랭킹에 넣지 않는 계정 (운영자) */
  settle(body: ArenaResultBody, now: number, day: string, week: string, noRank?: readonly string[]): Promise<ArenaSettled>;
  /** before 전에 맡긴, 아직 정산 안 된 걸기 (많아야 limit개) */
  dueEscrows(before: number, limit: number): Promise<ArenaEscrow[]>;
  /** 결과가 안 온 걸기를 두 사람에게 돌려준다 (맡긴 시각이 before 전일 때만, 한 번만) */
  refundEscrow(e: ArenaEscrow, before: number, now: number): Promise<boolean>;
  me(acct: string, day: string, week: string): Promise<ArenaMeRaw>;
  /** 그 주 센 승 순위 (동점은 먼저 달성한 사람이 위) */
  weekTop(week: string, n: number): Promise<ArenaWeekRow[]>;
  match(id: string): Promise<ArenaMatchRecord | null>;
  recent(n: number): Promise<ArenaMatchRecord[]>;
  history(acct: string, n: number): Promise<ArenaMatchRecord[]>;
  stakeLog(since: number): Promise<ArenaStakeLog[]>;
  getWeekSettle(week: string): Promise<ArenaWeekSettle | null>;
  /** 처음 정한 것만 남긴다 (이미 있으면 false) */
  createWeekSettle(rec: ArenaWeekSettle): Promise<boolean>;
  /** 주간 보상 포인트 (표시로 한 번만 — 이미 줬으면 null, 아니면 들어간 포인트) */
  payWeek(week: string, acct: string, points: number, now: number): Promise<number | null>;
  lock(week: string): Promise<boolean>;
  unlock(week: string): Promise<void>;
  /** 개발 전용: 가입 시각 바꾸기 */
  devAge(acct: string, createdAt: number): Promise<void>;
  /** 12/4 관리자: 그 주 랭킹에서 뺀다 (점검 계정 — 승·패 기록·포인트는 그대로). 있었으면 true */
  unrank(week: string, acct: string): Promise<boolean>;
}

/** 판 기록 JSON 앞부분 (pay·esc는 저장소가 붙인다 — 끝 「}」를 뺀 것) */
export function recordPrefix(b: ArenaResultBody, now: number): string {
  const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 40);
  const rec = {
    id: b.id,
    mode: b.mode,
    ch: b.ch,
    stake: b.stake,
    teams: b.teams,
    names: [b.names[0].map(clean), b.names[1].map(clean)],
    win: b.win,
    sc: b.sc,
    rounds: b.rounds,
    why: b.why,
    at: b.at,
    end: b.end,
    done: now,
  };
  return JSON.stringify(rec).slice(0, -1);
}

/** 선수 목록 [계정, 팀, 상대들] (빨강 먼저) */
export function playersOf(b: Pick<ArenaResultBody, "teams">): { id: string; team: ArenaTeam; opps: string[] }[] {
  return ([0, 1] as const).flatMap((t) => b.teams[t].map((id) => ({ id, team: t, opps: b.teams[t === 0 ? 1 : 0] })));
}

const parseRec = (raw: unknown): ArenaMatchRecord | null => {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "object") return raw as ArenaMatchRecord;
  try {
    return JSON.parse(String(raw)) as ArenaMatchRecord;
  } catch {
    return null;
  }
};
const parseEsc = (id: string, raw: unknown): ArenaEscrow | null => {
  const m = raw === null || raw === undefined ? null : /^([^|]+)\|([^|]+)\|(\d+)\|(\d+)$/.exec(String(raw));
  return m ? { id, a: m[1], b: m[2], stake: Number(m[3]), at: Number(m[4]) } : null;
};
const parseStakeLog = (member: string, at: number): ArenaStakeLog | null => {
  const m = /^([^|]+)\|([^|]+)\|([^|]+)\|(\d+)\|(-?\d)$/.exec(member);
  return m ? { id: m[1], a: m[2], b: m[3], stake: Number(m[4]), w: Number(m[5]), at } : null;
};
/** zrange withScores 결과 ([멤버, 점수, …] 또는 [{member, score}]) → 쌍 */
function zpairs(raw: unknown): [string, number][] {
  const a = Array.isArray(raw) ? raw : [];
  if (a.length && typeof a[0] === "object" && a[0] !== null && "member" in (a[0] as object))
    return (a as { member: unknown; score: unknown }[]).map((x) => [String(x.member), Number(x.score)]);
  const out: [string, number][] = [];
  for (let i = 0; i + 1 < a.length; i += 2) out.push([String(a[i]), Number(a[i + 1])]);
  return out;
}

// ── 메모리 (로컬·시험) — RedisArena Lua와 같은 규칙, 모든 쓰기는 await 없이 한 번에 ──
type MemDay = Map<string, number>;
export class MemoryArena implements ArenaStore {
  private matches = new Map<string, ArenaMatchRecord>();
  private escrows = new Map<string, ArenaEscrow>();
  private days = new Map<string, MemDay>();
  private stats = new Map<string, { w: number; l: number; d: number }>();
  private weeks = new Map<string, Map<string, { wins: number; at: number; seq: number }>>();
  private weekLoss = new Map<string, Map<string, number>>();
  private hist = new Map<string, string[]>();
  private recentIds: string[] = [];
  private stakes: ArenaStakeLog[] = [];
  private settles = new Map<string, ArenaWeekSettle>();
  private paid = new Set<string>();
  private locks = new Map<string, number>();
  private seq = 0;

  private acc = () => getAccounts() as unknown as MemoryAccounts;
  private dayOf(day: string, acct: string): MemDay {
    const k = `${day}:${acct}`;
    let d = this.days.get(k);
    if (!d) this.days.set(k, (d = new Map()));
    return d;
  }

  async start(x: ArenaStartIn): Promise<ArenaStartOut> {
    if (this.matches.has(x.id)) return { ok: false, why: "web" };
    const cur = this.escrows.get(x.id);
    if (cur) return cur.a === x.a && cur.b === x.b && cur.stake === x.stake ? { ok: true } : { ok: false, why: "web" };
    const acc = this.acc();
    const ids = [x.a, x.b];
    const cutoff = x.now - ARENA_STAKE_AGE_MS;
    for (const id of ids) {
      const p = acc.arenaPeek(id);
      if (!p.exists || p.createdAt > cutoff) return { ok: false, why: "stakeAge", who: id };
    }
    for (const id of ids) if ((this.dayOf(x.day, id).get("s") ?? 0) + x.stake > ARENA_STAKE_DAILY_CAP) return { ok: false, why: "stakeCap", who: id };
    for (const id of ids) if (acc.arenaPeek(id).points < x.stake) return { ok: false, why: "stakePoints", who: id };
    for (const id of ids) {
      acc.arenaMove(id, -x.stake, ARENA_ECON.stakeIn, ARENA_REASON.stake, x.now);
      const d = this.dayOf(x.day, id);
      d.set("s", (d.get("s") ?? 0) + x.stake);
    }
    this.escrows.set(x.id, { id: x.id, a: x.a, b: x.b, stake: x.stake, at: x.now });
    return { ok: true };
  }

  async settle(body: ArenaResultBody, now: number, day: string, week: string, noRank: readonly string[] = []): Promise<ArenaSettled> {
    const done = this.matches.get(body.id);
    if (done) return { fresh: false, rec: done };
    const acc = this.acc();
    const ts = getTitleStats() as Partial<MemoryTitleStats>;
    const players = playersOf(body);
    const pay: Record<string, ArenaPay> = {};
    for (const pl of players) pay[pl.id] = { p: 0, s: 0 };
    if (body.why === "void") {
      for (const pl of players) pay[pl.id].why = "void";
    } else {
      for (const pl of players) {
        const d = this.dayOf(day, pl.id);
        const out = outcomeOf(pl.team, body.win);
        const r = participation(out, d.get("r") ?? 0, pl.opps.map((q) => d.get(`o:${q}`) ?? 0));
        const pp = pay[pl.id];
        if (r.why) pp.why = r.why;
        else {
          pp.p = acc.arenaMove(pl.id, r.p, ARENA_ECON.earn, out === "win" ? ARENA_REASON.win : out === "draw" ? ARENA_REASON.draw : ARENA_REASON.lose, now);
          d.set("r", (d.get("r") ?? 0) + 1);
        }
        d.set("n", (d.get("n") ?? 0) + 1);
        for (const q of pl.opps) d.set(`o:${q}`, (d.get(`o:${q}`) ?? 0) + 1);
        const st = this.stats.get(pl.id) ?? { w: 0, l: 0, d: 0 };
        if (out === "win") st.w++;
        else if (out === "loss") st.l++;
        else st.d++;
        this.stats.set(pl.id, st);
        pp.wins = st.w;
        if (r.ranked && out === "win") {
          if (noRank.includes(pl.id)) {
            const tw = typeof ts.bumpArena === "function" ? ts.bumpArena(pl.id) : 0;
            const t = tw ? winTitleCrossed(tw - 1, tw) : undefined;
            if (t) pp.title = t;
            continue;
          }
          const wk = this.weeks.get(week) ?? new Map();
          this.weeks.set(week, wk);
          const cur = wk.get(pl.id);
          wk.set(pl.id, { wins: (cur?.wins ?? 0) + 1, at: now, seq: ++this.seq });
          const tw = typeof ts.bumpArena === "function" ? ts.bumpArena(pl.id) : 0;
          const t = tw ? winTitleCrossed(tw - 1, tw) : undefined;
          if (t) pp.title = t;
        } else if (r.ranked && out === "loss" && !noRank.includes(pl.id)) {
          const wl = this.weekLoss.get(week) ?? new Map();
          this.weekLoss.set(week, wl);
          wl.set(pl.id, (wl.get(pl.id) ?? 0) + 1);
        }
      }
    }
    let esc = 0;
    if (body.stake > 0) {
      const e = this.escrows.get(body.id);
      const ia = e ? players.find((p) => p.id === e.a) : undefined;
      const ib = e ? players.find((p) => p.id === e.b) : undefined;
      if (!e) esc = 1;
      else if (!ia || !ib || e.stake !== body.stake) esc = 2;
      else {
        const winner = body.why === "win" ? (ia.team === body.win ? ia : ib) : null;
        if (winner) {
          pay[winner.id].s = acc.arenaMove(winner.id, arenaStakePayout(e.stake), ARENA_ECON.stakeOut, ARENA_REASON.prize, now);
          acc.arenaStat(winner.id, ARENA_ECON.burn, arenaStakeBurn(e.stake), now);
        } else for (const pl of [ia, ib]) pay[pl.id].back = acc.arenaMove(pl.id, e.stake, ARENA_ECON.back, ARENA_REASON.back, now);
        this.escrows.delete(body.id);
        if (body.why !== "void") {
          this.stakes.push({ id: body.id, a: e.a, b: e.b, stake: e.stake, w: winner ? (winner === ia ? 0 : 1) : -1, at: now });
          this.stakes = this.stakes.filter((s) => s.at >= now - ARENA_STAKE_LOG_MS);
        }
      }
    }
    for (const id of Object.keys(pay)) if (pay[id].back === 0) delete pay[id].back;
    const rec = { ...(JSON.parse(`${recordPrefix(body, now)}}`) as ArenaResultBody & { done: number }), pay, esc };
    this.matches.set(body.id, rec);
    for (const pl of players) this.hist.set(pl.id, [body.id, ...(this.hist.get(pl.id) ?? [])].slice(0, ARENA_HISTORY_MAX));
    this.recentIds = [body.id, ...this.recentIds].slice(0, ARENA_RECENT_MAX);
    return { fresh: true, rec };
  }

  async dueEscrows(before: number, limit: number): Promise<ArenaEscrow[]> {
    return [...this.escrows.values()].filter((e) => e.at <= before).sort((x, y) => x.at - y.at).slice(0, limit).map((e) => ({ ...e }));
  }
  async refundEscrow(e: ArenaEscrow, before: number, now: number): Promise<boolean> {
    const cur = this.escrows.get(e.id);
    if (!cur || cur.a !== e.a || cur.b !== e.b || cur.stake !== e.stake || cur.at > before) return false;
    const acc = this.acc();
    for (const id of [cur.a, cur.b]) acc.arenaMove(id, cur.stake, ARENA_ECON.back, ARENA_REASON.back, now);
    this.escrows.delete(e.id);
    return true;
  }
  async me(acct: string, day: string, week: string): Promise<ArenaMeRaw> {
    const st = this.stats.get(acct) ?? { w: 0, l: 0, d: 0 };
    const d = this.days.get(`${day}:${acct}`);
    const top = await this.weekTop(week, Number.MAX_SAFE_INTEGER);
    const i = top.findIndex((r) => r.accountId === acct);
    const ts = await getTitleStats().get(acct);
    return { ...st, played: d?.get("n") ?? 0, rewarded: d?.get("r") ?? 0, staked: d?.get("s") ?? 0, weekWins: i >= 0 ? top[i].wins : 0, weekRank: i >= 0 ? i : null, titleWins: ts.arenaW ?? 0 };
  }
  async weekTop(week: string, n: number): Promise<ArenaWeekRow[]> {
    const wk = this.weeks.get(week);
    if (!wk) return [];
    const wl = this.weekLoss.get(week);
    return [...wk]
      .sort((x, y) => y[1].wins - x[1].wins || x[1].at - y[1].at || x[1].seq - y[1].seq)
      .slice(0, n)
      .map(([accountId, v]) => ({ accountId, wins: v.wins, losses: wl?.get(accountId) ?? 0 }));
  }
  async match(id: string) {
    return this.matches.get(id) ?? null;
  }
  async recent(n: number) {
    return this.recentIds.slice(0, n).flatMap((id) => this.matches.get(id) ?? []);
  }
  async history(acct: string, n: number) {
    return (this.hist.get(acct) ?? []).slice(0, n).flatMap((id) => this.matches.get(id) ?? []);
  }
  async stakeLog(since: number) {
    return this.stakes.filter((s) => s.at >= since).map((s) => ({ ...s }));
  }
  async getWeekSettle(week: string) {
    return this.settles.get(week) ?? null;
  }
  async createWeekSettle(rec: ArenaWeekSettle) {
    if (this.settles.has(rec.week)) return false;
    this.settles.set(rec.week, rec);
    return true;
  }
  async payWeek(week: string, acct: string, points: number, now: number) {
    const mark = `${week}:${acct}`;
    if (this.paid.has(mark)) return null;
    this.paid.add(mark);
    return this.acc().arenaMove(acct, points, ARENA_ECON.week, ARENA_REASON.week, now);
  }
  async lock(week: string) {
    const now = Date.now();
    if ((this.locks.get(week) ?? 0) > now) return false;
    this.locks.set(week, now + LOCK_SEC * 1000);
    return true;
  }
  async unlock(week: string) {
    this.locks.delete(week);
  }
  async devAge(acct: string, createdAt: number) {
    this.acc().arenaDevAge(acct, createdAt);
  }
  async unrank(week: string, acct: string) {
    this.weekLoss.get(week)?.delete(acct);
    return this.weeks.get(week)?.delete(acct) ?? false;
  }
}

// ── Redis ──
// 포인트 넣기 (지갑에만 — 상한에서 잘림, 모은 포인트는 개편 전 계정만 지금 잔액에서 시작). MemoryAccounts.arenaMove와 같은 규칙
const MOVE_FN = `
local function entry(nowS, amount, reason)
  return '{"at":' .. nowS .. ',"amount":' .. amount .. ',"reason":"' .. reason .. '"}'
end
local function give(acct, ledger, econ, amount, field, reason, nowS)
  local before = tonumber(redis.call('HGET', acct, 'points') or '0')
  local bal = math.min(${WALLET_MAX}, before + amount)
  local got = bal - before
  if got <= 0 then return 0 end
  redis.call('HINCRBY', acct, 'points', got)
  redis.call('HSETNX', acct, 'lifetime', before)
  redis.call('LPUSH', ledger, entry(nowS, got, reason))
  redis.call('LTRIM', ledger, 0, 99)
  redis.call('HINCRBY', econ, field, got)
  redis.call('EXPIRE', econ, ${ECON_TTL_SEC})
  return got
end
`;

// KEYS: match, esc, escs, acctA, acctB, ledgerA, ledgerB, econA, econB, dayA, dayB
// ARGV: 판, 빨강, 파랑, 건 포인트, now, 가입 기준 시각(이보다 늦게 가입하면 안 됨), 하루 상한
// → {1} | {-1 나이, 몇 번째} | {-2 상한, 몇 번째} | {-3 포인트, 몇 번째} | {-9} 이미 끝난 판·다른 걸기
const START_LUA = `
if redis.call('EXISTS', KEYS[1]) == 1 then return {-9} end
local stake = tonumber(ARGV[4])
local prefix = ARGV[2] .. '|' .. ARGV[3] .. '|' .. ARGV[4] .. '|'
local cur = redis.call('GET', KEYS[2])
if cur then
  if string.sub(cur, 1, #prefix) == prefix then return {1} end
  return {-9}
end
local cutoff = tonumber(ARGV[6])
for i = 1, 2 do
  local c = redis.call('HMGET', KEYS[3 + i], 'createdAt', 'name')
  if not c[1] and not c[2] then return {-1, i} end
  if (tonumber(c[1] or '0') or 0) > cutoff then return {-1, i} end
end
for i = 1, 2 do
  if tonumber(redis.call('HGET', KEYS[9 + i], 's') or '0') + stake > tonumber(ARGV[7]) then return {-2, i} end
end
for i = 1, 2 do
  if tonumber(redis.call('HGET', KEYS[3 + i], 'points') or '0') < stake then return {-3, i} end
end
for i = 1, 2 do
  redis.call('HINCRBY', KEYS[3 + i], 'points', -stake)
  redis.call('LPUSH', KEYS[5 + i], '{"at":' .. ARGV[5] .. ',"amount":-' .. ARGV[4] .. ',"reason":"${ARENA_REASON.stake}"}')
  redis.call('LTRIM', KEYS[5 + i], 0, 99)
  redis.call('HINCRBY', KEYS[7 + i], '${ARENA_ECON.stakeIn}', stake)
  redis.call('EXPIRE', KEYS[7 + i], ${ECON_TTL_SEC})
  redis.call('HINCRBY', KEYS[9 + i], 's', stake)
  redis.call('EXPIRE', KEYS[9 + i], ${ARENA_DAY_TTL_SEC})
end
redis.call('SET', KEYS[2], prefix .. ARGV[5], 'EX', ${ESC_TTL_SEC})
redis.call('ZADD', KEYS[3], ARGV[5], ARGV[1])
return {1}
`;

const crossedLua = `
local function crossed(a, b)
  local t = false
${ARENA_WIN_TITLES.map((t) => `  if a < ${t.wins} and b >= ${t.wins} then t = '${t.id}' end`).join("\n")}
  return t
end
`;

// KEYS: match, esc, escs, week, weekLoss, recent, stakes, 그리고 선수마다 [acct, ledger, econ, day, stats, titleStats, hist]
// ARGV: 판, now, 선수 수, why, win, 건 포인트, 상금, 소각, 기록 앞부분, 그리고 선수마다 [계정, 팀, 상대들(쉼표), 주간 랭킹 뺌(1 = 운영자)]
// → {0, 기록} 이미 정산 | {1, 기록}
const SETTLE_LUA = `${MOVE_FN}${crossedLua}
local done = redis.call('GET', KEYS[1])
if done then return {0, done} end
local nowS = ARGV[2]
local now = tonumber(nowS)
local n = tonumber(ARGV[3])
local why = ARGV[4]
local win = tonumber(ARGV[5])
local stake = tonumber(ARGV[6])
local P, S, B, W, WINS, T = {}, {}, {}, {}, {}, {}
local ids, teams = {}, {}
for i = 1, n do
  P[i], S[i], B[i], W[i], WINS[i], T[i] = 0, 0, 0, false, false, false
  ids[i] = ARGV[10 + 4 * (i - 1)]
  teams[i] = tonumber(ARGV[11 + 4 * (i - 1)])
end
local function kb(i) return 7 + 7 * (i - 1) end
if why == 'void' then
  for i = 1, n do W[i] = 'void' end
else
  for i = 1, n do
    local k = kb(i)
    local day = KEYS[k + 4]
    local opps = ARGV[12 + 4 * (i - 1)]
    local noRank = ARGV[13 + 4 * (i - 1)] == '1'
    local rewarded = tonumber(redis.call('HGET', day, 'r') or '0')
    local ranked = true
    for q in string.gmatch(opps, '[^,]+') do
      if tonumber(redis.call('HGET', day, 'o:' .. q) or '0') >= ${ARENA_SAME_OPP_DAILY} then ranked = false end
    end
    local out = 'draw'
    if win ~= -1 then
      if win == teams[i] then out = 'win' else out = 'loss' end
    end
    if rewarded >= ${ARENA_REWARD_DAILY} then W[i] = 'day'
    elseif not ranked then W[i] = 'opp'
    else
      local pts, reason = ${ARENA_LOSE_P}, '${ARENA_REASON.lose}'
      if out == 'win' then pts, reason = ${ARENA_WIN_P}, '${ARENA_REASON.win}' elseif out == 'draw' then reason = '${ARENA_REASON.draw}' end
      P[i] = give(KEYS[k + 1], KEYS[k + 2], KEYS[k + 3], pts, '${ARENA_ECON.earn}', reason, nowS)
      redis.call('HINCRBY', day, 'r', 1)
    end
    redis.call('HINCRBY', day, 'n', 1)
    for q in string.gmatch(opps, '[^,]+') do redis.call('HINCRBY', day, 'o:' .. q, 1) end
    redis.call('EXPIRE', day, ${ARENA_DAY_TTL_SEC})
    local f = 'd'
    if out == 'win' then f = 'w' elseif out == 'loss' then f = 'l' end
    redis.call('HINCRBY', KEYS[k + 5], f, 1)
    WINS[i] = tonumber(redis.call('HGET', KEYS[k + 5], 'w') or '0')
    if ranked and out == 'win' and noRank then
      local tw = redis.call('HINCRBY', KEYS[k + 6], 'arenaW', 1)
      T[i] = crossed(tw - 1, tw)
    elseif ranked and out == 'win' then
      local cur = math.floor(tonumber(redis.call('ZSCORE', KEYS[4], ids[i]) or '0'))
      redis.call('ZADD', KEYS[4], string.format('%.17g', cur + 1 + (${WEEK_TIE_SCALE} - now) / ${WEEK_TIE_SCALE}), ids[i])
      redis.call('EXPIRE', KEYS[4], ${WEEK_RANK_TTL_SEC})
      local tw = redis.call('HINCRBY', KEYS[k + 6], 'arenaW', 1)
      T[i] = crossed(tw - 1, tw)
    elseif ranked and out == 'loss' and not noRank then
      redis.call('HINCRBY', KEYS[5], ids[i], 1)
      redis.call('EXPIRE', KEYS[5], ${WEEK_RANK_TTL_SEC})
    end
  end
end
local esc = 0
if stake > 0 then
  local e = redis.call('GET', KEYS[2])
  if not e then esc = 1
  else
    local ea, eb, es = string.match(e, '^([^|]+)|([^|]+)|(%d+)|')
    local ia, ib = false, false
    for i = 1, n do
      if ids[i] == ea then ia = i end
      if ids[i] == eb then ib = i end
    end
    if not ia or not ib or tonumber(es) ~= stake then esc = 2
    else
      local wi = false
      if why == 'win' then
        if teams[ia] == win then wi = ia else wi = ib end
      end
      if wi then
        local k = kb(wi)
        S[wi] = give(KEYS[k + 1], KEYS[k + 2], KEYS[k + 3], tonumber(ARGV[7]), '${ARENA_ECON.stakeOut}', '${ARENA_REASON.prize}', nowS)
        redis.call('HINCRBY', KEYS[k + 3], '${ARENA_ECON.burn}', tonumber(ARGV[8]))
      else
        for _, i in ipairs({ia, ib}) do
          local k = kb(i)
          B[i] = give(KEYS[k + 1], KEYS[k + 2], KEYS[k + 3], stake, '${ARENA_ECON.back}', '${ARENA_REASON.back}', nowS)
        end
      end
      redis.call('DEL', KEYS[2])
      redis.call('ZREM', KEYS[3], ARGV[1])
      if why ~= 'void' then
        local wc = '-1'
        if wi == ia then wc = '0' elseif wi == ib then wc = '1' end
        redis.call('ZADD', KEYS[7], nowS, ARGV[1] .. '|' .. ea .. '|' .. eb .. '|' .. es .. '|' .. wc)
        redis.call('ZREMRANGEBYSCORE', KEYS[7], '-inf', '(' .. (now - ${ARENA_STAKE_LOG_MS}))
      end
    end
  end
end
local parts = {}
for i = 1, n do
  local s = '"' .. ids[i] .. '":{"p":' .. P[i] .. ',"s":' .. S[i]
  if B[i] > 0 then s = s .. ',"back":' .. B[i] end
  if W[i] then s = s .. ',"why":"' .. W[i] .. '"' end
  if WINS[i] then s = s .. ',"wins":' .. WINS[i] end
  if T[i] then s = s .. ',"title":"' .. T[i] .. '"' end
  parts[#parts + 1] = s .. '}'
  local h = KEYS[kb(i) + 7]
  redis.call('LPUSH', h, ARGV[1])
  redis.call('LTRIM', h, 0, ${ARENA_HISTORY_MAX - 1})
  redis.call('EXPIRE', h, ${ARENA_MATCH_TTL_SEC})
end
local rec = ARGV[9] .. ',"pay":{' .. table.concat(parts, ',') .. '},"esc":' .. esc .. '}'
redis.call('SET', KEYS[1], rec, 'EX', ${ARENA_MATCH_TTL_SEC})
redis.call('LPUSH', KEYS[6], ARGV[1])
redis.call('LTRIM', KEYS[6], 0, ${ARENA_RECENT_MAX - 1})
return {1, rec}
`;

// KEYS: esc, escs, acctA, acctB, ledgerA, ledgerB, econA, econB  ARGV: 판, 빨강, 파랑, 건 포인트, 기준 시각(이 전에 맡긴 것만), now
// → 1 돌려줌 | 0 없음 | -1 다른 걸기 | -2 아직
const REFUND_LUA = `${MOVE_FN}
local cur = redis.call('GET', KEYS[1])
if not cur then
  redis.call('ZREM', KEYS[2], ARGV[1])
  return 0
end
local prefix = ARGV[2] .. '|' .. ARGV[3] .. '|' .. ARGV[4] .. '|'
if string.sub(cur, 1, #prefix) ~= prefix then return -1 end
if tonumber(string.sub(cur, #prefix + 1)) > tonumber(ARGV[5]) then return -2 end
for i = 1, 2 do
  give(KEYS[2 + i], KEYS[4 + i], KEYS[6 + i], tonumber(ARGV[4]), '${ARENA_ECON.back}', '${ARENA_REASON.back}', ARGV[6])
end
redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[2], ARGV[1])
return 1
`;

// KEYS: 지급 표시, acct, ledger, econ  ARGV: 포인트, now → -1 이미 줌 | 들어간 포인트
const WEEK_PAY_LUA = `${MOVE_FN}
if not redis.call('SET', KEYS[1], ARGV[2], 'NX', 'EX', ${WEEK_PAY_TTL_SEC}) then return -1 end
return give(KEYS[2], KEYS[3], KEYS[4], tonumber(ARGV[1]), '${ARENA_ECON.week}', '${ARENA_REASON.week}', ARGV[2])
`;

export class RedisArena implements ArenaStore {
  private redis: Redis;
  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "arena");
  }
  async start(x: ArenaStartIn): Promise<ArenaStartOut> {
    const keys = [
      arenaKeys.match(x.id),
      arenaKeys.esc(x.id),
      arenaKeys.escs,
      K.acct(x.a),
      K.acct(x.b),
      K.ledger(x.a),
      K.ledger(x.b),
      await econKeyFor(x.a, x.day),
      await econKeyFor(x.b, x.day),
      arenaKeys.day(x.day, x.a),
      arenaKeys.day(x.day, x.b),
    ];
    const r = (await this.redis.eval(START_LUA, keys, [x.id, x.a, x.b, String(x.stake), String(x.now), String(x.now - ARENA_STAKE_AGE_MS), String(ARENA_STAKE_DAILY_CAP)])) as unknown;
    const a = (Array.isArray(r) ? r : []).map(Number);
    if (a[0] === 1) return { ok: true };
    const who = a[1] === 1 ? x.a : a[1] === 2 ? x.b : undefined;
    const why: ArenaStartFail = a[0] === -1 ? "stakeAge" : a[0] === -2 ? "stakeCap" : a[0] === -3 ? "stakePoints" : "web";
    return who ? { ok: false, why, who } : { ok: false, why };
  }
  async settle(body: ArenaResultBody, now: number, day: string, week: string, noRank: readonly string[] = []): Promise<ArenaSettled> {
    const players = playersOf(body);
    const keys = [arenaKeys.match(body.id), arenaKeys.esc(body.id), arenaKeys.escs, arenaKeys.week(week), arenaKeys.weekLoss(week), arenaKeys.recent, arenaKeys.stakes];
    const argv = [
      body.id,
      String(now),
      String(players.length),
      body.why,
      String(body.win),
      String(body.stake),
      String(body.stake > 0 ? arenaStakePayout(body.stake) : 0),
      String(body.stake > 0 ? arenaStakeBurn(body.stake) : 0),
      recordPrefix(body, now),
    ];
    for (const p of players) {
      keys.push(K.acct(p.id), K.ledger(p.id), await econKeyFor(p.id, day), arenaKeys.day(day, p.id), arenaKeys.stats(p.id), titleStatsKey(p.id), arenaKeys.hist(p.id));
      argv.push(p.id, String(p.team), p.opps.join(","), noRank.includes(p.id) ? "1" : "0");
    }
    const r = (await this.redis.eval(SETTLE_LUA, keys, argv)) as unknown;
    const a = Array.isArray(r) ? r : [];
    const rec = parseRec(a[1]);
    if (!rec) throw new Error(`[arena] 정산 결과를 읽지 못했어요 (${body.id})`);
    return { fresh: Number(a[0]) === 1, rec };
  }
  async dueEscrows(before: number, limit: number): Promise<ArenaEscrow[]> {
    const ids = ((await this.redis.zrange(arenaKeys.escs, 0, before, { byScore: true, offset: 0, count: limit })) as unknown[]).map(String);
    if (!ids.length) return [];
    const vals = (await this.redis.mget<unknown[]>(...ids.map(arenaKeys.esc))) ?? [];
    return ids.map((id, i) => parseEsc(id, vals[i]) ?? { id, a: "", b: "", stake: 0, at: 0 });
  }
  async refundEscrow(e: ArenaEscrow, before: number, now: number): Promise<boolean> {
    if (!e.a || !e.b) {
      // 맡긴 기록이 이미 사라진 판 (만료) — 색인만 지운다
      await this.redis.zrem(arenaKeys.escs, e.id);
      return false;
    }
    const day = kstDay(now);
    const keys = [arenaKeys.esc(e.id), arenaKeys.escs, K.acct(e.a), K.acct(e.b), K.ledger(e.a), K.ledger(e.b), await econKeyFor(e.a, day), await econKeyFor(e.b, day)];
    return Number(await this.redis.eval(REFUND_LUA, keys, [e.id, e.a, e.b, String(e.stake), String(before), String(now)])) === 1;
  }
  async me(acct: string, day: string, week: string): Promise<ArenaMeRaw> {
    const [st, d, score, rank, tw] = (await this.redis
      .pipeline()
      .hmget(arenaKeys.stats(acct), "w", "l", "d")
      .hmget(arenaKeys.day(day, acct), "n", "r", "s")
      .zscore(arenaKeys.week(week), acct)
      .zrevrank(arenaKeys.week(week), acct)
      .hget(titleStatsKey(acct), "arenaW")
      .exec()) as unknown[];
    const list = (raw: unknown, f: string[]) => (Array.isArray(raw) ? raw : f.map((k) => ((raw ?? {}) as Record<string, unknown>)[k]));
    const [w, l, dd] = list(st, ["w", "l", "d"]).map((v) => Number(v) || 0);
    const [n, r, s] = list(d, ["n", "r", "s"]).map((v) => Number(v) || 0);
    return { w, l, d: dd, played: n, rewarded: r, staked: s, weekWins: Math.floor(Number(score) || 0), weekRank: rank === null || rank === undefined ? null : Number(rank), titleWins: Number(tw) || 0 };
  }
  async weekTop(week: string, n: number): Promise<ArenaWeekRow[]> {
    const rows = zpairs(await this.redis.zrange(arenaKeys.week(week), 0, n - 1, { rev: true, withScores: true }));
    if (!rows.length) return [];
    const losses = (await this.redis.hmget(arenaKeys.weekLoss(week), ...rows.map((r) => r[0]))) as unknown;
    const lv = Array.isArray(losses) ? losses : rows.map((r) => ((losses ?? {}) as Record<string, unknown>)[r[0]]);
    return rows.map(([accountId, score], i) => ({ accountId, wins: Math.floor(score), losses: Number(lv[i]) || 0 }));
  }
  async match(id: string) {
    return parseRec(await this.redis.get(arenaKeys.match(id)));
  }
  private async many(ids: string[]): Promise<ArenaMatchRecord[]> {
    if (!ids.length) return [];
    const vals = (await this.redis.mget<unknown[]>(...ids.map(arenaKeys.match))) ?? [];
    return vals.flatMap((v) => parseRec(v) ?? []);
  }
  async recent(n: number) {
    return this.many(((await this.redis.lrange(arenaKeys.recent, 0, n - 1)) as unknown[]).map(String));
  }
  async history(acct: string, n: number) {
    return this.many(((await this.redis.lrange(arenaKeys.hist(acct), 0, n - 1)) as unknown[]).map(String));
  }
  async stakeLog(since: number) {
    return zpairs(await this.redis.zrange(arenaKeys.stakes, since, "+inf", { byScore: true, withScores: true })).flatMap(([m, at]) => parseStakeLog(m, at) ?? []);
  }
  async getWeekSettle(week: string) {
    const v = await this.redis.get(arenaKeys.weekSettle(week));
    if (v === null || v === undefined) return null;
    return (typeof v === "object" ? v : JSON.parse(String(v))) as ArenaWeekSettle;
  }
  async createWeekSettle(rec: ArenaWeekSettle) {
    return (await this.redis.set(arenaKeys.weekSettle(rec.week), JSON.stringify(rec), { nx: true, ex: WEEK_SETTLE_TTL_SEC })) !== null;
  }
  async payWeek(week: string, acct: string, points: number, now: number) {
    const day = kstDay(now);
    const r = Number(await this.redis.eval(WEEK_PAY_LUA, [arenaKeys.weekPay(week, acct), K.acct(acct), K.ledger(acct), await econKeyFor(acct, day)], [String(points), String(now)]));
    return r < 0 ? null : r;
  }
  private lockTokens = new Map<string, string>();
  async lock(week: string) {
    const t = nanoid();
    const ok = (await this.redis.set(arenaKeys.weekLock(week), t, { nx: true, ex: LOCK_SEC })) !== null;
    if (ok) this.lockTokens.set(week, t);
    return ok;
  }
  async unlock(week: string) {
    const t = this.lockTokens.get(week);
    this.lockTokens.delete(week);
    if (t) await this.redis.eval("if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0", [arenaKeys.weekLock(week)], [t]);
  }
  async devAge(acct: string, createdAt: number) {
    await this.redis.hset(K.acct(acct), { createdAt: String(createdAt) });
  }
  async unrank(week: string, acct: string) {
    const [n] = await Promise.all([this.redis.zrem(arenaKeys.week(week), acct), this.redis.hdel(arenaKeys.weekLoss(week), acct)]);
    return Number(n) > 0;
  }
}

const g = globalThis as typeof globalThis & { __tombArena?: ArenaStore };

export function getArenaStore(): ArenaStore {
  const cur = g.__tombArena;
  const conn = env.redis();
  if (conn) return cur instanceof RedisArena ? cur : (g.__tombArena = new RedisArena(conn));
  if (env.isProd()) throw new Error("[arena] Redis 환경변수가 없습니다.");
  if (cur instanceof MemoryArena) return cur;
  return (g.__tombArena = cur ? Object.assign(new MemoryArena(), cur) : new MemoryArena());
}
