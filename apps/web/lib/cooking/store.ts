import type { Redis } from "@upstash/redis";
import { redisClient } from "../redisUsage";
import { env } from "../env";
import { BAG_TAKE_LUA, getForageStore, lk as forageKeys, REMOVE_LUA, RESTORE_LUA, type MemoryForageStore } from "../forage/store";
import type { ActiveBuff } from "./rules";

// 12/1 요리 저장소. 요리 칸·요리 기록·걸린 버프는 계정마다 따로이고, 바뀌는 연산은 하나씩 원자적이다
// (Redis는 Lua 한 번, 메모리는 await 없는 구간). 요리하기는 채집 가방(forage:{a}:bag)에서 재료를 빼는 것과 같은 스크립트에서 한다.
// store.test.ts가 두 구현에 같은 계약(store.contract.ts)을 돌린다.
//
// Redis 키 (모두 cook:{accountId}:*)
//  - cook:{a}:food   HASH   요리 칸 id(레시피 r_… · 탄 요리 x_…) → 개수 (0이 되면 지운다). 종류당 perKind, 전체 total까지
//  - cook:{a}:stat   HASH   xp = 요리 경험치 · n:{레시피} = 만든 수(실패 포함, 기록용) · ok:{레시피} = 성공한 수 ·
//                           first:{레시피} = 처음 성공한 날(KST YYYYMMDD — 레시피 도감) · be = 먹은 탄 요리 수 (2차 비밀 레시피 「숯 장인 정식」)
//  - cook:{a}:buff   STRING 걸린 버프 JSON 배열 [{id, at, until}] (가장 늦게 끝나는 버프에 맞춘 TTL). 먹기는 비교 후 교체
//  - cook:{a}:xpd:{KST 날짜} HASH 12/2 오늘 경험치 받은 횟수: 레시피 id(정체불명 죽은 mystery · 코스는 코스 id) → 만든 수 (실패 포함, TTL 2일)
//  - cook:{a}:ord:{KST 날짜} HASH 12/3 오늘의 주문 낸 것: 주문 번호(0~2) → "1" (TTL 2일)
//  코스 요리(12/3)는 요리 칸 안에서 요리 2~3개를 빼고 코스·탄 코스를 넣는다 (stat의 n·ok·first에 코스 id로 — 레시피 도감 수는 RECIPES로만 센다)

/** 요리 기록 */
export type CookStat = {
  xp: number;
  /** 레시피 → 만든 수 (실패 포함) */
  crafts: Record<string, number>;
  /** 레시피 → 성공한 수 */
  made: Record<string, number>;
  /** 레시피 → 처음 성공한 날 */
  first: Record<string, string>;
  burntEaten: number;
};
/** today = 12/2 그날(snapshot에 day를 넘겼을 때) 경험치 받은 횟수 — 레시피 id(정체불명 죽은 mystery) → 만든 수 */
/** orders = 12/3 그날 낸 오늘의 주문 번호 (snapshot에 day를 넘겼을 때만) */
export type CookSnap = { food: Record<string, number>; stat: CookStat; buffs: string | null; today: Record<string, number>; orders: number[] };

/**
 * 요리하기 (서비스가 굴린 결과를 그대로 넣는다). 12/1 여러 번 만들기도 한 번에 (재료는 모두 미리 빼고, 굴림마다 따로 센 결과를 더해 넣는다).
 * take = 가방에서 뺄 종 id → 개수 (보통 → 대물 → 월척 칸 차례), food·burnt = 그 레시피의 요리·탄 요리 id (정체불명 죽은 둘 다 x_mystery),
 * addFood = 요리 칸에 넣을 요리 수 (성공 1·대성공 2씩 더한 것), addBurnt = 탄 요리(정체불명 죽) 수,
 * crafts = 만든 수(기록용 — 정체불명 죽은 0), oks = 성공 수, xp = 한 번 만들 때 경험치.
 * 12/2 경험치는 그날(day) 같은 xpKey로 xpCap번째까지만: tries번 만든 것 중 남은 횟수만큼만 xp씩 (실패도 한 번으로 센다).
 * room = 굴리기 전에 비어 있어야 하는 자리 (요리 칸 그 요리·탄 요리·전체 — 결과에 따라 거절하면 실패를 피해 다시 굴릴 수 있으니까 결과와 상관없이 본다)
 */
export type CookOp = {
  day: string;
  /** "" = 레시피 없음 (정체불명 죽 — 만든 수·도감은 그대로, 경험치만) */
  recipe: string;
  take: Record<string, number>;
  food: string;
  burnt: string;
  addFood: number;
  addBurnt: number;
  crafts: number;
  oks: number;
  xp: number;
  /** 12/2 하루 경험치 횟수 열쇠 (레시피 id · 정체불명 죽은 "mystery") · 하루 최대 · 이번에 만든 수 */
  xpKey: string;
  xpCap: number;
  tries: number;
  room: { food: number; burnt: number; total: number };
  perKind: number;
  total: number;
};
/**
 * got = 요리 칸에 들어간 요리 수 (대성공이어도 칸이 모자라면 덜), gotBurnt = 들어간 탄 요리 수, isNew = 처음 성공 (도감), xp = 바뀐 뒤 경험치,
 * gained = 이번에 오른 경험치, today = 오늘 그 xpKey로 만든 수 (이번 것 포함)
 */
export type CookApplied = { status: "ok"; got: number; gotBurnt: number; isNew: boolean; xp: number; gained: number; today: number } | { status: "bag" } | { status: "full" };

/**
 * 12/3 코스 요리 (서비스가 굴린 결과를 그대로 넣는다). take = 요리 칸에서 뺄 요리 id → 개수, food = 코스 id, burnt = 탄 코스,
 * success = 성공(코스 하나)·실패(탄 코스 하나), xp = 경험치 (그날 같은 xpKey로 xpCap번째까지만).
 * 자리: 코스·탄 코스 모두 perKind 미만이고, 들어간 요리를 뺀 전체 + 1이 total 이하 (결과와 상관없이 굴리기 전에 본다)
 */
export type CourseOp = {
  day: string;
  course: string;
  take: Record<string, number>;
  food: string;
  burnt: string;
  success: boolean;
  xp: number;
  xpKey: string;
  xpCap: number;
  perKind: number;
  total: number;
};

export interface CookStore {
  /** day를 넘기면 그날 경험치 받은 횟수(today)도 읽는다 */
  snapshot(acct: string, day?: string): Promise<CookSnap>;
  /** 요리 기록만 (칭호 확인용 — 명령 1개) */
  stat(acct: string): Promise<CookStat>;
  /** 걸린 버프 원문 (없으면 null — 명령 1개) */
  buffs(acct: string): Promise<string | null>;
  /**
   * 요리하기 (원자적): 요리 칸 자리(그 레시피 요리·탄 요리 모두 perKind 미만, 전체 total 미만)가 없으면 "full",
   * 가방에 재료가 모자라면 "bag" — 둘 다 아무것도 바꾸지 않는다. 아니면 재료를 빼고, 요리 칸에 min(gain, 남은 자리)만큼 넣고,
   * 만든 수·경험치를 올리고, 성공이면 성공 수와 처음 성공한 날을 남긴다
   */
  cook(acct: string, op: CookOp): Promise<CookApplied>;
  /**
   * 먹기 (원자적): 걸린 버프 원문이 expected(null = 없음)와 같고 그 요리가 있을 때만 하나 빼고 버프를 next(null = 지움)로 바꾼다 (TTL ttlSec).
   * burnt면 먹은 탄 요리 수 +1. 버프가 그사이 바뀌었으면 "changed", 요리가 없으면 "none"
   */
  eat(acct: string, food: string, expected: string | null, next: string | null, ttlSec: number, burnt: boolean): Promise<"ok" | "none" | "changed">;
  /** 12/4 버프만 바꾸기 (모닥불 나눠먹기 — 요리 칸은 그대로): 걸린 버프 원문이 expected와 같을 때만 next(null = 지움, TTL ttlSec)로. 그사이 바뀌었으면 "changed" */
  setBuffs(acct: string, expected: string | null, next: string | null, ttlSec: number): Promise<"ok" | "changed">;
  /**
   * 12/3 코스 요리 (원자적): 자리가 없으면 "full", 요리 칸에 들어갈 요리가 모자라면 "bag" — 둘 다 아무것도 바꾸지 않는다.
   * 아니면 요리를 빼고 코스(성공)나 탄 코스(실패)를 하나 넣고, 만든 수·경험치를 올리고, 성공이면 성공 수와 처음 성공한 날을 남긴다
   */
  course(acct: string, op: CourseOp): Promise<CookApplied>;
  /**
   * 12/3 오늘의 주문 내기 (원자적): 그날(day) 그 주문(idx)을 이미 냈으면 "done", 요리 칸에 food가 없으면 "none" — 둘 다 그대로.
   * 아니면 food 하나를 빼고 그 주문을 낸 것으로 적는다 (TTL 2일)
   */
  deliverOrder(acct: string, day: string, idx: number, food: string): Promise<"ok" | "done" | "none">;
  /** 요리 칸에서 꺼내기 (전부 있을 때만, 한 번에). 모자라면 false */
  takeFood(acct: string, items: Record<string, number>): Promise<boolean>;
  /** 요리 칸에 되돌리기 (팔기 뒤 지갑이 모자랐을 때 — 종류당 perKind까지) */
  restoreFood(acct: string, items: Record<string, number>, perKind: number): Promise<void>;
}

export const ck = {
  food: (a: string) => `cook:${a}:food`,
  stat: (a: string) => `cook:${a}:stat`,
  buff: (a: string) => `cook:${a}:buff`,
  xpDay: (a: string, day = "") => `cook:${a}:xpd:${day}`,
  ord: (a: string, day = "") => `cook:${a}:ord:${day}`,
};
/** 오늘의 주문 낸 기록 해시 TTL (2일) */
export const ORDER_DAY_TTL_SEC = 2 * 24 * 3600;
/** 주문 해시 → 낸 주문 번호 (작은 것부터) */
export const ordersOf = (h: Record<string, string>): number[] =>
  Object.keys(h)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 0)
    .sort((a, b) => a - b);
/** 하루 경험치 횟수 해시 TTL (2일) */
export const XP_DAY_TTL_SEC = 2 * 24 * 3600;
/** 이번에 경험치를 받는 횟수 (오늘 used번 만든 뒤 tries번 더) */
export const xpTriesLeft = (used: number, cap: number, tries: number) => Math.max(0, Math.min(tries, cap - used));

const num = (v: unknown) => Number(v) || 0;

/** stat 해시 → 기록 */
export function statFromHash(h: Record<string, string>): CookStat {
  const s: CookStat = { xp: num(h.xp), crafts: {}, made: {}, first: {}, burntEaten: num(h.be) };
  for (const [k, v] of Object.entries(h)) {
    const i = k.indexOf(":");
    if (i < 0) continue;
    const f = k.slice(0, i);
    const id = k.slice(i + 1);
    if (f === "n" && num(v) > 0) s.crafts[id] = num(v);
    else if (f === "ok" && num(v) > 0) s.made[id] = num(v);
    else if (f === "first" && v) s.first[id] = String(v);
  }
  return s;
}

/** 버프 원문 → 목록 (깨졌으면 빈 목록) */
export function parseBuffs(raw: string | null | undefined): ActiveBuff[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((b): b is ActiveBuff => !!b && typeof b === "object" && typeof b.id === "string" && Number.isFinite(b.at) && Number.isFinite(b.until));
  } catch {
    return [];
  }
}

function hashOf(flat: unknown): Record<string, string> {
  if (!flat) return {};
  if (Array.isArray(flat)) {
    const out: Record<string, string> = {};
    for (let i = 0; i + 1 < flat.length; i += 2) out[String(flat[i])] = String(flat[i + 1]);
    return out;
  }
  if (typeof flat === "object") return Object.fromEntries(Object.entries(flat as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
  return {};
}
const foodOf = (h: Record<string, string>) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k, num(v)]).filter(([, n]) => (n as number) > 0)) as Record<string, number>;

// ── 메모리 (로컬·시험). 채집 가방은 다른 저장소의 동기 함수로 빼서 await 없이 끝낸다 → 이벤트 루프 안에서 원자적 ──

/** 메모리 구현이 함께 바꾸는 채집 가방 (lib/forage/store MemoryForageStore.takeSpeciesNow — 모두 동기) */
export type CookMemDeps = { takeBag(acct: string, items: Record<string, number>): boolean };

type Row = { food: Map<string, number>; stat: Map<string, string>; buff: { value: string; until: number } | null; xpDay: Map<string, number>; ord: Set<string> };

export class MemoryCookStore implements CookStore {
  private rows = new Map<string, Row>();
  constructor(private deps: () => CookMemDeps) {}

  private row(a: string): Row {
    let r = this.rows.get(a);
    if (!r) this.rows.set(a, (r = { food: new Map(), stat: new Map(), buff: null, xpDay: new Map(), ord: new Set() }));
    if (!r.xpDay) r.xpDay = new Map(); // HMR로 남은 옛 행
    if (!r.ord) r.ord = new Set();
    return r;
  }
  private buffNow(r: Row): string | null {
    if (r.buff && r.buff.until <= Date.now()) r.buff = null;
    return r.buff?.value ?? null;
  }

  async snapshot(acct: string, day?: string): Promise<CookSnap> {
    const r = this.row(acct);
    const today: Record<string, number> = {};
    if (day) for (const [k, v] of r.xpDay) if (k.startsWith(`${day}:`) && v > 0) today[k.slice(day.length + 1)] = v;
    const orders = day ? ordersOf(Object.fromEntries([...r.ord].filter((k) => k.startsWith(`${day}:`)).map((k) => [k.slice(day.length + 1), "1"]))) : [];
    return { food: foodOf(Object.fromEntries([...r.food].map(([k, v]) => [k, String(v)]))), stat: statFromHash(Object.fromEntries(r.stat)), buffs: this.buffNow(r), today, orders };
  }

  async stat(acct: string) {
    return statFromHash(Object.fromEntries(this.row(acct).stat));
  }

  async buffs(acct: string) {
    return this.buffNow(this.row(acct));
  }

  async cook(acct: string, op: CookOp): Promise<CookApplied> {
    const r = this.row(acct);
    const total = [...r.food.values()].reduce((n, v) => n + v, 0);
    const hf = r.food.get(op.food) ?? 0;
    const hb = r.food.get(op.burnt) ?? 0;
    if (total + op.room.total > op.total || hf + op.room.food > op.perKind || hb + op.room.burnt > op.perKind) return { status: "full" };
    if (!this.deps().takeBag(acct, op.take)) return { status: "bag" };
    const got = Math.max(0, Math.min(op.addFood, op.perKind - hf, op.total - total));
    if (got > 0) r.food.set(op.food, hf + got);
    const hb2 = r.food.get(op.burnt) ?? 0;
    const gotBurnt = Math.max(0, Math.min(op.addBurnt, op.perKind - hb2, op.total - total - got));
    if (gotBurnt > 0) r.food.set(op.burnt, hb2 + gotBurnt);
    const inc = (k: string, by: number) => {
      const v = num(r.stat.get(k)) + by;
      r.stat.set(k, String(v));
      return v;
    };
    if (op.recipe && op.crafts > 0) inc(`n:${op.recipe}`, op.crafts);
    const dk = `${op.day}:${op.xpKey}`;
    const used = r.xpDay.get(dk) ?? 0;
    const gained = op.xp * xpTriesLeft(used, op.xpCap, op.tries);
    r.xpDay.set(dk, used + op.tries);
    const xp = inc("xp", gained);
    let isNew = false;
    if (op.oks > 0 && op.recipe) {
      inc(`ok:${op.recipe}`, op.oks);
      if (!r.stat.has(`first:${op.recipe}`)) {
        r.stat.set(`first:${op.recipe}`, op.day);
        isNew = true;
      }
    }
    return { status: "ok", got, gotBurnt, isNew, xp, gained, today: used + op.tries };
  }

  async course(acct: string, op: CourseOp): Promise<CookApplied> {
    const r = this.row(acct);
    const total = [...r.food.values()].reduce((n, v) => n + v, 0);
    const parts = Object.values(op.take).reduce((n, v) => n + v, 0);
    if ((r.food.get(op.food) ?? 0) + 1 > op.perKind || (r.food.get(op.burnt) ?? 0) + 1 > op.perKind || total - parts + 1 > op.total) return { status: "full" };
    for (const [id, n] of Object.entries(op.take)) if ((r.food.get(id) ?? 0) < n) return { status: "bag" };
    for (const [id, n] of Object.entries(op.take)) {
      const left = (r.food.get(id) ?? 0) - n;
      if (left > 0) r.food.set(id, left);
      else r.food.delete(id);
    }
    const out = op.success ? op.food : op.burnt;
    r.food.set(out, (r.food.get(out) ?? 0) + 1);
    const inc = (k: string, by: number) => {
      const v = num(r.stat.get(k)) + by;
      r.stat.set(k, String(v));
      return v;
    };
    inc(`n:${op.course}`, 1);
    const dk = `${op.day}:${op.xpKey}`;
    const used = r.xpDay.get(dk) ?? 0;
    const gained = op.xp * xpTriesLeft(used, op.xpCap, 1);
    r.xpDay.set(dk, used + 1);
    const xp = inc("xp", gained);
    let isNew = false;
    if (op.success) {
      inc(`ok:${op.course}`, 1);
      if (!r.stat.has(`first:${op.course}`)) {
        r.stat.set(`first:${op.course}`, op.day);
        isNew = true;
      }
    }
    return { status: "ok", got: op.success ? 1 : 0, gotBurnt: op.success ? 0 : 1, isNew, xp, gained, today: used + 1 };
  }

  async deliverOrder(acct: string, day: string, idx: number, food: string) {
    const r = this.row(acct);
    const k = `${day}:${idx}`;
    if (r.ord.has(k)) return "done" as const;
    const have = r.food.get(food) ?? 0;
    if (have < 1) return "none" as const;
    if (have - 1 > 0) r.food.set(food, have - 1);
    else r.food.delete(food);
    r.ord.add(k);
    return "ok" as const;
  }

  async eat(acct: string, food: string, expected: string | null, next: string | null, ttlSec: number, burnt: boolean) {
    const r = this.row(acct);
    if (this.buffNow(r) !== expected) return "changed" as const;
    const have = r.food.get(food) ?? 0;
    if (have < 1) return "none" as const;
    if (have - 1 > 0) r.food.set(food, have - 1);
    else r.food.delete(food);
    r.buff = next ? { value: next, until: Date.now() + ttlSec * 1000 } : null;
    if (burnt) r.stat.set("be", String(num(r.stat.get("be")) + 1));
    return "ok" as const;
  }

  async setBuffs(acct: string, expected: string | null, next: string | null, ttlSec: number) {
    const r = this.row(acct);
    if (this.buffNow(r) !== expected) return "changed" as const;
    r.buff = next ? { value: next, until: Date.now() + ttlSec * 1000 } : null;
    return "ok" as const;
  }

  /** 12/2 동기판 요리 칸 (관리자 선물 요리를 받을 때 MemoryGifts가 자리를 보고 넣는다 — 칸 상한은 부르는 쪽이 본다) */
  foodNow(acct: string, id: string): number {
    return this.row(acct).food.get(id) ?? 0;
  }
  foodTotalNow(acct: string): number {
    return [...this.row(acct).food.values()].reduce((n, v) => n + v, 0);
  }
  giveFoodNow(acct: string, id: string, n: number): void {
    const r = this.row(acct);
    r.food.set(id, (r.food.get(id) ?? 0) + n);
  }

  async takeFood(acct: string, items: Record<string, number>) {
    const r = this.row(acct);
    for (const [id, n] of Object.entries(items)) if ((r.food.get(id) ?? 0) < n) return false;
    for (const [id, n] of Object.entries(items)) {
      const left = (r.food.get(id) ?? 0) - n;
      if (left > 0) r.food.set(id, left);
      else r.food.delete(id);
    }
    return true;
  }

  async restoreFood(acct: string, items: Record<string, number>, perKind: number) {
    const r = this.row(acct);
    for (const [id, n] of Object.entries(items)) {
      const have = r.food.get(id) ?? 0;
      const add = Math.min(n, perKind - have);
      if (add > 0) r.food.set(id, have + add);
    }
  }
}

// ── Redis ──

/**
 * KEYS: 채집 가방, 요리 칸, 요리 기록, 그날 경험치 횟수
 * ARGV: day, recipe, food, burnt, addFood, addBurnt, crafts, oks, xp(한 번), roomFood, roomBurnt, roomTotal, perKind, total, 뺄 종 수 n, (종, 개수) × n,
 *       그 뒤 xpKey, xpCap, tries, ttl
 * 돌려줌: {'full'} | {'bag'} | {'ok', got, gotBurnt, isNew(1/0), xp, gained, today}
 */
export const COOK_LUA = `${BAG_TAKE_LUA}
local day, recipe, food, burnt = ARGV[1], ARGV[2], ARGV[3], ARGV[4]
local addFood, addBurnt, crafts, oks, xp = tonumber(ARGV[5]), tonumber(ARGV[6]), tonumber(ARGV[7]), tonumber(ARGV[8]), tonumber(ARGV[9])
local rf, rb, rt = tonumber(ARGV[10]), tonumber(ARGV[11]), tonumber(ARGV[12])
local perKind, total, n = tonumber(ARGV[13]), tonumber(ARGV[14]), tonumber(ARGV[15])
local sum = 0
for _, v in ipairs(redis.call('HVALS', KEYS[2])) do sum = sum + tonumber(v) end
local hf = tonumber(redis.call('HGET', KEYS[2], food) or '0')
local hb = tonumber(redis.call('HGET', KEYS[2], burnt) or '0')
if sum + rt > total or hf + rf > perKind or hb + rb > perKind then return {'full'} end
for i = 16, 15 + 2 * n, 2 do
  if bagHave(KEYS[1], ARGV[i]) < tonumber(ARGV[i + 1]) then return {'bag'} end
end
for i = 16, 15 + 2 * n, 2 do bagTake(KEYS[1], ARGV[i], tonumber(ARGV[i + 1])) end
local got = math.max(0, math.min(addFood, perKind - hf, total - sum))
if got > 0 then redis.call('HINCRBY', KEYS[2], food, got) end
local hb2 = tonumber(redis.call('HGET', KEYS[2], burnt) or '0')
local gotB = math.max(0, math.min(addBurnt, perKind - hb2, total - sum - got))
if gotB > 0 then redis.call('HINCRBY', KEYS[2], burnt, gotB) end
if recipe ~= '' and crafts > 0 then redis.call('HINCRBY', KEYS[3], 'n:' .. recipe, crafts) end
local j = 16 + 2 * n
local xkey, xcap, tries, ttl = ARGV[j], tonumber(ARGV[j + 1]), tonumber(ARGV[j + 2]), tonumber(ARGV[j + 3])
local today = redis.call('HINCRBY', KEYS[4], xkey, tries)
redis.call('EXPIRE', KEYS[4], ttl)
local used = today - tries
local gained = xp * math.max(0, math.min(tries, xcap - used))
local x = redis.call('HINCRBY', KEYS[3], 'xp', gained)
local isNew = 0
if oks > 0 and recipe ~= '' then
  redis.call('HINCRBY', KEYS[3], 'ok:' .. recipe, oks)
  if redis.call('HSETNX', KEYS[3], 'first:' .. recipe, day) == 1 then isNew = 1 end
end
return {'ok', tostring(got), tostring(gotB), tostring(isNew), tostring(x), tostring(gained), tostring(today)}
`;

/**
 * KEYS: 요리 칸, 버프, 요리 기록
 * ARGV: 요리, expected('' = 없음), next('' = 지움), ttl, burnt(1/0)
 */
export const EAT_LUA = `
local cur = redis.call('GET', KEYS[2])
if ARGV[2] == '' then
  if cur then return 'changed' end
elseif cur ~= ARGV[2] then
  return 'changed'
end
if tonumber(redis.call('HGET', KEYS[1], ARGV[1]) or '0') < 1 then return 'none' end
if redis.call('HINCRBY', KEYS[1], ARGV[1], -1) <= 0 then redis.call('HDEL', KEYS[1], ARGV[1]) end
if ARGV[3] == '' then redis.call('DEL', KEYS[2]) else redis.call('SET', KEYS[2], ARGV[3], 'EX', tonumber(ARGV[4])) end
if ARGV[5] == '1' then redis.call('HINCRBY', KEYS[3], 'be', 1) end
return 'ok'
`;

/**
 * 12/4 버프만 비교 후 교체 (모닥불 나눠먹기)
 * KEYS: 버프 / ARGV: expected('' = 없음), next('' = 지움), ttl
 */
export const SET_BUFFS_LUA = `
local cur = redis.call('GET', KEYS[1])
if ARGV[1] == '' then
  if cur then return 'changed' end
elseif cur ~= ARGV[1] then
  return 'changed'
end
if ARGV[2] == '' then redis.call('DEL', KEYS[1]) else redis.call('SET', KEYS[1], ARGV[2], 'EX', tonumber(ARGV[3])) end
return 'ok'
`;

/**
 * 12/3 코스 요리. KEYS: 요리 칸, 요리 기록, 그날 경험치 횟수
 * ARGV: day, course, food(코스), burnt(탄 코스), success(1/0), xp, perKind, total, xpKey, xpCap, ttl, 뺄 요리 수 n, (요리, 개수) × n
 * 돌려줌: COOK_LUA와 같은 꼴 {'full'} | {'bag'} | {'ok', got, gotBurnt, isNew(1/0), xp, gained, today}
 */
export const COURSE_LUA = `
local day, course, food, burnt = ARGV[1], ARGV[2], ARGV[3], ARGV[4]
local success, xp, perKind, total = ARGV[5] == '1', tonumber(ARGV[6]), tonumber(ARGV[7]), tonumber(ARGV[8])
local xkey, xcap, ttl, n = ARGV[9], tonumber(ARGV[10]), tonumber(ARGV[11]), tonumber(ARGV[12])
local sum = 0
for _, v in ipairs(redis.call('HVALS', KEYS[1])) do sum = sum + tonumber(v) end
local hc = tonumber(redis.call('HGET', KEYS[1], food) or '0')
local hb = tonumber(redis.call('HGET', KEYS[1], burnt) or '0')
local parts = 0
for i = 13, 12 + 2 * n, 2 do parts = parts + tonumber(ARGV[i + 1]) end
if hc + 1 > perKind or hb + 1 > perKind or sum - parts + 1 > total then return {'full'} end
for i = 13, 12 + 2 * n, 2 do
  if tonumber(redis.call('HGET', KEYS[1], ARGV[i]) or '0') < tonumber(ARGV[i + 1]) then return {'bag'} end
end
for i = 13, 12 + 2 * n, 2 do
  if redis.call('HINCRBY', KEYS[1], ARGV[i], -tonumber(ARGV[i + 1])) <= 0 then redis.call('HDEL', KEYS[1], ARGV[i]) end
end
local got, gotB = 0, 0
if success then
  redis.call('HINCRBY', KEYS[1], food, 1)
  got = 1
else
  redis.call('HINCRBY', KEYS[1], burnt, 1)
  gotB = 1
end
redis.call('HINCRBY', KEYS[2], 'n:' .. course, 1)
local today = redis.call('HINCRBY', KEYS[3], xkey, 1)
redis.call('EXPIRE', KEYS[3], ttl)
local gained = xp * math.max(0, math.min(1, xcap - (today - 1)))
local x = redis.call('HINCRBY', KEYS[2], 'xp', gained)
local isNew = 0
if success then
  redis.call('HINCRBY', KEYS[2], 'ok:' .. course, 1)
  if redis.call('HSETNX', KEYS[2], 'first:' .. course, day) == 1 then isNew = 1 end
end
return {'ok', tostring(got), tostring(gotB), tostring(isNew), tostring(x), tostring(gained), tostring(today)}
`;

/**
 * 12/3 오늘의 주문 내기. KEYS: 요리 칸, 그날 주문 기록
 * ARGV: 주문 번호, 요리, ttl
 */
export const ORDER_LUA = `
if redis.call('HEXISTS', KEYS[2], ARGV[1]) == 1 then return 'done' end
if tonumber(redis.call('HGET', KEYS[1], ARGV[2]) or '0') < 1 then return 'none' end
if redis.call('HINCRBY', KEYS[1], ARGV[2], -1) <= 0 then redis.call('HDEL', KEYS[1], ARGV[2]) end
redis.call('HSET', KEYS[2], ARGV[1], '1')
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
return 'ok'
`;

/** COOK_LUA 결과 → 적용 결과 */
export function parseCooked(r: unknown): CookApplied {
  const a = Array.isArray(r) ? r.map(String) : [String(r)];
  if (a[0] === "full") return { status: "full" };
  if (a[0] === "bag") return { status: "bag" };
  if (a[0] !== "ok") throw new Error(`[cook] 알 수 없는 결과 ${JSON.stringify(r)}`);
  return { status: "ok", got: num(a[1]), gotBurnt: num(a[2]), isNew: a[3] === "1", xp: num(a[4]), gained: num(a[5]), today: num(a[6]) };
}

export class RedisCookStore implements CookStore {
  private redis: Redis;

  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "cooking/store");
  }

  async snapshot(acct: string, day?: string): Promise<CookSnap> {
    const p = this.redis.pipeline();
    p.hgetall(ck.food(acct));
    p.hgetall(ck.stat(acct));
    p.get(ck.buff(acct));
    if (day) {
      p.hgetall(ck.xpDay(acct, day));
      p.hgetall(ck.ord(acct, day));
    }
    const [food, stat, buff, xpd, ord] = await p.exec<[unknown, unknown, unknown, unknown, unknown]>();
    return {
      food: foodOf(hashOf(food)),
      stat: statFromHash(hashOf(stat)),
      buffs: typeof buff === "string" ? buff : buff ? JSON.stringify(buff) : null,
      today: day ? foodOf(hashOf(xpd)) : {},
      orders: day ? ordersOf(hashOf(ord)) : [],
    };
  }

  async stat(acct: string) {
    return statFromHash(hashOf(await this.redis.hgetall(ck.stat(acct))));
  }

  async buffs(acct: string) {
    const v = await this.redis.get<unknown>(ck.buff(acct));
    return typeof v === "string" ? v : v ? JSON.stringify(v) : null;
  }

  async cook(acct: string, op: CookOp): Promise<CookApplied> {
    const take = Object.entries(op.take).filter(([, n]) => n > 0);
    const argv = [
      op.day,
      op.recipe,
      op.food,
      op.burnt,
      String(op.addFood),
      String(op.addBurnt),
      String(op.crafts),
      String(op.oks),
      String(op.xp),
      String(op.room.food),
      String(op.room.burnt),
      String(op.room.total),
      String(op.perKind),
      String(op.total),
      String(take.length),
      ...take.flatMap(([id, n]) => [id, String(n)]),
      op.xpKey,
      String(op.xpCap),
      String(op.tries),
      String(XP_DAY_TTL_SEC),
    ];
    return parseCooked(await this.redis.eval<string[], unknown>(COOK_LUA, [forageKeys.bag(acct), ck.food(acct), ck.stat(acct), ck.xpDay(acct, op.day)], argv));
  }

  async course(acct: string, op: CourseOp): Promise<CookApplied> {
    const take = Object.entries(op.take).filter(([, n]) => n > 0);
    const argv = [
      op.day,
      op.course,
      op.food,
      op.burnt,
      op.success ? "1" : "0",
      String(op.xp),
      String(op.perKind),
      String(op.total),
      op.xpKey,
      String(op.xpCap),
      String(XP_DAY_TTL_SEC),
      String(take.length),
      ...take.flatMap(([id, n]) => [id, String(n)]),
    ];
    return parseCooked(await this.redis.eval<string[], unknown>(COURSE_LUA, [ck.food(acct), ck.stat(acct), ck.xpDay(acct, op.day)], argv));
  }

  async deliverOrder(acct: string, day: string, idx: number, food: string) {
    const r = String(await this.redis.eval<string[], string>(ORDER_LUA, [ck.food(acct), ck.ord(acct, day)], [String(idx), food, String(ORDER_DAY_TTL_SEC)]));
    if (r !== "ok" && r !== "done" && r !== "none") throw new Error(`[cook] 알 수 없는 주문 결과 ${r}`);
    return r;
  }

  async eat(acct: string, food: string, expected: string | null, next: string | null, ttlSec: number, burnt: boolean) {
    const r = String(await this.redis.eval<string[], string>(EAT_LUA, [ck.food(acct), ck.buff(acct), ck.stat(acct)], [food, expected ?? "", next ?? "", String(Math.max(1, Math.ceil(ttlSec))), burnt ? "1" : "0"]));
    return r === "ok" || r === "none" ? r : "changed";
  }

  async setBuffs(acct: string, expected: string | null, next: string | null, ttlSec: number) {
    const r = String(await this.redis.eval<string[], string>(SET_BUFFS_LUA, [ck.buff(acct)], [expected ?? "", next ?? "", String(Math.max(1, Math.ceil(ttlSec)))]));
    return r === "ok" ? ("ok" as const) : ("changed" as const);
  }

  async takeFood(acct: string, items: Record<string, number>) {
    const argv = Object.entries(items).flatMap(([id, n]) => [id, String(n)]);
    if (!argv.length) return true;
    return Number(await this.redis.eval<string[], number>(REMOVE_LUA, [ck.food(acct)], argv)) === 1;
  }

  async restoreFood(acct: string, items: Record<string, number>, perKind: number) {
    const pairs = Object.entries(items).flatMap(([id, n]) => [id, String(n)]);
    if (!pairs.length) return;
    await this.redis.eval<string[], number>(RESTORE_LUA, [ck.food(acct)], [String(perKind), ...pairs]);
  }
}

// HMR로 모듈이 다시 로드돼도 로컬 데이터가 남게 globalThis에 둔다 (lib/forage/store와 같은 방식)
const g = globalThis as typeof globalThis & { __tombCook?: CookStore };

/** 메모리 구현의 채집 가방 연결은 부르는 쪽(lib/cooking/service)이 넘긴다 — 순환 import를 피하려고 (lib/forage/quests/store와 같은 방식) */
export function getCookStore(memDeps: () => CookMemDeps): CookStore {
  const cur = g.__tombCook;
  const conn = env.redis();
  if (conn) return cur instanceof RedisCookStore ? cur : (g.__tombCook = new RedisCookStore(conn));
  if (env.isProd()) throw new Error("[cook] Redis 환경변수가 없습니다.");
  if (cur instanceof MemoryCookStore) {
    (cur as unknown as { deps: () => CookMemDeps }).deps = memDeps;
    return cur;
  }
  const mem = new MemoryCookStore(memDeps);
  if (cur) Object.assign(mem, cur, { deps: memDeps });
  return (g.__tombCook = mem);
}

/** 요리 저장소 (메모리 구현은 지금 채집 저장소의 가방에서 재료를 뺀다) */
export const cookStore = (): CookStore => getCookStore(() => ({ takeBag: (a, items) => (getForageStore() as MemoryForageStore).takeSpeciesNow(a, items) }));
