import type { Redis } from "@upstash/redis";
import { FARM_DAILY_MIN, RAFT_DAILY_MIN, RAFT_PRICE, RAFT_PRICE_MIN, RAFT_REBUY_WAIT_MS, RAFT_RENEW_MAX, RAFT_RENEW_WINDOW_MS, RAFT_TICKET_MIN, raftGrantMin, raftPriceFor } from "@tomb/protocol";
import { env } from "../env";
import { redisClient } from "../redisUsage";
import { econKeyFor, kstDay } from "../store/accounts";
import { getAccounts } from "../store";
import { K } from "../store/keys";
import { ECON_TTL_SEC } from "../store/types";
import { getTitleStats, MemoryTitleStats, titleStatsKey } from "../store/titleStats";

// 11/27 좌대 입장권 저장소 (규칙은 protocol raft.ts). 사기·연장은 확인·포인트 빼기·기록을 Lua 하나로 (연타·창 여러 개에도 한 번만).
//
// Redis 키
//  - raft:ch:{ch}          HASH  좌대 번호 → `계정|끝|연장 수|산 시각|이름` (끝난 것은 사거나 연장할 때 지운다 — 많아야 6칸)
//  - raft:own:{계정}        STRING `채널|번호|끝|연장 수` (한 사람 한 장 — 끝난 뒤 10분 + 1분까지 남긴다)
//  - raft:cool:{ch}:{계정}  STRING 그 채널 마지막 입장권이 끝나는 시각 (끝난 뒤 10분까지 — 다시 사기 막기)
//  - raft:day:{날짜}:{계정} STRING 오늘(KST) 산 좌대 시간 합 (분, 이틀 뒤 사라짐)
//  - titles:stats:{계정}    HASH  rafts(산·연장한 수) · raftMin(산 시간 합, 분) — 칭호 「좌대 단골」·「밤낚시 장인」
//  - 포인트: acct·ledger·econ (accounts-redis SPEND_LUA와 같은 규칙, 경제 통계 spend:raft)

//
// 12/9 바닷가 「달물결 양식장」 입장권도 같은 저장소 (kind "farm") — 규칙·Lua는 그대로, 키 앞머리만 farm: (하루 한도를 따로 센다),
// 경제 통계 spend:farm, 칭호 기록은 farms·farmMin (양식장 단골·가두리 밤지기 — 좌대 rafts·raftMin과 따로). 좌대 입장권과 동시에 가질 수 있다 (앉는 건 한 곳 — 실시간 서버)

export const RAFT_DAY_TTL_SEC = 2 * 86_400;
/** 입장권 종류: raft = 캠핑장 좌대 · farm = 바닷가 양식장 */
export type TicketKind = "raft" | "farm";
const keysOf = (kind: TicketKind) => ({
  board: (ch: number) => `${kind}:ch:${ch}`,
  own: (acct: string) => `${kind}:own:${acct}`,
  cool: (ch: number, acct: string) => `${kind}:cool:${ch}:${acct}`,
  day: (day: string, acct: string) => `${kind}:day:${day}:${acct}`,
  /** 12/12 관리자 선물로 받은 무료 입장권 수 (STRING — 살 때 먼저 하나 쓴다. 받기 lib/store/gifts.ts GIFT_CLAIM_LUA) */
  free: (acct: string) => `${kind}:free:${acct}`,
});
const keys = keysOf("raft");
export const raftKeys = keys;
export const farmKeys = keysOf("farm");
/** 하루(KST) 계정마다 쓸 수 있는 시간 (분) — 좌대·양식장 따로 */
export const dailyMinOf = (kind: TicketKind): number => (kind === "farm" ? FARM_DAILY_MIN : RAFT_DAILY_MIN);

export type RaftHold = { n: number; acct: string; until: number; renews: number; start: number; name: string };
export type RaftOwn = { ch: number; n: number; until: number; renews: number };
export type RaftFail = "HAVE" | "WAIT" | "SOLD" | "DAY" | "POINTS" | "NONE" | "EARLY" | "MAX";
export type RaftDeal = { ok: true; until: number; min: number; price: number; points: number; renews: number } | { ok: false; why: RaftFail; until?: number; n?: number; ch?: number };

export interface RaftStore {
  /** 그 채널 좌대 (끝난 것 포함일 수 있다 — 부르는 쪽이 시각으로 거른다) */
  board(ch: number): Promise<RaftHold[]>;
  /** 내 입장권 + 그 채널 다시 사기 막힘 끝 + 오늘 쓴 분 + 12/12 선물로 받은 무료 입장권 수 (한 번에) */
  mine(acct: string, ch: number, day: string): Promise<{ own: RaftOwn | null; coolUntil: number; used: number; free: number }>;
  buy(acct: string, name: string, ch: number, n: number, now: number): Promise<RaftDeal>;
  renew(acct: string, now: number): Promise<RaftDeal>;
  /** 개발 전용: 내 입장권 끝을 지금 + leftMs로 (연장 창·끝남 확인용) */
  devLeft(acct: string, leftMs: number, now: number): Promise<RaftOwn | null>;
  /** 12/3 관리자 「지금 접속자」: 계정마다 그날(KST) 산 좌대 시간 합 (분, accts 차례 그대로 — Redis는 MGET 몇 번) */
  usedToday(accts: readonly string[], day: string): Promise<number[]>;
}

/** 관리자 하루 사용량 MGET 한 번에 읽는 키 수 */
const USED_MGET_CHUNK = 200;

const parseHold = (n: number, raw: string): RaftHold | null => {
  const m = /^([^|]+)\|(\d+)\|(\d+)\|(\d+)\|([^]*)$/.exec(raw);
  return m ? { n, acct: m[1], until: Number(m[2]), renews: Number(m[3]), start: Number(m[4]), name: m[5] } : null;
};
export const parseOwn = (raw: string | null | undefined): RaftOwn | null => {
  const m = raw ? /^(\d+)\|(\d+)\|(\d+)\|(\d+)$/.exec(String(raw)) : null;
  return m ? { ch: Number(m[1]), n: Number(m[2]), until: Number(m[3]), renews: Number(m[4]) } : null;
};
/** 이름표에 「|」가 들어가도 저장 모양이 깨지지 않게 (이름은 마지막 칸이라 그대로 둬도 되지만 줄바꿈만 뺀다) */
const cleanName = (s: string) => s.replace(/[\r\n]/g, " ").slice(0, 40);
const reasonOf = (kind: TicketKind, ch: number, n: number, renew: boolean) =>
  kind === "farm" ? `farm:${n}번 양식장 좌대 ${renew ? "연장" : "입장권"} (${ch}채널)` : `raft:${n}번 좌대 ${renew ? "연장" : "입장권"} (${ch}채널)`;

// ── 메모리 (로컬·시험) ──
export class MemoryRaft implements RaftStore {
  constructor(readonly kind: TicketKind = "raft") {}
  private boards = new Map<number, Map<number, RaftHold>>();
  private owns = new Map<string, RaftOwn>();
  private cools = new Map<string, number>();
  private days = new Map<string, number>();
  /** 12/12 관리자 선물 무료 입장권 (Redis {kind}:free:{계정}) */
  private frees = new Map<string, number>();

  /** 12/12 선물 받기(MemoryGifts)가 부른다 — 기다림 없이 바로 */
  freeNow(acct: string): number {
    return this.frees.get(acct) ?? 0;
  }
  giveFreeNow(acct: string, n: number): void {
    if (n > 0) this.frees.set(acct, (this.frees.get(acct) ?? 0) + Math.floor(n));
  }

  private bd(ch: number) {
    let b = this.boards.get(ch);
    if (!b) this.boards.set(ch, (b = new Map()));
    return b;
  }
  async board(ch: number): Promise<RaftHold[]> {
    return [...this.bd(ch).values()].map((h) => ({ ...h }));
  }
  async mine(acct: string, ch: number, day: string) {
    const own = this.owns.get(acct);
    return { own: own ? { ...own } : null, coolUntil: this.cools.get(`${ch}:${acct}`) ?? 0, used: this.days.get(`${day}:${acct}`) ?? 0, free: this.frees?.get(acct) ?? 0 };
  }
  private stats(acct: string, min: number) {
    // 개발 서버가 옛 모듈의 메모리 저장소를 들고 있을 수 있어 메서드가 있을 때만 (칭호 기록이 사기를 막지 않게)
    const t = getTitleStats() as Partial<MemoryTitleStats>;
    if (this.kind === "farm") {
      if (typeof t.bumpFarm === "function") t.bumpFarm(acct, min);
    } else if (typeof t.bumpRaft === "function") t.bumpRaft(acct, min);
  }
  private async charge(acct: string, price: number, reason: string, now: number): Promise<number | null> {
    return getAccounts().spend(acct, price, reason, now);
  }
  /** 12/9 사기·연장을 한 줄로 (확인 → 포인트 빼기(비동기) → 기록 사이에 다른 사기가 끼면 둘 다 팔렸다 — Redis는 Lua 하나라 원래 한 번만) */
  private chain: Promise<unknown> = Promise.resolve();
  private serial<T>(f: () => Promise<T>): Promise<T> {
    const run = this.chain.then(f, f);
    this.chain = run.catch(() => undefined);
    return run;
  }
  buy(acct: string, name: string, ch: number, n: number, now: number): Promise<RaftDeal> {
    return this.serial(() => this.buyNow(acct, name, ch, n, now));
  }
  renew(acct: string, now: number): Promise<RaftDeal> {
    return this.serial(() => this.renewNow(acct, now));
  }
  private async buyNow(acct: string, name: string, ch: number, n: number, now: number): Promise<RaftDeal> {
    const day = kstDay(now);
    const own = this.owns.get(acct);
    if (own && own.until > now) return { ok: false, why: "HAVE", n: own.n, ch: own.ch, until: own.until };
    const cool = this.cools.get(`${ch}:${acct}`) ?? 0;
    if (cool > 0 && now < cool + RAFT_REBUY_WAIT_MS) return { ok: false, why: "WAIT", until: cool + RAFT_REBUY_WAIT_MS };
    const b = this.bd(ch);
    const cur = b.get(n);
    if (cur && cur.until > now) return { ok: false, why: "SOLD", until: cur.until };
    const min = raftGrantMin(dailyMinOf(this.kind) - (this.days.get(`${day}:${acct}`) ?? 0));
    if (min < 1) return { ok: false, why: "DAY" };
    // 12/12 선물로 받은 무료 입장권이 있으면 그것부터 (포인트는 그대로 — 하루 시간·다시 사기 규칙은 같다)
    this.frees ??= new Map();
    const free = (this.frees.get(acct) ?? 0) > 0;
    const price = free ? 0 : raftPriceFor(min);
    const points = free ? ((await getAccounts().summaries([acct]))[0]?.points ?? 0) : await this.charge(acct, price, reasonOf(this.kind, ch, n, false), now);
    if (points === null) return { ok: false, why: "POINTS" };
    if (free) this.frees.set(acct, (this.frees.get(acct) ?? 1) - 1);
    for (const [k, h] of b) if (h.until <= now) b.delete(k);
    const until = now + min * 60_000;
    b.set(n, { n, acct, until, renews: 0, start: now, name: cleanName(name) });
    this.owns.set(acct, { ch, n, until, renews: 0 });
    this.cools.set(`${ch}:${acct}`, until);
    this.days.set(`${day}:${acct}`, (this.days.get(`${day}:${acct}`) ?? 0) + min);
    this.stats(acct, min);
    return { ok: true, until, min, price, points, renews: 0 };
  }
  private async renewNow(acct: string, now: number): Promise<RaftDeal> {
    const day = kstDay(now);
    const own = this.owns.get(acct);
    if (!own || own.until <= now) return { ok: false, why: "NONE" };
    if (own.until - now > RAFT_RENEW_WINDOW_MS) return { ok: false, why: "EARLY", until: own.until };
    if (own.renews >= RAFT_RENEW_MAX) return { ok: false, why: "MAX" };
    const min = raftGrantMin(dailyMinOf(this.kind) - (this.days.get(`${day}:${acct}`) ?? 0));
    if (min < 1) return { ok: false, why: "DAY" };
    const price = raftPriceFor(min);
    const points = await this.charge(acct, price, reasonOf(this.kind, own.ch, own.n, true), now);
    if (points === null) return { ok: false, why: "POINTS" };
    const until = own.until + min * 60_000;
    const renews = own.renews + 1;
    const h = this.bd(own.ch).get(own.n);
    this.bd(own.ch).set(own.n, { n: own.n, acct, until, renews, start: h?.acct === acct ? h.start : now, name: h?.acct === acct ? h.name : "" });
    this.owns.set(acct, { ...own, until, renews });
    this.cools.set(`${own.ch}:${acct}`, until);
    this.days.set(`${day}:${acct}`, (this.days.get(`${day}:${acct}`) ?? 0) + min);
    this.stats(acct, min);
    return { ok: true, until, min, price, points, renews };
  }
  async devLeft(acct: string, leftMs: number, now: number): Promise<RaftOwn | null> {
    const own = this.owns.get(acct);
    if (!own || own.until <= now) return null;
    const until = now + Math.max(0, leftMs);
    const h = this.bd(own.ch).get(own.n);
    if (h && h.acct === acct) h.until = until;
    own.until = until;
    this.cools.set(`${own.ch}:${acct}`, until);
    return { ...own };
  }
  async usedToday(accts: readonly string[], day: string): Promise<number[]> {
    return accts.map((a) => this.days.get(`${day}:${a}`) ?? 0);
  }
}

// ── Redis ──
// 값 계산(분 비례 값)은 Lua 안에서 protocol raftPriceFor와 같은 식으로 (Math.round = floor(x + 0.5), 양수만)
const PRICE_FN = (kind: TicketKind) => `
local function price(m)
  if m >= ${RAFT_TICKET_MIN} then return ${RAFT_PRICE} end
  return math.max(${RAFT_PRICE_MIN}, math.floor((${RAFT_PRICE} * m / ${RAFT_TICKET_MIN}) / 10 + 0.5) * 10)
end
local function charge(acctKey, ledgerKey, econKey, amount, now, reason)
  if tonumber(redis.call('HGET', acctKey, 'points') or '0') < amount then return nil end
  local left = redis.call('HINCRBY', acctKey, 'points', -amount)
  redis.call('LPUSH', ledgerKey, '{"at":' .. now .. ',"amount":-' .. amount .. ',"reason":"' .. reason .. '"}')
  redis.call('LTRIM', ledgerKey, 0, 99)
  redis.call('HINCRBY', econKey, 'spend:${kind}', amount)
  redis.call('EXPIRE', econKey, ${ECON_TTL_SEC})
  return left
end
local function prune(boardKey, now)
  local all = redis.call('HGETALL', boardKey)
  for i = 1, #all, 2 do
    local u = tonumber(string.match(all[i + 1], '^[^|]+|(%d+)|') or '0')
    if u <= now then redis.call('HDEL', boardKey, all[i]) end
  end
end
`;

/** 칭호 기록: 좌대 rafts·raftMin (좌대 단골·밤낚시 장인) · 12/9 양식장 farms·farmMin (양식장 단골·가두리 밤지기) — 따로 센다 */
const TITLE_LUA_OF = (kind: TicketKind) => `redis.call('HINCRBY', KEYS[8], '${kind === "farm" ? "farms" : "rafts"}', 1)
redis.call('HINCRBY', KEYS[8], '${kind === "farm" ? "farmMin" : "raftMin"}', m)
`;

// KEYS: board, own, cool, day, acct, ledger, econ, titleStats, 12/12 free(무료 입장권)
// ARGV: 계정, 번호, now, 이름, 채널, 사용 사유
// → {1, 끝, 분, 값, 남은 포인트} | {-1 HAVE, 번호, 채널, 끝} | {-2 WAIT, 풀리는 시각} | {-3 SOLD, 끝} | {-4 DAY} | {-5 POINTS}
const BUY_LUA_OF = (kind: TicketKind) => `${PRICE_FN(kind)}
local now = tonumber(ARGV[3])
local own = redis.call('GET', KEYS[2])
if own then
  local och, on, ou = string.match(own, '^(%d+)|(%d+)|(%d+)|')
  if ou and tonumber(ou) > now then return {-1, tonumber(on), tonumber(och), tonumber(ou)} end
end
local cool = tonumber(redis.call('GET', KEYS[3]) or '0')
if cool > 0 and now < cool + ${RAFT_REBUY_WAIT_MS} then return {-2, cool + ${RAFT_REBUY_WAIT_MS}} end
local cur = redis.call('HGET', KEYS[1], ARGV[2])
if cur then
  local cu = tonumber(string.match(cur, '^[^|]+|(%d+)|') or '0')
  if cu > now then return {-3, cu} end
end
local used = tonumber(redis.call('GET', KEYS[4]) or '0')
local m = math.min(${RAFT_TICKET_MIN}, ${dailyMinOf(kind)} - used)
if m < 1 then return {-4} end
local p = price(m)
local left
-- 12/12 선물로 받은 무료 입장권(KEYS[9])이 있으면 그것부터 쓴다 (값 0 · 포인트 그대로)
if tonumber(redis.call('GET', KEYS[9]) or '0') > 0 then
  p = 0
  redis.call('DECR', KEYS[9])
  left = tonumber(redis.call('HGET', KEYS[5], 'points') or '0')
else
  left = charge(KEYS[5], KEYS[6], KEYS[7], p, now, ARGV[6])
end
if not left then return {-5, p} end
prune(KEYS[1], now)
local u = now + m * 60000
redis.call('HSET', KEYS[1], ARGV[2], ARGV[1] .. '|' .. u .. '|0|' .. now .. '|' .. ARGV[4])
redis.call('SET', KEYS[2], ARGV[5] .. '|' .. ARGV[2] .. '|' .. u .. '|0', 'PX', u - now + ${RAFT_REBUY_WAIT_MS + 60_000})
redis.call('SET', KEYS[3], u, 'PX', u - now + ${RAFT_REBUY_WAIT_MS})
redis.call('INCRBY', KEYS[4], m)
redis.call('EXPIRE', KEYS[4], ${RAFT_DAY_TTL_SEC})
${TITLE_LUA_OF(kind)}return {1, u, m, p, left}
`;

// KEYS: board, own, cool, day, acct, ledger, econ, titleStats  ARGV: 계정, now, 채널(own에서 읽은 것), 사용 사유
// → {1, 끝, 분, 값, 남은 포인트, 연장 수} | {-6 NONE} | {-7 EARLY, 끝} | {-8 MAX} | {-4 DAY} | {-5 POINTS}
const RENEW_LUA_OF = (kind: TicketKind) => `${PRICE_FN(kind)}
local now = tonumber(ARGV[2])
local own = redis.call('GET', KEYS[2])
if not own then return {-6} end
local och, on, ou, orn = string.match(own, '^(%d+)|(%d+)|(%d+)|(%d+)$')
if not ou or och ~= ARGV[3] then return {-6} end
ou = tonumber(ou)
orn = tonumber(orn)
if ou <= now then return {-6} end
if ou - now > ${RAFT_RENEW_WINDOW_MS} then return {-7, ou} end
if orn >= ${RAFT_RENEW_MAX} then return {-8} end
local used = tonumber(redis.call('GET', KEYS[4]) or '0')
local m = math.min(${RAFT_TICKET_MIN}, ${dailyMinOf(kind)} - used)
if m < 1 then return {-4} end
local p = price(m)
local left = charge(KEYS[5], KEYS[6], KEYS[7], p, now, ARGV[4])
if not left then return {-5, p} end
local u = ou + m * 60000
local rn = orn + 1
local cur = redis.call('HGET', KEYS[1], on)
local start, name = now, ''
if cur then
  local ca, cs, cn = string.match(cur, '^([^|]+)|%d+|%d+|(%d+)|(.*)$')
  if ca == ARGV[1] then start, name = cs, cn end
end
redis.call('HSET', KEYS[1], on, ARGV[1] .. '|' .. u .. '|' .. rn .. '|' .. start .. '|' .. name)
redis.call('SET', KEYS[2], och .. '|' .. on .. '|' .. u .. '|' .. rn, 'PX', u - now + ${RAFT_REBUY_WAIT_MS + 60_000})
redis.call('SET', KEYS[3], u, 'PX', u - now + ${RAFT_REBUY_WAIT_MS})
redis.call('INCRBY', KEYS[4], m)
redis.call('EXPIRE', KEYS[4], ${RAFT_DAY_TTL_SEC})
${TITLE_LUA_OF(kind)}return {1, u, m, p, left, rn}
`;

// 개발 전용. KEYS: board, own, cool  ARGV: 계정, 새 끝, now
const DEV_LEFT_LUA = `
local own = redis.call('GET', KEYS[2])
if not own then return nil end
local och, on, ou, orn = string.match(own, '^(%d+)|(%d+)|(%d+)|(%d+)$')
if not ou or tonumber(ou) <= tonumber(ARGV[3]) then return nil end
local u = tonumber(ARGV[2])
local cur = redis.call('HGET', KEYS[1], on)
if cur then
  local ca, crn, cs, cn = string.match(cur, '^([^|]+)|%d+|(%d+)|(%d+)|(.*)$')
  if ca == ARGV[1] then redis.call('HSET', KEYS[1], on, ca .. '|' .. u .. '|' .. crn .. '|' .. cs .. '|' .. cn) end
end
local v = och .. '|' .. on .. '|' .. u .. '|' .. orn
redis.call('SET', KEYS[2], v, 'PX', math.max(1000, u - tonumber(ARGV[3]) + ${RAFT_REBUY_WAIT_MS + 60_000}))
redis.call('SET', KEYS[3], u, 'PX', math.max(1000, u - tonumber(ARGV[3]) + ${RAFT_REBUY_WAIT_MS}))
return v
`;

const FAIL: Record<number, RaftFail> = { [-1]: "HAVE", [-2]: "WAIT", [-3]: "SOLD", [-4]: "DAY", [-5]: "POINTS", [-6]: "NONE", [-7]: "EARLY", [-8]: "MAX" };

export class RedisRaft implements RaftStore {
  private redis: Redis;
  private readonly keys: ReturnType<typeof keysOf>;
  private readonly buyLua: string;
  private readonly renewLua: string;
  constructor(
    conn: { url: string; token: string },
    readonly kind: TicketKind = "raft",
  ) {
    this.redis = redisClient(conn, kind);
    this.keys = keysOf(kind);
    this.buyLua = BUY_LUA_OF(kind);
    this.renewLua = RENEW_LUA_OF(kind);
  }
  async board(ch: number): Promise<RaftHold[]> {
    // HGETALL은 객체로 올 때도, [필드, 값, …] 배열로 올 때도 있다 (메모리 redis-hmget-array — 둘 다 받는다)
    const raw = (await this.redis.hgetall<Record<string, string>>(this.keys.board(ch))) as unknown;
    const pairs: [string, unknown][] = Array.isArray(raw) ? Array.from({ length: Math.floor(raw.length / 2) }, (_, i) => [String(raw[2 * i]), raw[2 * i + 1]]) : Object.entries((raw ?? {}) as Record<string, unknown>);
    return pairs
      .map(([n, raw]) => parseHold(Number(n), String(raw)))
      .filter((h): h is RaftHold => !!h);
  }
  async mine(acct: string, ch: number, day: string) {
    const r = (await this.redis.mget<(string | number | null)[]>(this.keys.own(acct), this.keys.cool(ch, acct), this.keys.day(day, acct), this.keys.free(acct))) ?? [];
    return { own: parseOwn(r[0] === null || r[0] === undefined ? null : String(r[0])), coolUntil: Number(r[1]) || 0, used: Number(r[2]) || 0, free: Math.max(0, Number(r[3]) || 0) };
  }
  async usedToday(accts: readonly string[], day: string): Promise<number[]> {
    const out: number[] = [];
    for (let i = 0; i < accts.length; i += USED_MGET_CHUNK) {
      const part = accts.slice(i, i + USED_MGET_CHUNK);
      const r = (await this.redis.mget<(string | number | null)[]>(...part.map((a) => this.keys.day(day, a)))) ?? [];
      out.push(...part.map((_, j) => Number(r[j]) || 0));
    }
    return out;
  }
  private async keysFor(acct: string, ch: number, now: number) {
    const day = kstDay(now);
    return [this.keys.board(ch), this.keys.own(acct), this.keys.cool(ch, acct), this.keys.day(day, acct), K.acct(acct), K.ledger(acct), await econKeyFor(acct, day), titleStatsKey(acct), this.keys.free(acct)];
  }
  private deal(r: unknown, renew: boolean): RaftDeal {
    const a = (Array.isArray(r) ? r : []).map(Number);
    if (a[0] === 1) return { ok: true, until: a[1], min: a[2], price: a[3], points: a[4], renews: renew ? a[5] : 0 };
    const why = FAIL[a[0]] ?? "NONE";
    if (why === "HAVE") return { ok: false, why, n: a[1], ch: a[2], until: a[3] };
    if (why === "WAIT" || why === "SOLD" || why === "EARLY") return { ok: false, why, until: a[1] };
    return { ok: false, why };
  }
  async buy(acct: string, name: string, ch: number, n: number, now: number): Promise<RaftDeal> {
    const r = await this.redis.eval(this.buyLua, await this.keysFor(acct, ch, now), [acct, String(n), String(now), cleanName(name), String(ch), reasonOf(this.kind, ch, n, false)]);
    return this.deal(r, false);
  }
  async renew(acct: string, now: number): Promise<RaftDeal> {
    const own = parseOwn(await this.redis.get<string>(this.keys.own(acct)));
    if (!own || own.until <= now) return { ok: false, why: "NONE" };
    const r = await this.redis.eval(this.renewLua, await this.keysFor(acct, own.ch, now), [acct, String(now), String(own.ch), reasonOf(this.kind, own.ch, own.n, true)]);
    return this.deal(r, true);
  }
  async devLeft(acct: string, leftMs: number, now: number): Promise<RaftOwn | null> {
    const own = parseOwn(await this.redis.get<string>(this.keys.own(acct)));
    if (!own) return null;
    const v = await this.redis.eval(DEV_LEFT_LUA, [this.keys.board(own.ch), this.keys.own(acct), this.keys.cool(own.ch, acct)], [acct, String(now + Math.max(0, leftMs)), String(now)]);
    return parseOwn(v === null || v === undefined ? null : String(v));
  }
}

const g = globalThis as typeof globalThis & { __tombRaft?: RaftStore; __tombFarm?: RaftStore };

/** 입장권 저장소 (kind raft = 캠핑장 좌대 · 12/9 farm = 바닷가 양식장 — 같은 규칙, 키·하루 한도 따로) */
export function getRaftStore(kind: TicketKind = "raft"): RaftStore {
  const slot = kind === "farm" ? "__tombFarm" : "__tombRaft";
  const cur = g[slot];
  const conn = env.redis();
  if (conn) return cur instanceof RedisRaft && cur.kind === kind ? cur : (g[slot] = new RedisRaft(conn, kind));
  if (env.isProd()) throw new Error("[raft] Redis 환경변수가 없습니다.");
  if (cur instanceof MemoryRaft && (cur.kind ?? "raft") === kind) return cur;
  return (g[slot] = cur ? Object.assign(new MemoryRaft(kind), cur, { kind }) : new MemoryRaft(kind));
}
