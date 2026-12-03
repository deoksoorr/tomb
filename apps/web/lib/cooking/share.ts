import type { Redis } from "@upstash/redis";
import { nanoid } from "nanoid";
import { COOK_SHARE_GIVE_MS, COOK_SHARE_MAX, COOK_SHARE_MS, COOK_SPOT_SLACK, cookSpotById, cookSpotNear, GRANT_TTL_SEC, nearCookSpot, signGrant, type MapId, type PeerWhere } from "@tomb/protocol";
import { whereOf } from "../ban";
import { env } from "../env";
import { HttpError } from "../http";
import { mapOfWhere } from "../housing/visitGate";
import { redisClient } from "../redisUsage";
import { displayName } from "../store";
import { buffById, isBurntId, isFnBuff, MYSTERY_FOOD } from "./catalog";
import { cookFxOf } from "./fx";
import { applyEat, buffDurationMs, buffsOfFood } from "./rules";
import { cookState } from "./service";
import { agungiShareOk } from "./spot";
import { cookStore, parseBuffs, type CookStore } from "./store";
import type { CookState } from "./types";

// 12/4 요리 2차 「모닥불 나눠먹기」 (protocol cookShare.ts).
//  - 먹기: 모닥불(촌캉스 아궁이 포함) 옆에서 꾸미기 버프가 있는 요리를 먹으면 나눔을 하나 만들고 증서(grants "share")를 돌려준다.
//    실시간 서버 위치를 모르면 만들지 않는다 (요리하기와 달리 닫힌 쪽 — 없어도 먹기는 된다). 한 사람이 COOK_SHARE_GIVE_MS에 한 번.
//    나눔 때문에 먹기가 실패하지는 않는다 (부르는 쪽이 잡아 로그만)
//  - 받기: 같은 채널·같은 모닥불 옆, 나눈 사람이 아니고, 아직 COOK_SHARE_MAX명이 안 찼고 처음일 때만 → 그 요리의 꾸미기 버프만 (칭호 버프 시간 없이 그 요리 기본 시간).
//    기능 버프·경험치는 없고 받는 사람 요리 칸도 그대로다
//
// Redis 키 (cookshare:*)
//  - cookshare:o:{id}  STRING 나눔 JSON (EX SHARE_TTL_SEC)
//  - cookshare:t:{id}  SET    받은 계정 (EX SHARE_TTL_SEC — 인원 확인과 넣기는 Lua 한 번)
//  - cookshare:g:{acct} STRING 나눈 사람 간격 (SET NX EX)

/** 나눔 하나 */
export type ShareOffer = { id: string; from: string; fromName: string; food: string; buffs: string[]; spot: string; map: MapId; ch: number; until: number };
export type ShareTake = "ok" | "dup" | "full" | "gone";

/** 저장 TTL (나눔 시간보다 조금 길게) */
export const SHARE_TTL_SEC = 120;

export const SHARE_MSG = {
  gone: "시간이 지났어요.",
  full: "이미 다 나눠 먹었어요.",
  dup: "이미 받았어요.",
  far: "모닥불 가까이에서만 받을 수 있어요.",
  self: "내가 나눠 준 요리예요.",
  busy: "잠시 뒤에 다시 받아 주세요.",
} as const;

export interface ShareStore {
  /** 나눈 사람 간격 잡기 (그 안에 이미 나눴으면 false) */
  claimGiver(acct: string, ms: number): Promise<boolean>;
  put(o: ShareOffer, ttlSec: number): Promise<void>;
  get(id: string): Promise<ShareOffer | null>;
  /** 받기 자리 잡기 (원자적): 나눔이 없으면 gone, 이미 받았으면 dup, max명이 찼으면 full */
  take(id: string, acct: string, max: number, ttlSec: number): Promise<ShareTake>;
  /** 버프를 못 붙였을 때 자리 돌려주기 */
  release(id: string, acct: string): Promise<void>;
}

const parseOffer = (raw: unknown): ShareOffer | null => {
  if (!raw) return null;
  try {
    const o = (typeof raw === "string" ? JSON.parse(raw) : raw) as ShareOffer;
    return o && typeof o.id === "string" && typeof o.from === "string" && Array.isArray(o.buffs) ? o : null;
  } catch {
    return null;
  }
};

export class MemoryShareStore implements ShareStore {
  /** 라우트 묶음마다 클래스가 따로라 instanceof 대신 이 표시로 알아본다 (개발 서버) */
  readonly mem = true;
  private offers = new Map<string, { o: ShareOffer; takers: Set<string>; exp: number }>();
  private givers = new Map<string, number>();

  private sweep(now: number) {
    for (const [k, v] of this.offers) if (v.exp <= now) this.offers.delete(k);
    for (const [k, v] of this.givers) if (v <= now) this.givers.delete(k);
  }
  async claimGiver(acct: string, ms: number) {
    const now = Date.now();
    this.sweep(now);
    if ((this.givers.get(acct) ?? 0) > now) return false;
    this.givers.set(acct, now + ms);
    return true;
  }
  async put(o: ShareOffer, ttlSec: number) {
    this.offers.set(o.id, { o, takers: new Set(), exp: Date.now() + ttlSec * 1000 });
  }
  async get(id: string) {
    const v = this.offers.get(id);
    return v && v.exp > Date.now() ? v.o : null;
  }
  async take(id: string, acct: string, max: number) {
    const v = this.offers.get(id);
    if (!v || v.exp <= Date.now()) return "gone" as const;
    if (v.takers.has(acct)) return "dup" as const;
    if (v.takers.size >= max) return "full" as const;
    v.takers.add(acct);
    return "ok" as const;
  }
  async release(id: string, acct: string) {
    this.offers.get(id)?.takers.delete(acct);
  }
}

/** KEYS: 나눔, 받은 사람 / ARGV: 계정, 최대, ttl */
export const SHARE_TAKE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 'gone' end
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then return 'dup' end
if redis.call('SCARD', KEYS[2]) >= tonumber(ARGV[2]) then return 'full' end
redis.call('SADD', KEYS[2], ARGV[1])
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
return 'ok'
`;

export const sk = {
  offer: (id: string) => `cookshare:o:${id}`,
  takers: (id: string) => `cookshare:t:${id}`,
  giver: (a: string) => `cookshare:g:${a}`,
};

export class RedisShareStore implements ShareStore {
  private redis: Redis;
  constructor(conn: { url: string; token: string }) {
    this.redis = redisClient(conn, "cooking/share");
  }
  async claimGiver(acct: string, ms: number) {
    return (await this.redis.set(sk.giver(acct), "1", { nx: true, px: ms })) === "OK";
  }
  async put(o: ShareOffer, ttlSec: number) {
    await this.redis.set(sk.offer(o.id), JSON.stringify(o), { ex: ttlSec });
  }
  async get(id: string) {
    return parseOffer(await this.redis.get<unknown>(sk.offer(id)));
  }
  async take(id: string, acct: string, max: number, ttlSec: number) {
    const r = String(await this.redis.eval<string[], string>(SHARE_TAKE_LUA, [sk.offer(id), sk.takers(id)], [acct, String(max), String(ttlSec)]));
    return r === "ok" || r === "dup" || r === "full" ? r : "gone";
  }
  async release(id: string, acct: string) {
    await this.redis.srem(sk.takers(id), acct);
  }
}

// HMR로 모듈이 다시 로드돼도 로컬 나눔이 남게 globalThis에 둔다 (lib/cooking/store와 같은 방식).
// 개발 서버는 라우트마다 모듈 묶음이 따로라 메모리 구현은 instanceof가 아니라 mem 표시로 다시 쓴다 (먹기·받기가 같은 나눔을 본다)
const g = globalThis as typeof globalThis & { __tombCookShare?: ShareStore };
export function shareStore(): ShareStore {
  const cur = g.__tombCookShare;
  const conn = env.redis();
  if (conn) return cur instanceof RedisShareStore ? cur : (g.__tombCookShare = new RedisShareStore(conn));
  if (env.isProd()) throw new Error("[cook] Redis 환경변수가 없습니다.");
  return cur && (cur as { mem?: boolean }).mem === true ? cur : (g.__tombCookShare = new MemoryShareStore());
}

/** 실시간 서버 위치 (시험은 vi.spyOn(shareDeps, "where")로 정한다) */
export const shareDeps = {
  where: (ids: string[], fresh?: boolean): Promise<Record<string, PeerWhere> | null> => whereOf(ids, fresh),
};

/** 그 요리를 나눌 때 붙는 꾸미기 버프 (탄 요리·정체불명 죽·꾸미기 없는 요리는 빈 목록 → 나눔 없음) */
export function shareBuffsOf(food: string): string[] {
  if (food === MYSTERY_FOOD || isBurntId(food)) return [];
  return buffsOfFood(food).filter((id) => {
    const d = buffById(id);
    return !!d && !isFnBuff(d);
  });
}

/** 그 자리가 모닥불 옆이면 그 모닥불 (실내·다른 곳이면 null) */
const fireOf = (w: PeerWhere | undefined) => (w && !w.away ? cookSpotNear(mapOfWhere(w), "bonfire", w.x, w.y, COOK_SPOT_SLACK) : null);

export { agungiShareOk } from "./spot";

/** 10초 기억한 자리 먼저, ok가 아니면 새로 한 번 (방금 걸어왔다). 실시간 서버에 닿지 못하면 null */
async function whereNow(acct: string, ok: (w: PeerWhere | undefined) => boolean): Promise<PeerWhere | undefined | null> {
  const cached = await shareDeps.where([acct]).catch(() => null);
  if (cached === null) return null;
  if (ok(cached[acct])) return cached[acct];
  const fresh = await shareDeps.where([acct], true).catch(() => null);
  return fresh === null ? null : fresh[acct];
}

/**
 * 먹은 뒤 나눔 만들기 → 나눔 증서 (없으면 null). 모닥불 옆이 아니거나 위치를 모르거나 꾸미기 버프가 없거나 간격 안이면 null
 */
export async function offerShare(acct: string, food: string, now = Date.now(), store: ShareStore = shareStore()): Promise<string | null> {
  const buffs = shareBuffsOf(food);
  if (!buffs.length) return null;
  const w = await whereNow(acct, (x) => !!fireOf(x));
  const spot = w ? fireOf(w) : null;
  if (!w || !spot) return null;
  if (!(await agungiShareOk(spot, w))) return null;
  if (!(await store.claimGiver(acct, COOK_SHARE_GIVE_MS))) return null;
  const offer: ShareOffer = { id: nanoid(12), from: acct, fromName: await displayName(acct, now).catch(() => "이웃"), food, buffs, spot: spot.id, map: spot.map, ch: w.ch, until: now + COOK_SHARE_MS };
  await store.put(offer, SHARE_TTL_SEC);
  return signGrant(env.joinSecret(), {
    kind: "share",
    visitorId: acct,
    id: offer.id,
    spot: offer.spot,
    food,
    name: offer.fromName,
    ch: offer.ch,
    until: offer.until,
    nonce: offer.id,
    exp: Math.floor(now / 1000) + GRANT_TTL_SEC,
  });
}

export type ShareTakeResponse = { food: string; from: string; added: string[]; until: number; state: CookState; grant?: string };

/** 버프 붙이기 시도 횟수 (그사이 다른 기기에서 버프가 바뀌면 다시 읽어 붙인다 — 먹기와 같다) */
const TAKE_TRIES = 4;

/** 나눔 받기: 꾸미기 버프만 붙이고 새 상태와 꾸미기 증서(grants "cook")를 돌려준다 */
export async function takeShare(acct: string, id: string, now = Date.now(), store: ShareStore = shareStore(), cook: CookStore = cookStore()): Promise<ShareTakeResponse> {
  const offer = await store.get(id);
  if (!offer || offer.until <= now) throw new HttpError(410, "SHARE_GONE", SHARE_MSG.gone);
  if (offer.from === acct) throw new HttpError(409, "SHARE_SELF", SHARE_MSG.self);
  const spot = cookSpotById(offer.spot);
  const here = (w: PeerWhere | undefined) => !!spot && !!w && !w.away && w.ch === offer.ch && mapOfWhere(w) === spot.map && nearCookSpot(spot, w.x, w.y, COOK_SPOT_SLACK);
  // 위치를 모르면 받지 않는다 (닫힌 쪽)
  if (!here((await whereNow(acct, here)) ?? undefined)) throw new HttpError(409, "SHARE_FAR", SHARE_MSG.far);
  const t = await store.take(id, acct, COOK_SHARE_MAX, SHARE_TTL_SEC);
  if (t !== "ok") throw new HttpError(t === "gone" ? 410 : 409, t === "gone" ? "SHARE_GONE" : t === "dup" ? "SHARE_DUP" : "SHARE_FULL", SHARE_MSG[t]);
  const dur = buffDurationMs(offer.food, { buffTime: 0 });
  try {
    for (let i = 0; i < TAKE_TRIES; i++) {
      const raw = await cook.buffs(acct);
      const { next } = applyEat(parseBuffs(raw), offer.buffs, now, dur);
      const ttlSec = Math.ceil((Math.max(now + 1000, ...next.map((b) => b.until)) - now) / 1000);
      if ((await cook.setBuffs(acct, raw, next.length ? JSON.stringify(next) : null, ttlSec)) !== "ok") continue;
      const state = await cookState(acct, now, cook);
      const grant = await signGrant(env.joinSecret(), { kind: "cook", visitorId: acct, ck: cookFxOf(state.buffs, now), nonce: nanoid(12), exp: Math.floor(now / 1000) + GRANT_TTL_SEC });
      return { food: offer.food, from: offer.fromName, added: [...offer.buffs], until: now + dur, state, grant };
    }
  } catch (e) {
    await store.release(id, acct).catch(() => {});
    throw e;
  }
  await store.release(id, acct).catch(() => {});
  throw new HttpError(409, "BUSY", SHARE_MSG.busy);
}
