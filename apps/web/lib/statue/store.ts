import type { Redis } from "@upstash/redis";
import { redisClient } from "../redisUsage";
import type { BlessRecord, StatueRankEntry } from "./rules";

// 12/7 기부 동상 저장소 (메모리 = 로컬·테스트, Redis = 운영). 규칙은 lib/statue/rules, 흐름은 lib/statue/service.
//
// Redis 키 (이 파일에서만 쓴다)
//  - statue:total        ZSET 계정 id → 누적 기부 금액 = 순위 점수 (12/16 — 줄지 않는다. 기부할 때 ZINCRBY)
//  - statue:total:init   STRING "done" = statue:total을 statue:given으로 처음 맞췄다 (그 전에는 읽기·기부가 맞출 때까지 기다린다 — 빈 판으로 즉위 확성기가 잘못 나가지 않게)
//  - statue:total:sync   STRING 맞추기 잠금 (SET NX EX 10분 — 풀지 않는다: 서버 전체에서 10분에 한 번만 statue:given 전체로 맞춘다)
//  - statue:score        ZSET (12/7~12/16 매일 10% 줄던 옛 기준일 점수 — 지우지 않고 더는 쓰지 않는다)
//  - statue:at           HASH 계정 id → 마지막 기부 시각(ms) = 지금 점수에 도달한 때 (동점 순서)
//  - statue:given        HASH 계정 id → 평생 누적 소각량 (줄지 않는다 — HINCRBY로 원자적으로 더한다. 12/7 평생 소각 칭호 기준 · lib/titlesServer가 읽는다)
//  - statue:king         STRING 마지막으로 알린 1위 계정 id (GETSET — 즉위 확성기를 한 번만)
//  - statue:v            STRING 순위·축복이 바뀐 시각(ms) — 화면이 /api/statue?v=로 다시 받는 판 번호
//  - statue:bless        STRING 마지막 축복 JSON (SET NX PX 쿨타임 4시간 — 서버 전체 쿨타임 하나. 키가 있으면 쿨타임 중)
//  - statue:bless:to:{id} SET 그 축복을 받은 계정 (내린 순간 접속 중이던 사람, 효과 시간 + 여유 뒤 사라짐)

const KEY = {
  total: "statue:total",
  totalInit: "statue:total:init",
  totalSync: "statue:total:sync",
  /** 옛 감소 점수 (안 쓴다 — 지우지 않는다) */
  score: "statue:score",
  at: "statue:at",
  given: "statue:given",
  king: "statue:king",
  v: "statue:v",
  bless: "statue:bless",
  to: (id: string) => `statue:bless:to:${id}`,
};
export const STATUE_KEYS = KEY;

/**
 * 12/16 순위 점수(statue:total)를 진짜 누적값 평생 소각량(statue:given) 전체로 맞추는 간격.
 * 기부는 둘 다 더하지만, 옛 버전 서버가 받은 기부(배포 순간)·개발용 평생 소각량 더하기는 given에만 들어가서 이 간격 안에 따라잡는다
 */
export const STATUE_SYNC_MS = 10 * 60_000;

export interface StatueStore {
  /** 기부 기록 (순위 점수 더하기 + 도달 시각 + 평생 합계). 새 순위 점수 · 새 평생 누적 소각량 */
  donate(acct: string, amount: number, at: number): Promise<{ score: number; given: number }>;
  /** 12/7 평생 누적 소각량 (줄지 않는다 — 기록 없으면 0) */
  lifetime(acct: string): Promise<number>;
  /** 12/7 개발 QA: 평생 누적 소각량만 더한다 (순위 점수는 그대로 — 레이스 판을 흔들지 않고 칭호 단계를 시험). 새 값 */
  addLifetime(acct: string, amount: number): Promise<number>;
  /** 누적 기부 금액 높은 순 n명 (도달 시각 포함) */
  top(n: number): Promise<StatueRankEntry[]>;
  /** 내 누적 기부 금액·도달 시각 (기록 없으면 null) */
  entry(acct: string): Promise<StatueRankEntry | null>;
  /** 누적 기부 금액이 score보다 큰 계정 수 */
  countAbove(score: number): Promise<number>;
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
  // 12/16 순위 점수 = 누적 기부 금액 (칸 이름 total — 개발 서버 HMR로 옛 객체의 감소 점수 scores가 옮겨 와도 쓰지 않는다)
  private total = new Map<string, number>();
  /** 마지막으로 given 전체로 맞춘 때 (Redis statue:total:sync와 같은 일) */
  private syncedAt = -Infinity;
  /** 시계 (시험에서 바꾼다) */
  private clock = (): number => Date.now();
  private ats = new Map<string, number>();
  private given = new Map<string, number>();
  private king: string | null = null;
  private v = 0;
  private last: BlessRecord | null = null;
  private to = new Map<string, Set<string>>();

  /** 12/16 맞추기: 10분에 한 번 평생 소각량 전체로 (큰 쪽 — given ≥ total) */
  private ensureTotal(): void {
    const now = this.clock();
    if (now - this.syncedAt < STATUE_SYNC_MS) return;
    this.syncedAt = now;
    for (const [acct, n] of this.given) if (n > (this.total.get(acct) ?? 0)) this.total.set(acct, n);
  }
  async donate(acct: string, amount: number, at: number): Promise<{ score: number; given: number }> {
    this.ensureTotal();
    const score = (this.total.get(acct) ?? 0) + amount;
    this.total.set(acct, score);
    this.ats.set(acct, at);
    const given = (this.given.get(acct) ?? 0) + amount;
    this.given.set(acct, given);
    return { score, given };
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
    this.ensureTotal();
    return [...this.total]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1))
      .slice(0, n)
      .map(([accountId, score]) => ({ accountId, score, at: this.ats.get(accountId) ?? 0 }));
  }
  async entry(acct: string): Promise<StatueRankEntry | null> {
    this.ensureTotal();
    const score = this.total.get(acct);
    return score === undefined ? null : { accountId: acct, score, at: this.ats.get(acct) ?? 0 };
  }
  async countAbove(score: number): Promise<number> {
    this.ensureTotal();
    let c = 0;
    for (const s of this.total.values()) if (s > score) c++;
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

/** HGETALL 결과 → [필드, 값] (자동 직렬화를 끄면 평평한 배열, 켜져 있으면 객체) */
function hgetallPairs(raw: unknown): [string, unknown][] {
  if (Array.isArray(raw)) {
    const out: [string, unknown][] = [];
    for (let i = 0; i + 1 < raw.length; i += 2) out.push([String(raw[i]), raw[i + 1]]);
    return out;
  }
  return raw && typeof raw === "object" ? Object.entries(raw as Record<string, unknown>) : [];
}

/** 처음 맞추기를 다른 곳이 하는 동안 기다리는 간격·횟수 (최대 약 10초) */
const INIT_WAIT_MS = 100;
const INIT_TRIES = 100;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class RedisStatueStore implements StatueStore {
  private redis: Redis;
  /** 이 인스턴스가 마지막으로 맞추기를 시작한 때 · 처음 맞춘 판(init)을 봤는지 · 지금 맞추는 중 */
  private syncedAt = -Infinity;
  private inited = false;
  private syncing: Promise<void> | null = null;
  /** 시계 (시험에서 바꾼다) */
  private clock = (): number => Date.now();

  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "statue");
  }

  /**
   * 12/16 맞추기: 읽기·기부 앞에서, 이 인스턴스가 10분 안에 확인하지 않았으면 잠금(SET NX EX 10분)을 잡은 한 곳만
   * statue:given 전체 HGETALL → statue:total ZADD GT 한 번 (기부는 total을 먼저 더하니 given ≥ total — 큰 쪽이 맞는 값, 동시 기부를 덮지 않는다).
   * 처음 맞춘 판(statue:total:init)을 보기 전에는 기다리고, 그 뒤로는 기다리지 않는다 (실패하면 로그만 — 다음 10분에 다시)
   */
  private ensureTotal(): Promise<void> {
    if (!this.syncing && this.clock() - this.syncedAt >= STATUE_SYNC_MS) {
      this.syncedAt = this.clock();
      const first = !this.inited;
      const run = this.sync()
        .then(() => {
          this.inited = true;
        })
        .finally(() => {
          this.syncing = null;
        });
      this.syncing = run;
      run.catch((e: unknown) => {
        if (first) this.syncedAt = -Infinity; // 처음 것은 다음 요청에서 다시 (기다리던 요청은 실패를 받는다)
        else console.warn("[statue] 누적 순위 맞추기 실패", e);
      });
    }
    return this.inited || !this.syncing ? Promise.resolve() : this.syncing;
  }
  private async sync(): Promise<void> {
    for (let i = 0; i < INIT_TRIES; i++) {
      if ((await this.redis.set(KEY.totalSync, "1", { nx: true, ex: STATUE_SYNC_MS / 1000 })) !== null) {
        try {
          const rows = hgetallPairs(await this.redis.hgetall(KEY.given))
            .map(([member, v]) => ({ member, score: Number(v) || 0 }))
            .filter((r) => r.score > 0);
          for (let j = 0; j < rows.length; j += 1000) {
            const [first, ...rest] = rows.slice(j, j + 1000);
            await this.redis.zadd(KEY.total, { gt: true }, first, ...rest);
          }
          await this.redis.set(KEY.totalInit, "done");
        } catch (e) {
          // 못 맞췄으면 잠금을 풀어 다른 곳이 곧 다시 하게
          await this.redis.del(KEY.totalSync).catch(() => {});
          throw e;
        }
        return;
      }
      // 다른 곳이 10분 안에 맞췄다(또는 맞추는 중) — 처음 맞춘 판이 있으면 그대로 쓴다
      if (this.inited || (await this.redis.get(KEY.totalInit)) !== null) return;
      await sleep(INIT_WAIT_MS);
    }
    throw new Error("[statue] 누적 순위 처음 맞추기를 기다리다 끝났어요");
  }

  async donate(acct: string, amount: number, at: number): Promise<{ score: number; given: number }> {
    await this.ensureTotal();
    // ZINCRBY·HINCRBY는 원자적 (같은 계정이 동시에 기부해도 둘 다 더해진다). 도달 시각은 나중 기부가 덮는다
    const p = this.redis.pipeline();
    p.zincrby(KEY.total, amount, acct);
    p.hset(KEY.at, { [acct]: String(at) });
    p.hincrby(KEY.given, acct, amount);
    const out = (await p.exec()) as unknown[];
    return { score: Number(out[0]) || 0, given: Number(out[2]) || 0 };
  }
  async lifetime(acct: string): Promise<number> {
    return Number(await this.redis.hget(KEY.given, acct)) || 0;
  }
  async addLifetime(acct: string, amount: number): Promise<number> {
    return Number(await this.redis.hincrby(KEY.given, acct, amount)) || 0;
  }
  async top(n: number): Promise<StatueRankEntry[]> {
    await this.ensureTotal();
    const flat = ((await this.redis.zrange(KEY.total, 0, n - 1, { rev: true, withScores: true })) ?? []) as unknown[];
    const rows: { accountId: string; score: number }[] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) rows.push({ accountId: String(flat[i]), score: Number(flat[i + 1]) });
    if (!rows.length) return [];
    const ids = rows.map((r) => r.accountId);
    const ats = hmgetValues(await this.redis.hmget(KEY.at, ...ids), ids);
    return rows.map((r, i) => ({ ...r, at: Number(ats[i] ?? 0) || 0 }));
  }
  async entry(acct: string): Promise<StatueRankEntry | null> {
    await this.ensureTotal();
    const p = this.redis.pipeline();
    p.zscore(KEY.total, acct);
    p.hget(KEY.at, acct);
    const [s, a] = (await p.exec()) as unknown[];
    if (s === null || s === undefined) return null;
    return { accountId: acct, score: Number(s), at: Number(a ?? 0) || 0 };
  }
  async countAbove(score: number): Promise<number> {
    await this.ensureTotal();
    return Number(await this.redis.zcount(KEY.total, `(${score}`, "+inf"));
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
