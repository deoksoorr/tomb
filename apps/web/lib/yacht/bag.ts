import type { Redis } from "@upstash/redis";
import { env } from "../env";
import { redisClient } from "../redisUsage";
import type { YachtBag } from "./gear";

// 12/9 요트 보관함 (선박용품점에서 산 것 — 계정에 남는다: 단계·칸 옮기기·디자인 바꾸기·휴면 정리 뒤에도 그대로).
//  yachtbag:{요트 id}  HASH 물건 id → 개수 (요트 id = 계정 id의 HMAC이라 휴면 정리 뒤 다시 분양해도 같은 보관함)
// 넣기는 Lua 하나로 「max 미만일 때만 +1」 (두 번 눌러 상한을 넘지 않게). 빼기는 없다 (1차엔 되팔기 없음).

export const yachtBagKey = (yachtId: string) => `yachtbag:${yachtId}`;

export interface YachtBagStore {
  get(yachtId: string): Promise<YachtBag>;
  /** 1개 넣기 (이미 max개면 "max") */
  add(yachtId: string, itemId: string, max: number): Promise<"ok" | "max">;
}

export class MemoryYachtBagStore implements YachtBagStore {
  private bags = new Map<string, Map<string, number>>();
  async get(yachtId: string) {
    return Object.fromEntries(this.bags.get(yachtId) ?? []);
  }
  /** 12/12 선물 받기(MemoryGifts)가 부른다 — 기다림 없이 바로 (상한은 받기가 먼저 본다) */
  haveNow(yachtId: string, itemId: string): number {
    return this.bags.get(yachtId)?.get(itemId) ?? 0;
  }
  giveNow(yachtId: string, itemId: string, n: number): void {
    let m = this.bags.get(yachtId);
    if (!m) this.bags.set(yachtId, (m = new Map()));
    m.set(itemId, (m.get(itemId) ?? 0) + n);
  }
  async add(yachtId: string, itemId: string, max: number) {
    let m = this.bags.get(yachtId);
    if (!m) this.bags.set(yachtId, (m = new Map()));
    const n = m.get(itemId) ?? 0;
    if (n >= max) return "max" as const;
    m.set(itemId, n + 1);
    return "ok" as const;
  }
}

// KEYS: bag  ARGV: item, max  반환: 1 넣음, 0 이미 max
const ADD_LUA = `
local n = tonumber(redis.call('HGET', KEYS[1], ARGV[1]) or '0') or 0
if n >= tonumber(ARGV[2]) then return 0 end
redis.call('HINCRBY', KEYS[1], ARGV[1], 1)
return 1
`;

export class RedisYachtBagStore implements YachtBagStore {
  private redis: Redis;
  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "yacht/bag");
  }
  async get(yachtId: string) {
    // 자동 풀기를 끈 redisClient는 HGETALL을 [필드, 값, …] 배열로 준다 (혹시 객체로 와도 받는다)
    const got = (await this.redis.hgetall(yachtBagKey(yachtId))) as unknown;
    const entries: [string, unknown][] = Array.isArray(got)
      ? Array.from({ length: Math.floor(got.length / 2) }, (_, i) => [String(got[i * 2]), got[i * 2 + 1]] as [string, unknown])
      : Object.entries((got as Record<string, unknown> | null) ?? {});
    const out: YachtBag = {};
    for (const [k, v] of entries) {
      const n = Number(v);
      if (n > 0) out[k] = n;
    }
    return out;
  }
  async add(yachtId: string, itemId: string, max: number) {
    const r = Number(await this.redis.eval<string[], number>(ADD_LUA, [yachtBagKey(yachtId)], [itemId, String(max)]));
    return r === 1 ? ("ok" as const) : ("max" as const);
  }
}

const g = globalThis as typeof globalThis & { __tombYachtBags?: YachtBagStore };

export function getYachtBagStore(): YachtBagStore {
  const conn = env.redis();
  const cur = g.__tombYachtBags;
  if (conn) return cur instanceof RedisYachtBagStore ? cur : (g.__tombYachtBags = new RedisYachtBagStore(conn));
  if (env.isProd()) throw new Error("[yacht] Redis 환경변수가 없습니다.");
  if (cur instanceof MemoryYachtBagStore) return cur;
  g.__tombYachtBags = cur ? Object.assign(new MemoryYachtBagStore(), cur) : new MemoryYachtBagStore();
  return g.__tombYachtBags;
}
