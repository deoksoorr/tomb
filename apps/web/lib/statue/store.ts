import type { Redis } from "@upstash/redis";
import { redisClient } from "../redisUsage";
import type { BlessRecord, StatueRankEntry } from "./rules";

// 12/7 기부 동상 저장소 (메모리 = 로컬·테스트, Redis = 운영). 규칙은 lib/statue/rules, 흐름은 lib/statue/service.
//
// Redis 키 (이 파일에서만 쓴다)
//  - statue:score        ZSET 계정 id → 기준일 점수 (rules normOf — 기부할 때 ZINCRBY, 줄어드는 건 읽을 때 곱한다)
//  - statue:at           HASH 계정 id → 마지막 기부 시각(ms) = 지금 점수에 도달한 때 (동점 순서)
//  - statue:given        HASH 계정 id → 평생 누적 소각량 (줄지 않는다 — HINCRBY로 원자적으로 더한다. 12/7 평생 소각 칭호 기준 · lib/titlesServer가 읽는다)
//  - statue:king         STRING 마지막으로 알린 1위 계정 id (GETSET — 즉위 확성기를 한 번만)
//  - statue:v            STRING 순위·축복이 바뀐 시각(ms) — 화면이 /api/statue?v=로 다시 받는 판 번호
//  - statue:bless        STRING 마지막 축복 JSON (SET NX PX 쿨타임 4시간 — 서버 전체 쿨타임 하나. 키가 있으면 쿨타임 중)
//  - statue:bless:to:{id} SET 그 축복을 받은 계정 (내린 순간 접속 중이던 사람, 효과 시간 + 여유 뒤 사라짐)

const KEY = {
  score: "statue:score",
  at: "statue:at",
  given: "statue:given",
  king: "statue:king",
  v: "statue:v",
  bless: "statue:bless",
  to: (id: string) => `statue:bless:to:${id}`,
};
export const STATUE_KEYS = KEY;

export interface StatueStore {
  /** 기부 기록 (점수 더하기 + 도달 시각 + 평생 합계). 새 기준일 점수 · 새 평생 누적 소각량 */
  donate(acct: string, norm: number, amount: number, at: number): Promise<{ norm: number; given: number }>;
  /** 12/7 평생 누적 소각량 (줄지 않는다 — 기록 없으면 0) */
  lifetime(acct: string): Promise<number>;
  /** 12/7 개발 QA: 평생 누적 소각량만 더한다 (순위 점수는 그대로 — 레이스 판을 흔들지 않고 칭호 단계를 시험). 새 값 */
  addLifetime(acct: string, amount: number): Promise<number>;
  /** 기준일 점수 높은 순 n명 (도달 시각 포함) */
  top(n: number): Promise<StatueRankEntry[]>;
  /** 내 기준일 점수·도달 시각 (기록 없으면 null) */
  entry(acct: string): Promise<StatueRankEntry | null>;
  /** 기준일 점수가 norm보다 큰 계정 수 */
  countAbove(norm: number): Promise<number>;
  /** 1위 바꿔 적기 → 그 전에 적힌 1위 (없으면 null) */
  swapKing(acct: string): Promise<string | null>;
  version(): Promise<number>;
  setVersion(v: number): Promise<void>;
  /** 쿨타임이 없을 때만 축복을 적는다 (쿨타임 동안 유지). 적었으면 true */
  claimBless(rec: BlessRecord, now: number): Promise<boolean>;
  /** 마지막 축복 (쿨타임이 지나면 null) */
  bless(now: number): Promise<BlessRecord | null>;
  /** 축복 받는 사람 적기 */
  giveBless(id: string, ids: readonly string[], ttlSec: number): Promise<void>;
  /** 그 축복을 받았는지 */
  hasBless(id: string, acct: string): Promise<boolean>;
  /** 개발: 축복 쿨타임 지우기 */
  clearBless(): Promise<void>;
}

function parseBless(raw: unknown): BlessRecord | null {
  if (typeof raw !== "string" || !raw) return null;
  try {
    const v = JSON.parse(raw) as BlessRecord;
    return v && typeof v.id === "string" && typeof v.until === "number" && typeof v.coolUntil === "number" ? v : null;
  } catch {
    return null;
  }
}

// ── 메모리 ──

export class MemoryStatueStore implements StatueStore {
  private scores = new Map<string, number>();
  private ats = new Map<string, number>();
  private given = new Map<string, number>();
  private king: string | null = null;
  private v = 0;
  private last: BlessRecord | null = null;
  private to = new Map<string, Set<string>>();

  async donate(acct: string, norm: number, amount: number, at: number): Promise<{ norm: number; given: number }> {
    const n = (this.scores.get(acct) ?? 0) + norm;
    this.scores.set(acct, n);
    this.ats.set(acct, at);
    const given = (this.given.get(acct) ?? 0) + amount;
    this.given.set(acct, given);
    return { norm: n, given };
  }
  // 메모리 칸 이름 given은 그대로 둔다 (개발 서버 HMR: getStatueStore가 옛 객체 값을 Object.assign으로 옮긴다)
  async lifetime(acct: string): Promise<number> {
    return this.given.get(acct) ?? 0;
  }
  async addLifetime(acct: string, amount: number): Promise<number> {
    const n = (this.given.get(acct) ?? 0) + amount;
    this.given.set(acct, n);
    return n;
  }
  async top(n: number): Promise<StatueRankEntry[]> {
    return [...this.scores]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))
      .slice(0, n)
      .map(([accountId, norm]) => ({ accountId, norm, at: this.ats.get(accountId) ?? 0 }));
  }
  async entry(acct: string): Promise<StatueRankEntry | null> {
    const norm = this.scores.get(acct);
    return norm === undefined ? null : { accountId: acct, norm, at: this.ats.get(acct) ?? 0 };
  }
  async countAbove(norm: number): Promise<number> {
    let c = 0;
    for (const s of this.scores.values()) if (s > norm) c++;
    return c;
  }
  async swapKing(acct: string): Promise<string | null> {
    const prev = this.king;
    this.king = acct;
    return prev;
  }
  async version(): Promise<number> {
    return this.v;
  }
  async setVersion(v: number): Promise<void> {
    this.v = Math.max(this.v, v);
  }
  async claimBless(rec: BlessRecord, now: number): Promise<boolean> {
    if (this.last && this.last.coolUntil > now) return false;
    this.last = rec;
    return true;
  }
  async bless(now: number): Promise<BlessRecord | null> {
    return this.last && this.last.coolUntil > now ? this.last : null;
  }
  async giveBless(id: string, ids: readonly string[]): Promise<void> {
    const s = this.to.get(id) ?? new Set<string>();
    for (const a of ids) s.add(a);
    this.to.set(id, s);
  }
  async hasBless(id: string, acct: string): Promise<boolean> {
    return this.to.get(id)?.has(acct) ?? false;
  }
  async clearBless(): Promise<void> {
    this.last = null;
  }
}

// ── Redis ──

/** HMGET 결과 → 필드 순서대로 (자동 직렬화를 끄면 배열, 켜져 있으면 객체로 올 수도 있다) */
function hmgetValues(raw: unknown, fields: readonly string[]): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") return fields.map((f) => (raw as Record<string, unknown>)[f] ?? null);
  return fields.map(() => null);
}

export class RedisStatueStore implements StatueStore {
  private redis: Redis;

  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "statue");
  }

  async donate(acct: string, norm: number, amount: number, at: number): Promise<{ norm: number; given: number }> {
    // ZINCRBY·HINCRBY는 원자적 (같은 계정이 동시에 기부해도 둘 다 더해진다). 도달 시각은 나중 기부가 덮는다
    const p = this.redis.pipeline();
    p.zincrby(KEY.score, norm, acct);
    p.hset(KEY.at, { [acct]: String(at) });
    p.hincrby(KEY.given, acct, amount);
    const out = (await p.exec()) as unknown[];
    return { norm: Number(out[0]), given: Number(out[2]) || 0 };
  }
  async lifetime(acct: string): Promise<number> {
    return Number(await this.redis.hget(KEY.given, acct)) || 0;
  }
  async addLifetime(acct: string, amount: number): Promise<number> {
    return Number(await this.redis.hincrby(KEY.given, acct, amount)) || 0;
  }
  async top(n: number): Promise<StatueRankEntry[]> {
    const flat = ((await this.redis.zrange(KEY.score, 0, n - 1, { rev: true, withScores: true })) ?? []) as unknown[];
    const rows: { accountId: string; norm: number }[] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) rows.push({ accountId: String(flat[i]), norm: Number(flat[i + 1]) });
    if (!rows.length) return [];
    const ids = rows.map((r) => r.accountId);
    const ats = hmgetValues(await this.redis.hmget(KEY.at, ...ids), ids);
    return rows.map((r, i) => ({ ...r, at: Number(ats[i] ?? 0) || 0 }));
  }
  async entry(acct: string): Promise<StatueRankEntry | null> {
    const p = this.redis.pipeline();
    p.zscore(KEY.score, acct);
    p.hget(KEY.at, acct);
    const [s, a] = (await p.exec()) as unknown[];
    if (s === null || s === undefined) return null;
    return { accountId: acct, norm: Number(s), at: Number(a ?? 0) || 0 };
  }
  async countAbove(norm: number): Promise<number> {
    return Number(await this.redis.zcount(KEY.score, `(${norm}`, "+inf"));
  }
  async swapKing(acct: string): Promise<string | null> {
    const prev = await this.redis.getset(KEY.king, acct);
    return typeof prev === "string" && prev ? prev : null;
  }
  async version(): Promise<number> {
    return Number(await this.redis.get(KEY.v)) || 0;
  }
  async setVersion(v: number): Promise<void> {
    await this.redis.set(KEY.v, String(v));
  }
  async claimBless(rec: BlessRecord, now: number): Promise<boolean> {
    const ms = Math.max(1, rec.coolUntil - now);
    return (await this.redis.set(KEY.bless, JSON.stringify(rec), { nx: true, px: ms })) !== null;
  }
  async bless(now: number): Promise<BlessRecord | null> {
    const b = parseBless(await this.redis.get(KEY.bless));
    return b && b.coolUntil > now ? b : null;
  }
  async giveBless(id: string, ids: readonly string[], ttlSec: number): Promise<void> {
    if (!ids.length) return;
    const p = this.redis.pipeline();
    for (let i = 0; i < ids.length; i += 500) p.sadd(KEY.to(id), ...(ids.slice(i, i + 500) as [string, ...string[]]));
    p.expire(KEY.to(id), ttlSec);
    await p.exec();
  }
  async hasBless(id: string, acct: string): Promise<boolean> {
    return Number(await this.redis.sismember(KEY.to(id), acct)) === 1;
  }
  async clearBless(): Promise<void> {
    await this.redis.del(KEY.bless);
  }
}

// HMR로 모듈이 다시 로드돼도 로컬 기부 기록이 남게 globalThis에 둔다
const g = globalThis as typeof globalThis & { __tombStatue?: StatueStore };

export function getStatueStore(conn: { url: string; token: string } | null): StatueStore {
  const cur = g.__tombStatue;
  if (conn) return cur instanceof RedisStatueStore ? cur : (g.__tombStatue = new RedisStatueStore(conn));
  if (cur instanceof MemoryStatueStore) return cur;
  return (g.__tombStatue = cur ? Object.assign(new MemoryStatueStore(), cur) : new MemoryStatueStore());
}
