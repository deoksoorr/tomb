import type { Redis } from "@upstash/redis";
import { redisClient } from "../redisUsage";
import type { SignMap } from "./rules";

// 12/17 맵 전광판 저장소 (메모리 = 로컬·시험, Redis = 운영). 규칙은 lib/signboard/rules, 흐름은 lib/signboard/service.
//
// Redis 키 (이 파일에서만 쓴다)
//  - sign:slots:{map}   HASH 칸 시작 시각(ms) → 예약 JSON. 잡기는 HSETNX (같은 칸을 둘이 동시에 잡아도 하나만 된다)
//  - sign:lock:{acct}   STRING 한 사람 예약 잠금 (SET NX PX 5초 — 한 사람이 동시에 눌러 한도 2칸을 넘지 않게)
//  - sign:money:{id}    STRING 돌려준 적 있음 (SET NX EX 60일 — 취소·운영자 환불이 한 예약에 한 번만)
//  - sign:removed       HASH 예약 id → 운영자가 내린 예약 JSON (환불 여부 포함, 14일 지나면 지운다)
//  - sign:log           LIST 처리 기록 JSON (최신 먼저 SIGN_LOG_KEEP줄 — 사기·취소·내리기·환불)

export type SignBooking = {
  id: string;
  map: SignMap;
  /** 칸 시작 (ms — 12/18부터 KST 짝수 시, 2시간 칸) */
  start: number;
  acct: string;
  /** 산 때 닉네임 */
  name: string;
  text: string;
  /** 낸 포인트 */
  paid: number;
  /** 산 시각 */
  at: number;
};
export type SignRemoved = SignBooking & {
  removedAt: number;
  by: string;
  refunded?: number;
  refundedAt?: number;
  refundBy?: string;
};
export type SignLogAct = "book" | "cancel" | "remove" | "refund";
export type SignLogEntry = {
  at: number;
  act: SignLogAct;
  map: SignMap;
  start: number;
  acct: string;
  name: string;
  text: string;
  amount: number;
  by?: string;
};

export const SIGN_LOG_KEEP = 300;
const REMOVED_KEEP_MS = 14 * 86_400_000;
const MONEY_TTL_SEC = 60 * 86_400;

export interface SignStore {
  /** 그 맵의 잡힌 칸 전부 (지난 칸 포함 — 정리는 prune) */
  list(map: SignMap): Promise<SignBooking[]>;
  /** 칸 잡기 (비어 있을 때만). 잡았으면 true */
  claim(b: SignBooking): Promise<boolean>;
  /** 그 칸이 아직 이 예약이면 비운다. 비웠으면 true */
  drop(map: SignMap, start: number, id: string): Promise<boolean>;
  /** 지난 칸 지우기 (before보다 먼저 시작한 칸) */
  prune(map: SignMap, starts: readonly number[]): Promise<void>;
  lock(acct: string, ms: number): Promise<boolean>;
  unlock(acct: string): Promise<void>;
  /** 이 예약에 돌려주기를 처음 하는 것이면 true (취소·환불 한 번만) */
  claimMoney(id: string): Promise<boolean>;
  putRemoved(r: SignRemoved): Promise<void>;
  removed(now: number): Promise<SignRemoved[]>;
  log(e: SignLogEntry): Promise<void>;
  logs(limit: number): Promise<SignLogEntry[]>;
}

function parse<T>(raw: unknown): T | null {
  if (raw && typeof raw === "object") return raw as T;
  if (typeof raw !== "string" || !raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
const isBooking = (b: SignBooking | null): b is SignBooking => !!b && typeof b.id === "string" && typeof b.start === "number" && typeof b.acct === "string";

/** HGETALL 결과 → 값들 (자동 직렬화를 끄면 [필드, 값, …] 평평한 배열, 켜져 있으면 객체) */
function hgetallValues(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw.filter((_, i) => i % 2 === 1);
  if (raw && typeof raw === "object") return Object.values(raw as Record<string, unknown>);
  return [];
}

// ── 메모리 ──

export class MemorySignStore implements SignStore {
  private slots = new Map<SignMap, Map<number, SignBooking>>();
  private locks = new Map<string, number>();
  private money = new Set<string>();
  private gone = new Map<string, SignRemoved>();
  private rows: SignLogEntry[] = [];
  private of(map: SignMap): Map<number, SignBooking> {
    let m = this.slots.get(map);
    if (!m) this.slots.set(map, (m = new Map()));
    return m;
  }
  async list(map: SignMap): Promise<SignBooking[]> {
    return [...this.of(map).values()].map((b) => ({ ...b }));
  }
  async claim(b: SignBooking): Promise<boolean> {
    const m = this.of(b.map);
    if (m.has(b.start)) return false;
    m.set(b.start, { ...b });
    return true;
  }
  async drop(map: SignMap, start: number, id: string): Promise<boolean> {
    const m = this.of(map);
    if (m.get(start)?.id !== id) return false;
    m.delete(start);
    return true;
  }
  async prune(map: SignMap, starts: readonly number[]): Promise<void> {
    for (const s of starts) this.of(map).delete(s);
  }
  async lock(acct: string, ms: number): Promise<boolean> {
    const now = Date.now();
    if ((this.locks.get(acct) ?? 0) > now) return false;
    this.locks.set(acct, now + ms);
    return true;
  }
  async unlock(acct: string): Promise<void> {
    this.locks.delete(acct);
  }
  async claimMoney(id: string): Promise<boolean> {
    if (this.money.has(id)) return false;
    this.money.add(id);
    return true;
  }
  async putRemoved(r: SignRemoved): Promise<void> {
    this.gone.set(r.id, { ...r });
  }
  async removed(now: number): Promise<SignRemoved[]> {
    for (const [id, r] of this.gone) if (now - r.removedAt > REMOVED_KEEP_MS) this.gone.delete(id);
    return [...this.gone.values()].sort((a, b) => b.removedAt - a.removedAt).map((r) => ({ ...r }));
  }
  async log(e: SignLogEntry): Promise<void> {
    this.rows = [e, ...this.rows].slice(0, SIGN_LOG_KEEP);
  }
  async logs(limit: number): Promise<SignLogEntry[]> {
    return this.rows.slice(0, limit);
  }
}

// ── Redis ──

const KEY = {
  slots: (map: SignMap) => `sign:slots:${map}`,
  lock: (acct: string) => `sign:lock:${acct}`,
  money: (id: string) => `sign:money:${id}`,
  removed: "sign:removed",
  log: "sign:log",
};
export const SIGN_KEYS = KEY;

/** 그 칸 값이 이 예약(id)일 때만 지운다 (취소와 운영자 내리기가 겹쳐도 남의 새 예약을 지우지 않게) */
const DROP_LUA = `local v = redis.call('HGET', KEYS[1], ARGV[1])
if not v then return 0 end
if string.find(v, '"id":"' .. ARGV[2] .. '"', 1, true) then redis.call('HDEL', KEYS[1], ARGV[1]) return 1 end
return 0`;

export class RedisSignStore implements SignStore {
  private redis: Redis;
  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "signboard");
  }
  async list(map: SignMap): Promise<SignBooking[]> {
    return hgetallValues(await this.redis.hgetall(KEY.slots(map)))
      .map((v) => parse<SignBooking>(v))
      .filter(isBooking);
  }
  async claim(b: SignBooking): Promise<boolean> {
    return Number(await this.redis.hsetnx(KEY.slots(b.map), String(b.start), JSON.stringify(b))) === 1;
  }
  async drop(map: SignMap, start: number, id: string): Promise<boolean> {
    return Number(await this.redis.eval<string[], number>(DROP_LUA, [KEY.slots(map)], [String(start), id])) === 1;
  }
  async prune(map: SignMap, starts: readonly number[]): Promise<void> {
    if (starts.length) await this.redis.hdel(KEY.slots(map), ...starts.map(String));
  }
  async lock(acct: string, ms: number): Promise<boolean> {
    return (await this.redis.set(KEY.lock(acct), "1", { nx: true, px: ms })) !== null;
  }
  async unlock(acct: string): Promise<void> {
    await this.redis.del(KEY.lock(acct));
  }
  async claimMoney(id: string): Promise<boolean> {
    return (
      (await this.redis.set(KEY.money(id), "1", {
        nx: true,
        ex: MONEY_TTL_SEC,
      })) !== null
    );
  }
  async putRemoved(r: SignRemoved): Promise<void> {
    await this.redis.hset(KEY.removed, { [r.id]: JSON.stringify(r) });
  }
  async removed(now: number): Promise<SignRemoved[]> {
    const rows = hgetallValues(await this.redis.hgetall(KEY.removed))
      .map((v) => parse<SignRemoved>(v))
      .filter((r): r is SignRemoved => isBooking(r) && typeof r.removedAt === "number");
    const old = rows.filter((r) => now - r.removedAt > REMOVED_KEEP_MS).map((r) => r.id);
    if (old.length) await this.redis.hdel(KEY.removed, ...old).catch(() => 0);
    return rows.filter((r) => now - r.removedAt <= REMOVED_KEEP_MS).sort((a, b) => b.removedAt - a.removedAt);
  }
  async log(e: SignLogEntry): Promise<void> {
    await this.redis
      .pipeline()
      .lpush(KEY.log, JSON.stringify(e))
      .ltrim(KEY.log, 0, SIGN_LOG_KEEP - 1)
      .exec();
  }
  async logs(limit: number): Promise<SignLogEntry[]> {
    const raw = await this.redis.lrange<string>(KEY.log, 0, limit - 1);
    return raw.map((r) => parse<SignLogEntry>(r)).filter((r): r is SignLogEntry => !!r);
  }
}

// HMR로 모듈이 다시 로드돼도 로컬 예약이 남게 globalThis에 둔다
const g = globalThis as typeof globalThis & { __tombSign?: SignStore };

export function getSignStore(conn: { url: string; token: string } | null): SignStore {
  const cur = g.__tombSign;
  if (conn) return cur instanceof RedisSignStore ? cur : (g.__tombSign = new RedisSignStore(conn));
  if (cur instanceof MemorySignStore) return cur;
  return (g.__tombSign = cur ? Object.assign(new MemorySignStore(), cur) : new MemorySignStore());
}
