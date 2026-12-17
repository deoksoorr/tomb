import type { Redis } from "@upstash/redis";
import { redisClient } from "../redisUsage";
import { env } from "../env";

// 칭호 알림 기록 (계정마다): 새 칭호 알림 창을 띄운 칭호(announced)와 가방 [칭호] 칸에서 본 칭호(seen).
// 얻은 칭호 − announced = 새로 띄울 알림, 얻은 칭호 − seen = 가방의 "NEW" 표시·가방 단추 점.
// 처음 확인하는 계정(기록이 아직 없음)은 이미 얻어 둔 칭호를 한 번에 묶어 알린다 (lib/titlesServer).
//
// Redis 키 (이 파일에서만 쓴다)
//  - titles:ann:{계정}   SET  알린 칭호 id (+ 처음 확인 표시 "_")
//  - titles:seen:{계정}  SET  가방에서 본 칭호 id
//  - titles:holders     HASH 칭호 id → 가진 사람 수 (12/5 — 알림 기록에 처음 들어갈 때 +1. 칭호 창 「희귀 · n명」)
//    알림 기록(SADD)이 새로 넣은 칭호만 같은 스크립트에서 센다 → 같은 계정이 두 번 세지지 않는다.
//    기능 전에 이미 알린 칭호는 관리자 채우기(fillHolders — POST /api/admin/titles/holders) 한 번으로 알림 기록에서 다시 센다

const INIT = "_";
const annKey = (id: string) => `titles:ann:${id}`;
/** 12/12 관리자 칭호 선물 받기 Lua가 같은 알림 기록에 넣는다 (lib/store/gifts.ts) */
export const titleAnnKey = annKey;
const seenKey = (id: string) => `titles:seen:${id}`;
/** 12/17 즐겨찾기 칭호 (STRING — JSON 배열, 누른 순서) */
const favKey = (id: string) => `titles:fav:${id}`;
/** 12/17 즐겨찾기 칭호 최대 수 (PC 칭호 창 한 줄) */
export const TITLE_FAV_MAX = 3; // 12/17 운영자 5 → 3 (레이아웃)
const favList = (v: unknown): string[] => {
  const a = typeof v === "string" ? (() => { try { return JSON.parse(v) as unknown; } catch { return null; } })() : v;
  return Array.isArray(a) ? a.filter((x): x is string => typeof x === "string").slice(0, TITLE_FAV_MAX) : [];
};
export const HOLDERS_KEY = "titles:holders";

/**
 * 12/5 알렸음 기록 + 처음 들어간 칭호만 가진 사람 수 +1 (KEYS[1] 알림 기록, KEYS[2] 칭호별 수, ARGV = 칭호 id).
 * 예전 파이프라인(SADD 처음 표시 + SADD 칭호들 = 2명령)과 같은 일에 새 칭호마다 HINCRBY 하나 (새 칭호는 얻을 때 한 번뿐이라 드물다)
 */
const ANNOUNCE_LUA = `redis.call("SADD", KEYS[1], "${INIT}")
local n = 0
for i = 1, #ARGV do
  if redis.call("SADD", KEYS[1], ARGV[i]) == 1 then
    redis.call("HINCRBY", KEYS[2], ARGV[i], 1)
    n = n + 1
  end
end
return n`;

export type TitleMarks = {
  /** 한 번이라도 확인·기록한 계정인지 (false면 기능 전에 얻은 칭호를 묶어서 알린다) */
  init: boolean;
  announced: string[];
  seen: string[];
  /** 12/17 즐겨찾기 칭호 (누른 순서 — 잃은 칭호는 읽는 쪽이 걸러 낸다) */
  favs: string[];
};
export type TitleMarkKind = "announced" | "seen";

export interface TitleMarkStore {
  get(accountId: string): Promise<TitleMarks>;
  /** 기록 더하기 (빈 목록이어도 처음 확인 표시는 남긴다). 12/5 알렸음에 처음 들어간 칭호는 가진 사람 수 +1 */
  add(accountId: string, kind: TitleMarkKind, ids: readonly string[]): Promise<void>;
  /** 12/17 즐겨찾기 칭호 덮어쓰기 (부르는 쪽이 얻은 칭호·5개를 확인한다) */
  setFavs(accountId: string, ids: readonly string[]): Promise<void>;
  /** 12/5 칭호 id → 가진 사람 수 (HGETALL 1명령 — 부르는 쪽이 몇십 초 기억한다) */
  holders(): Promise<Record<string, number>>;
  /** 12/5 관리자 채우기: 모든 계정 알림 기록을 훑어 가진 사람 수를 다시 센다 (write = false면 세기만). 훑은 계정 수와 센 값 */
  fillHolders(write: boolean): Promise<{ accounts: number; counts: Record<string, number> }>;
}

export class MemoryTitleMarks implements TitleMarkStore {
  private rows = new Map<string, { ann: Set<string>; seen: Set<string> }>();
  private favs = new Map<string, string[]>();
  async get(accountId: string): Promise<TitleMarks> {
    const r = this.rows.get(accountId);
    return { init: !!r, announced: r ? [...r.ann] : [], seen: r ? [...r.seen] : [], favs: [...(this.favs.get(accountId) ?? [])] };
  }
  async setFavs(accountId: string, ids: readonly string[]): Promise<void> {
    this.favs.set(accountId, favList([...ids]));
  }
  private count = new Map<string, number>();
  async add(accountId: string, kind: TitleMarkKind, ids: readonly string[]): Promise<void> {
    let r = this.rows.get(accountId);
    if (!r) this.rows.set(accountId, (r = { ann: new Set(), seen: new Set() }));
    for (const id of ids) {
      if (kind === "announced" && !r.ann.has(id)) this.count.set(id, (this.count.get(id) ?? 0) + 1);
      (kind === "announced" ? r.ann : r.seen).add(id);
    }
  }
  async holders(): Promise<Record<string, number>> {
    return Object.fromEntries(this.count);
  }
  async fillHolders(write: boolean): Promise<{ accounts: number; counts: Record<string, number> }> {
    const counts: Record<string, number> = {};
    for (const r of this.rows.values()) for (const id of r.ann) counts[id] = (counts[id] ?? 0) + 1;
    if (write) this.count = new Map(Object.entries(counts));
    return { accounts: this.rows.size, counts };
  }
}

export class RedisTitleMarks implements TitleMarkStore {
  private redis: Redis;
  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "titleMarks");
  }
  async get(accountId: string): Promise<TitleMarks> {
    const [ann, seen, fav] = (await this.redis.pipeline().smembers(annKey(accountId)).smembers(seenKey(accountId)).get(favKey(accountId)).exec()) as [unknown, unknown, unknown];
    const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
    const a = list(ann);
    return { init: a.includes(INIT), announced: a.filter((x) => x !== INIT), seen: list(seen), favs: favList(fav) };
  }
  async setFavs(accountId: string, ids: readonly string[]): Promise<void> {
    if (ids.length) await this.redis.set(favKey(accountId), JSON.stringify(favList([...ids])));
    else await this.redis.del(favKey(accountId));
  }
  async add(accountId: string, kind: TitleMarkKind, ids: readonly string[]): Promise<void> {
    // 12/5 알렸음은 스크립트 하나로 (처음 들어간 칭호만 가진 사람 수 +1)
    if (kind === "announced") {
      await this.redis.eval(ANNOUNCE_LUA, [annKey(accountId), HOLDERS_KEY], [...ids]);
      return;
    }
    const p = this.redis.pipeline();
    p.sadd(annKey(accountId), INIT);
    if (ids.length) p.sadd(seenKey(accountId), ...(ids as [string, ...string[]]));
    await p.exec();
  }
  async holders(): Promise<Record<string, number>> {
    const raw = (await this.redis.hgetall(HOLDERS_KEY)) as Record<string, unknown> | null;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw ?? {})) if (Number(v) > 0) out[k] = Math.floor(Number(v));
    return out;
  }
  /**
   * 관리자 채우기 (한 번만 — 계정 수만큼 SMEMBERS가 나간다): titles:ann:* 를 훑어 칭호마다 알림 기록에 든 계정 수를 세고, write면 HSET으로 덮어쓴다.
   * 그 사이 새로 알린 칭호는 스크립트가 이미 +1 했으니 덮어써도 알림 기록 기준 값과 같다 (훑은 뒤 바로 들어온 몇 건만 어긋날 수 있다 — 다시 돌리면 맞는다)
   */
  async fillHolders(write: boolean): Promise<{ accounts: number; counts: Record<string, number> }> {
    const counts: Record<string, number> = {};
    let cursor = "0";
    let accounts = 0;
    do {
      const [next, keys] = (await this.redis.scan(cursor, { match: "titles:ann:*", count: 500, type: "set" })) as [string | number, string[]];
      cursor = String(next);
      if (keys.length) {
        const p = this.redis.pipeline();
        for (const k of keys) p.smembers(k);
        const rows = (await p.exec()) as unknown[];
        for (const row of rows) {
          if (!Array.isArray(row)) continue;
          accounts++;
          for (const id of row.map(String)) if (id !== INIT) counts[id] = (counts[id] ?? 0) + 1;
        }
      }
    } while (cursor !== "0");
    if (write && Object.keys(counts).length) await this.redis.hset(HOLDERS_KEY, counts);
    return { accounts, counts };
  }
}

// HMR로 모듈이 다시 로드돼도 로컬 데이터가 남게 globalThis에 둔다 (lib/store와 같은 방식)
const g = globalThis as typeof globalThis & { __tombTitleMarks?: TitleMarkStore };

export function getTitleMarks(): TitleMarkStore {
  const cur = g.__tombTitleMarks;
  const conn = env.redis();
  if (conn) return cur instanceof RedisTitleMarks ? cur : (g.__tombTitleMarks = new RedisTitleMarks(conn));
  if (env.isProd()) throw new Error("[titleMarks] Redis 환경변수가 없습니다.");
  // 모듈이 다시 로드되거나 경로마다 따로 묶여도(개발 서버) 기록이 남게 이전 객체의 값을 옮긴다 (lib/store/champ와 같은 방식)
  if (cur instanceof MemoryTitleMarks) return cur;
  return (g.__tombTitleMarks = cur ? Object.assign(new MemoryTitleMarks(), cur) : new MemoryTitleMarks());
}
