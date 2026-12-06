import type { Redis } from "@upstash/redis";
import { env } from "../env";
import { gameWeek, prevWeek } from "../gameDay";
import { redisClient } from "../redisUsage";
import { staffAccountId } from "../staff";
import { getAccounts, NO_NAME } from "../store";
import { kstDay, rankValue, WEEK_RANK_TTL_SEC, WEEK_TIE_SCALE, weekTieFrac } from "../store/accounts";
import { K } from "../store/keys";
import { trenchRankCmp } from "./trenchRules";

// 12/5 달물결 심해 주간 레이스 기록 저장소: 「심해 깊이」(dive — 수면까지 올라온 보상 판의 최대 깊이 m) · 「결재권자 피해량」(trench — 판 최고 피해).
// 쓰는 곳: 판 끝 한 번 (lib/deep/dive finishDive → recordDeepDepth · lib/deep/trench finishTrench → recordTrenchDamage).
// 읽는 곳: 레이스 창 [심해 레이스] 탭(lib/deep/raceRank)·정리(lib/deep/raceSettle)·결재권자 판 시작(순위 칸·보스 체력)·잠수 판 안 「이대로면 n위」(scores).
// 기존 주간 랭킹(최대어 lib/forage/fishRank)과 같은 방식: 정렬 집합 점수 = 값 + 달성 시각 소수부(동점이면 먼저 낸 사람이 위 — weekTieFrac), 더 클 때만 바꾼다.
// 운영자 계정도 저장소에는 들어가고, 순위판·정리에서 뺀다 (읽는 쪽이 staffAccountId로 거른다 — 기록 함수는 rank null).
//
// Redis 키 (21일 뒤 지워진다 — 지난주 정리까지 본다)
//  - deep:race:dive:{주}    ZSET 계정 → 이번 주 최대 깊이 (m)
//  - deep:race:trench:{주}  ZSET 계정 → 이번 주 판 최고 피해
//  - deep:race:trench:{주}:kill  HASH 계정 → 그 최고 판의 처치 시간 ms (처치한 판만)
//  - deep:race:trench:{주}:dmg   HASH 계정 → 그 최고 판의 피해 (처치한 판만 — 점수가 피해가 아니라서)
// 12/6 결재권자 순위 (운영자): 처치한 사람은 처치 못 한 사람보다 늘 위 · 처치끼리는 처치 시간 짧은 순 · 처치 못 한 사람끼리는 피해 순.
//  처치 판의 점수 정수부 = TRENCH_KILL_BASE(10억 — 어떤 피해보다 크다) + (TRENCH_KILL_SPAN_MS − 처치 시간), 처치 못 한 판은 피해 그대로.
//  옛 모양(12/6 오전 — 처치 판도 점수 = 피해, 처치 시간만 :kill에)은 읽을 때 처치 판으로 풀어 다시 줄 세우고, 그 계정이 다음 판을 내면 새 모양으로 옮긴다.
// 판 끝마다 왕복 한 번 (PUT_LUA: ZSCORE · 더 크면 ZADD + EXPIRE · ZREVRANK).
// 기록 함수 이름·모양은 두 판이 같다: recordDeepDepth(계정, 깊이, 주, now) · recordTrenchDamage(계정, 피해, 주, now) → { prev, best, rank, improved } (값 0이면 null)

export const DEEP_RACE_IDS = ["dive", "trench"] as const;
export type DeepRaceId = (typeof DEEP_RACE_IDS)[number];
export const DEEP_RACE_NAME: Record<DeepRaceId, string> = { dive: "심해 깊이", trench: "결재권자 피해량" };
export const deepRaceKey = (r: DeepRaceId, week: string) => `deep:race:${r}:${week}`;

/** 저장된 한 줄 (at = 달성 시각 — Redis는 점수 소수부에서 되읽는다) */
export type DeepRaceEntry = { accountId: string; score: number; at?: number; /** 12/6 결재권자: 처치한 판이면 처치 시간 ms */ killMs?: number };
/** 기록 결과: prev = 이 판 전 이번 주 내 최고 (없으면 0) · best = 지금 최고 · rank = 이번 주 순위 (1부터, 운영자는 null) · improved = 이번 판으로 바뀜 */
export type DeepRacePut = { prev: number; best: number; rank: number | null; improved: boolean; /** 12/6 이번 주 최고 판이 처치였으면 처치 시간 ms */ killMs?: number };
/** 이름까지 읽은 순위판 (value = 깊이 m · 피해) */
export type DeepRaceViewRow = { accountId: string; name: string | null; value: number; rank: number; killMs?: number };
export type DeepRaceView = { rows: DeepRaceViewRow[]; mine: DeepRaceViewRow | null };
/** 판 안·창에 보이는 순위 줄 (운영자 제외, 이름 포함) */
export type DeepRaceRow = { rank: number; name: string; score: number; me: boolean; killMs?: number };

/** 결재권자 처치 판 점수 밑값 (보스 체력 상한 약 428만보다 훨씬 크다 — 처치 못 한 판 피해는 이보다 작게 자른다) */
export const TRENCH_KILL_BASE = 1_000_000_000;
/** 처치 시간 자리 (판 5분 + 여유보다 넉넉히) */
export const TRENCH_KILL_SPAN_MS = 1_000_000;
const killOk = (killMs: number | undefined): killMs is number => killMs !== undefined && Number.isFinite(killMs) && killMs >= 0;
/** 결재권자 저장 점수 정수부: 처치 판 = 밑값 + (자리 − 처치 시간) — 처치 시간이 짧을수록 크다 · 처치 못 한 판 = 피해 (밑값보다 작게) */
export function trenchRaceValue(damage: number, killMs?: number): number {
  if (killOk(killMs)) return TRENCH_KILL_BASE + TRENCH_KILL_SPAN_MS - Math.min(TRENCH_KILL_SPAN_MS, Math.round(killMs));
  return Math.min(TRENCH_KILL_BASE - 1, Math.max(0, Math.floor(damage)));
}
/**
 * 저장 점수(+ :kill 처치 시간 · :dmg 피해) → 한 줄 { score = 피해, killMs }.
 * 새 모양 처치 판(점수 ≥ 밑값) · 옛 모양 처치 판(점수 = 피해, 처치 시간만 있음) · 처치 못 한 판 셋 다 읽는다
 */
export function trenchRaceDecode(raw: number, kill?: number, dmg?: number): { score: number; killMs?: number } {
  const v = Math.floor(raw);
  if (v >= TRENCH_KILL_BASE) {
    const k = killOk(kill) ? kill : TRENCH_KILL_BASE + TRENCH_KILL_SPAN_MS - v;
    // 피해를 못 읽으면 1 (0점 줄을 거르는 곳에서 빠지지 않게)
    return { score: dmg !== undefined && dmg > 0 ? Math.floor(dmg) : 1, killMs: k };
  }
  return killOk(kill) ? { score: v, killMs: kill } : { score: v };
}

export interface DeepRaceStore {
  /** 더 큰 기록일 때만 바꾼다 (rank는 저장소 순위 그대로 — 운영자 거르기는 부르는 쪽) */
  put(r: DeepRaceId, week: string, acct: string, value: number, now: number, killMs?: number): Promise<DeepRacePut>;
  /** 높은 값부터 n줄 (동점이면 먼저 낸 사람) */
  top(r: DeepRaceId, week: string, n: number): Promise<DeepRaceEntry[]>;
  /** 내 이번 주 기록·순위 (없으면 null) */
  mine(r: DeepRaceId, week: string, acct: string): Promise<{ rank: number; score: number; killMs?: number } | null>;
  /** 관리자 순위 빼기: 있었으면 true */
  remove(r: DeepRaceId, week: string, acct: string): Promise<boolean>;
  /** 높은 값부터 limit줄(이름 포함) + 내 줄 — 저장소 순위 그대로 (운영자 거르기는 부르는 쪽) */
  board(r: DeepRaceId, week: string, limit: number, me: string | null, now?: number): Promise<DeepRaceView>;
  /** 높은 값부터 n개 값만 + 내 값 (판 안 「이대로면 n위」 — 이름 읽기 없이 왕복 한 번) */
  scores(r: DeepRaceId, week: string, n: number, acct: string | null): Promise<{ top: number[]; mine: number | null }>;
}

/**
 * KEYS: 주간 판, 처치 시간 HASH, 처치 판 피해 HASH · ARGV: 계정, 값(피해·깊이), TTL, 점수(정수부 + 시각 소수부), 처치 시간 ms(없으면 ""), 처치 밑값, 처치 자리
 * → { 전 최고 피해·깊이(없으면 -1), 지금 최고, 순위(0부터, 없으면 -1), 바뀜 1/0, 지금 최고 판 처치 시간(없으면 "") }.
 * 점수 전체로 비교한다 (처치 판은 정수부가 밑값 위 — 처치 시간이 짧을수록 크다. 같으면 소수부 = 먼저 낸 판).
 * 옛 모양 처치 판(점수 < 밑값인데 처치 시간이 있다)은 비교 전에 새 모양으로 옮긴다
 */
const PUT_LUA = `
local acct = ARGV[1]
local v = tonumber(ARGV[2])
local sc = tonumber(ARGV[4])
local base = tonumber(ARGV[6])
local span = tonumber(ARGV[7])
local cur = redis.call('ZSCORE', KEYS[1], acct)
local prev = -1
local eff = nil
if cur then
  eff = tonumber(cur)
  if eff >= base then
    prev = tonumber(redis.call('HGET', KEYS[3], acct) or '0') or 0
  else
    prev = math.floor(eff)
    local k = redis.call('HGET', KEYS[2], acct)
    if k then
      eff = base + span - tonumber(k) + (eff - math.floor(eff))
      redis.call('ZADD', KEYS[1], string.format('%.17g', eff), acct)
      redis.call('HSET', KEYS[3], acct, tostring(prev))
      redis.call('EXPIRE', KEYS[3], ARGV[3])
    end
  end
end
local best = prev
local up = 0
if not eff or sc > eff then
  redis.call('ZADD', KEYS[1], ARGV[4], acct)
  redis.call('EXPIRE', KEYS[1], ARGV[3])
  if ARGV[5] ~= '' then
    redis.call('HSET', KEYS[2], acct, ARGV[5])
    redis.call('HSET', KEYS[3], acct, ARGV[2])
    redis.call('EXPIRE', KEYS[2], ARGV[3])
    redis.call('EXPIRE', KEYS[3], ARGV[3])
  else
    redis.call('HDEL', KEYS[2], acct)
    redis.call('HDEL', KEYS[3], acct)
  end
  best = v
  up = 1
end
local r = redis.call('ZREVRANK', KEYS[1], acct)
local bk = redis.call('HGET', KEYS[2], acct)
return { prev, best, r or -1, up, bk or '' }
`;
/**
 * 옛 모양 처치 판 옮기기 (읽다가 보이면 한 번 — 그 뒤 저장소 순위 ZREVRANK도 맞다).
 * KEYS: 주간 판, 처치 시간 HASH, 처치 판 피해 HASH · ARGV: 처치 밑값, 처치 자리, 계정… → 옮긴 수. 그사이 새 판이 들어왔으면(점수 ≥ 밑값) 건드리지 않는다
 */
const MIGRATE_LUA = `
local base = tonumber(ARGV[1])
local span = tonumber(ARGV[2])
local ttl = redis.call('TTL', KEYS[1])
local n = 0
for i = 3, #ARGV do
  local a = ARGV[i]
  local cur = redis.call('ZSCORE', KEYS[1], a)
  local k = redis.call('HGET', KEYS[2], a)
  if cur and k then
    cur = tonumber(cur)
    if cur < base then
      redis.call('ZADD', KEYS[1], string.format('%.17g', base + span - tonumber(k) + (cur - math.floor(cur))), a)
      redis.call('HSET', KEYS[3], a, tostring(math.floor(cur)))
      if ttl and ttl > 0 then redis.call('EXPIRE', KEYS[3], ttl) end
      n = n + 1
    end
  end
end
return n
`;
/** 처치 시간 HASH 키 · 처치 판 피해 HASH 키 */
export const deepRaceKillKey = (r: DeepRaceId, week: string) => `${deepRaceKey(r, week)}:kill`;
export const deepRaceDmgKey = (r: DeepRaceId, week: string) => `${deepRaceKey(r, week)}:dmg`;
/** 옛 모양 처치 판이 처치 못 한 판 사이에 섞여 있어도 줄을 다시 세울 수 있게 조금 더 읽는다 */
const OLD_EXTRA = 10;

const fracAt = (score: number) => Math.round(WEEK_TIE_SCALE - (score - Math.floor(score)) * WEEK_TIE_SCALE);

export class RedisDeepRace implements DeepRaceStore {
  private redis: Redis;
  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "deep/race");
  }

  async put(r: DeepRaceId, week: string, acct: string, value: number, now: number, killMs?: number): Promise<DeepRacePut> {
    const kill = r === "trench" && killOk(killMs) ? Math.round(killMs) : undefined;
    const v = r === "trench" ? Math.min(TRENCH_KILL_BASE - 1, Math.floor(value)) : Math.floor(value);
    const key = r === "trench" ? trenchRaceValue(v, kill) : v;
    const out = await this.redis.eval<string[], (number | string)[]>(
      PUT_LUA,
      [deepRaceKey(r, week), deepRaceKillKey(r, week), deepRaceDmgKey(r, week)],
      [acct, String(v), String(WEEK_RANK_TTL_SEC), (key + weekTieFrac(now)).toPrecision(17), kill !== undefined ? String(kill) : "", String(TRENCH_KILL_BASE), String(TRENCH_KILL_SPAN_MS)],
    );
    const [prev, best, rk, up] = (out ?? [-1, v, -1, 0]).slice(0, 4).map(Number);
    const bk = r === "trench" ? Number(out?.[4] ?? "") : NaN;
    const bestKill = out?.[4] !== undefined && out[4] !== "" && Number.isFinite(bk) ? bk : undefined;
    return { prev: Math.max(0, prev), best, rank: rk >= 0 ? rk + 1 : null, improved: up === 1, ...(bestKill !== undefined ? { killMs: bestKill } : {}) };
  }
  /** HASH 값 (ids 순서대로 — 없으면 undefined) */
  private async hnums(key: string, ids: readonly string[]): Promise<(number | undefined)[]> {
    if (!ids.length) return [];
    const raw = ((await this.redis.hmget(key, ...ids)) ?? []) as unknown;
    // redisClient HMGET은 배열 (옛 모양은 객체)
    const at = (id: string, i: number) => (Array.isArray(raw) ? raw[i] : (raw as Record<string, unknown> | null)?.[id]);
    return ids.map((id, i) => {
      const x = at(id, i);
      const v = Number(x);
      return x !== null && x !== undefined && x !== "" && Number.isFinite(v) ? v : undefined;
    });
  }
  /** 결재권자: 저장 점수 → { 피해, 처치 시간 } (ids 순서대로). 깊이 레이스는 점수 그대로 */
  private async decode(r: DeepRaceId, week: string, ids: readonly string[], raws: readonly number[]): Promise<{ score: number; killMs?: number }[]> {
    if (r !== "trench") return raws.map((s) => ({ score: rankValue(s) }));
    const [ks, ds] = await Promise.all([this.hnums(deepRaceKillKey(r, week), ids), this.hnums(deepRaceDmgKey(r, week), ids)]);
    return raws.map((s, i) => trenchRaceDecode(Number(s), ks[i], ds[i]));
  }

  async board(r: DeepRaceId, week: string, limit: number, me: string | null): Promise<DeepRaceView> {
    const [top, my] = await Promise.all([this.top(r, week, limit), me ? this.mine(r, week, me) : null]);
    const p = this.redis.pipeline();
    for (const e of top) p.hget(K.acct(e.accountId), "name");
    if (me && my) p.hget(K.acct(me), "name");
    const out = top.length || (me && my) ? await p.exec<(string | null)[]>() : [];
    const rows = top.map((e, i) => ({ accountId: e.accountId, name: out[i] ?? null, value: e.score, rank: i + 1, ...(e.killMs !== undefined ? { killMs: e.killMs } : {}) }));
    // 위 줄 안이면 그 순위 (옛 모양이 섞여 다시 줄 세운 순위), 아니면 저장소 순위
    const inTop = me ? rows.findIndex((x) => x.accountId === me) : -1;
    const mine = me && my ? { accountId: me, name: out[top.length] ?? null, value: my.score, rank: inTop >= 0 ? inTop + 1 : my.rank, ...(my.killMs !== undefined ? { killMs: my.killMs } : {}) } : null;
    return { rows, mine };
  }

  async top(r: DeepRaceId, week: string, n: number): Promise<DeepRaceEntry[]> {
    const more = r === "trench" ? OLD_EXTRA : 0;
    const flat = (await this.redis.zrange<(string | number)[]>(deepRaceKey(r, week), 0, n - 1 + more, { rev: true, withScores: true })) ?? [];
    const ids: string[] = [];
    const raws: number[] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) {
      ids.push(String(flat[i]));
      raws.push(Number(flat[i + 1]));
    }
    const dec = await this.decode(r, week, ids, raws);
    // 옛 모양 처치 판(점수 < 밑값인데 처치 시간이 있다)은 새 모양으로 옮겨 둔다 (실패해도 이번 읽기는 아래서 다시 줄 세운다)
    const old = r === "trench" ? ids.filter((_, i) => raws[i] < TRENCH_KILL_BASE && dec[i].killMs !== undefined) : [];
    if (old.length)
      await this.redis
        .eval(MIGRATE_LUA, [deepRaceKey(r, week), deepRaceKillKey(r, week), deepRaceDmgKey(r, week)], [String(TRENCH_KILL_BASE), String(TRENCH_KILL_SPAN_MS), ...old])
        .catch((e) => console.warn("[deep] 결재권자 옛 기록 옮기기 실패", e));
    const out: DeepRaceEntry[] = ids.map((accountId, i) => ({ accountId, score: dec[i].score, at: fracAt(raws[i]), ...(dec[i].killMs !== undefined ? { killMs: dec[i].killMs } : {}) }));
    // 결재권자: 처치 > 못 함 · 처치 시간 · 피해 순으로 다시 (옛 모양 처치 판이 피해 자리에 섞여 있을 수 있다). 같으면 먼저 낸 판
    if (r === "trench") out.sort((a, b) => trenchRankCmp(a, b) || (a.at ?? 0) - (b.at ?? 0));
    return out.slice(0, n);
  }

  async mine(r: DeepRaceId, week: string, acct: string): Promise<{ rank: number; score: number; killMs?: number } | null> {
    const z = deepRaceKey(r, week);
    const [rk, sc] = await this.redis.pipeline().zrevrank(z, acct).zscore(z, acct).exec<[number | null, number | string | null]>();
    if (rk === null || rk === undefined || sc === null || sc === undefined) return null;
    const [d] = await this.decode(r, week, [acct], [Number(sc)]);
    return { rank: Number(rk) + 1, score: d.score, ...(d.killMs !== undefined ? { killMs: d.killMs } : {}) };
  }

  async remove(r: DeepRaceId, week: string, acct: string): Promise<boolean> {
    const [n] = await this.redis.pipeline().zrem(deepRaceKey(r, week), acct).hdel(deepRaceKillKey(r, week), acct).hdel(deepRaceDmgKey(r, week), acct).exec<[number, number, number]>();
    return Number(n) > 0;
  }

  async scores(r: DeepRaceId, week: string, n: number, acct: string | null): Promise<{ top: number[]; mine: number | null }> {
    // 결재권자는 점수가 피해가 아닐 수 있어 풀어서 읽는다 (판 시작 지난주 1위 피해 — 왕복 몇 번 더)
    if (r === "trench") {
      const [t, m] = await Promise.all([this.top(r, week, n), acct ? this.mine(r, week, acct) : null]);
      return { top: t.map((e) => e.score), mine: m ? m.score : null };
    }
    const z = deepRaceKey(r, week);
    const p = this.redis.pipeline();
    p.zrange(z, 0, n - 1, { rev: true, withScores: true });
    if (acct) p.zscore(z, acct);
    const [flat, mine] = await p.exec<[(string | number)[] | null, number | string | null]>();
    const top: number[] = [];
    for (let i = 0; i + 1 < (flat ?? []).length; i += 2) top.push(rankValue(flat![i + 1]));
    return { top, mine: acct && mine !== null && mine !== undefined ? rankValue(mine) : null };
  }
}

/** 개발·테스트용 (Redis 없을 때). 한 프로세스 안에서 await 없이 바꿔 원자적이다 */
export class MemoryDeepRace implements DeepRaceStore {
  boards = new Map<string, Map<string, { v: number; at: number; k?: number }>>();
  private of(r: DeepRaceId, week: string) {
    const k = deepRaceKey(r, week);
    let m = this.boards.get(k);
    if (!m) this.boards.set(k, (m = new Map()));
    return m;
  }
  /** 순위 비교 (음수 = x가 위): 결재권자는 처치 > 못 함 · 처치 시간 · 피해 (trenchRankCmp), 깊이는 값. 같으면 먼저 낸 판 */
  private cmp(r: DeepRaceId, x: { v: number; at: number; k?: number }, y: { v: number; at: number; k?: number }): number {
    const main = r === "trench" ? trenchRankCmp({ score: x.v, killMs: x.k }, { score: y.v, killMs: y.k }) : y.v - x.v;
    return main || x.at - y.at;
  }
  private sorted(r: DeepRaceId, week: string): [string, { v: number; at: number; k?: number }][] {
    return [...this.of(r, week)].sort((x, y) => this.cmp(r, x[1], y[1]) || x[0].localeCompare(y[0]));
  }
  async put(r: DeepRaceId, week: string, acct: string, value: number, now: number, killMs?: number): Promise<DeepRacePut> {
    const m = this.of(r, week);
    const kill = r === "trench" && killOk(killMs) ? Math.round(killMs) : undefined;
    const v = r === "trench" ? Math.min(TRENCH_KILL_BASE - 1, Math.floor(value)) : Math.floor(value);
    const cur = m.get(acct);
    const next = { v, at: now, ...(kill !== undefined ? { k: kill } : {}) };
    // Redis와 같다: 순위 기준으로 더 좋을 때만 (같으면 먼저 낸 판이 남는다)
    const up = !cur || this.cmp(r, next, cur) < 0;
    if (up) m.set(acct, next);
    const i = this.sorted(r, week).findIndex(([id]) => id === acct);
    const b = m.get(acct)!;
    return { prev: cur?.v ?? 0, best: b.v, rank: i >= 0 ? i + 1 : null, improved: up, ...(b.k !== undefined ? { killMs: b.k } : {}) };
  }
  async board(r: DeepRaceId, week: string, limit: number, me: string | null, now = Date.now()): Promise<DeepRaceView> {
    const list = this.sorted(r, week);
    const accounts = getAccounts();
    const row = async ([accountId, x]: [string, { v: number; k?: number }], i: number): Promise<DeepRaceViewRow> => ({ accountId, name: (await accounts.get(accountId, kstDay(now), now)).name, value: x.v, rank: i + 1, ...(x.k !== undefined ? { killMs: x.k } : {}) });
    const rows = await Promise.all(list.slice(0, limit).map(row));
    const at = me ? list.findIndex(([id]) => id === me) : -1;
    return { rows, mine: at >= 0 ? await row(list[at], at) : null };
  }
  async top(r: DeepRaceId, week: string, n: number): Promise<DeepRaceEntry[]> {
    return this.sorted(r, week)
      .slice(0, n)
      .map(([accountId, x]) => ({ accountId, score: x.v, at: x.at, ...(x.k !== undefined ? { killMs: x.k } : {}) }));
  }
  async mine(r: DeepRaceId, week: string, acct: string): Promise<{ rank: number; score: number; killMs?: number } | null> {
    const list = this.sorted(r, week);
    const i = list.findIndex(([id]) => id === acct);
    return i < 0 ? null : { rank: i + 1, score: list[i][1].v, ...(list[i][1].k !== undefined ? { killMs: list[i][1].k } : {}) };
  }
  async remove(r: DeepRaceId, week: string, acct: string): Promise<boolean> {
    return this.of(r, week).delete(acct);
  }
  async scores(r: DeepRaceId, week: string, n: number, acct: string | null): Promise<{ top: number[]; mine: number | null }> {
    return { top: this.sorted(r, week).slice(0, n).map(([, x]) => x.v), mine: acct ? (this.of(r, week).get(acct)?.v ?? null) : null };
  }
}

const g = globalThis as typeof globalThis & { __tombDeepRace?: DeepRaceStore };
export function getDeepRace(): DeepRaceStore {
  const cur = g.__tombDeepRace;
  const conn = env.redis();
  if (conn) return cur instanceof RedisDeepRace ? cur : (g.__tombDeepRace = new RedisDeepRace(conn));
  if (cur instanceof MemoryDeepRace) return cur;
  // 개발 서버가 이 모듈을 다시 읽으면(HMR) 클래스가 바뀐다 — 예전 메모리 기록을 옮겨 담는다 (회장님 독대 getChairStore와 같다)
  return (g.__tombDeepRace = cur && "boards" in cur ? Object.assign(new MemoryDeepRace(), cur) : new MemoryDeepRace());
}

/** 기록 한 번 (운영자는 저장소에 들어가도 rank null — 순위판에서 빠진다) */
async function recordRace(r: DeepRaceId, acct: string, value: number, week: string, now: number, store: DeepRaceStore, killMs?: number): Promise<DeepRacePut | null> {
  if (!(value > 0)) return null;
  const [out, staffId] = await Promise.all([store.put(r, week, acct, Math.floor(value), now, killMs), staffAccountId().catch(() => null)]);
  return staffId === acct ? { ...out, rank: null } : out;
}

/** 「심해 깊이」 기록 (심해 잠수 판 끝 — 수면까지 올라온 보상 판만 부른다). 값이 0이면 null */
export const recordDeepDepth = (acct: string, depthM: number, week = gameWeek(Date.now()), now = Date.now(), store: DeepRaceStore = getDeepRace()) => recordRace("dive", acct, depthM, week, now, store);

/** 「결재권자 피해량」 기록 (해구의 결재권자 판 끝 — 보상 판의 그 판 피해). 값이 0이면 null */
export const recordTrenchDamage = (acct: string, damage: number, week = gameWeek(Date.now()), now = Date.now(), store: DeepRaceStore = getDeepRace(), killMs?: number) => recordRace("trench", acct, damage, week, now, store, killMs);

/** 순위 줄 n개 (운영자·0점 제외, 이름 포함) */
export async function deepRaceTop(r: DeepRaceId, week: string, n: number, me: string | null, _now = Date.now(), store: DeepRaceStore = getDeepRace()): Promise<DeepRaceRow[]> {
  void _now;
  const [raw, staffId] = await Promise.all([store.top(r, week, n + 1), staffAccountId().catch(() => null)]);
  const list = raw.filter((e) => e.score > 0 && e.accountId !== staffId).slice(0, n);
  const sums = list.length ? await getAccounts().summaries(list.map((e) => e.accountId)) : [];
  return list.map((e, i) => ({ rank: i + 1, name: sums[i]?.name ?? NO_NAME, score: e.score, me: e.accountId === me, ...(e.killMs !== undefined ? { killMs: e.killMs } : {}) }));
}

/**
 * 결재권자 보스 체력 기준 피해: 위 줄 중 가장 큰 한 판 피해 (12/6 — 순위는 처치·처치 시간이 먼저라 1위가 피해가 가장 큰 사람이 아닐 수 있다.
 * 체력은 예전처럼 「가장 많이 넣은 피해 × 1.25」로)
 */
export const trenchLeadOf = (rows: readonly { score: number }[]) => rows.reduce((a, r) => Math.max(a, r.score > 0 ? r.score : 0), 0);
/** 결재권자 보스 체력 기준: 이번 주 위 줄 가장 큰 피해 (없으면 지난주, 그것도 없으면 0) — 운영자 제외 */
export async function trenchLeaderDamage(now = Date.now(), store: DeepRaceStore = getDeepRace()): Promise<number> {
  const staffId = await staffAccountId().catch(() => null);
  const week = gameWeek(now);
  for (const w of [week, prevWeek(week)]) {
    const lead = trenchLeadOf((await store.top("trench", w, 10)).filter((e) => e.accountId !== staffId));
    if (lead > 0) return lead;
  }
  return 0;
}

/** 이 값이면 이번 주 몇 위 (판 안 「이대로면 n위」 — 화면도 쓰는 계산이라 따로 둔다) */
export { deepRaceRankFor } from "./raceRankFor";
