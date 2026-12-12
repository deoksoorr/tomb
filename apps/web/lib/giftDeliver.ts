import { randomInt } from "node:crypto";
import { env } from "./env";
import { HttpError } from "./http";
import { redisClient } from "./redisUsage";
import { giftKindOf, giftNeedsOf, giftSgOf } from "./giftKinds";
import { furnitureById, HOUSE_ZONES, MAX_OWN_PER_ITEM } from "./housing/catalog";
import { furnitureZone, getHouseStore, housePair, houseIdsOf } from "./housing/service";
import { isHouseOwnItem, type HouseStore } from "./housing/store";
import { GEAR_INV_MAX, gearCount } from "./rpg/character";
import { POTION_MAX_STACK } from "./rpg/catalog";
import { isMatId, MAT_KEY, MAT_MAX, SG_INV_MAX, sgSpec, type SgGrade } from "./rpg/setGear";
import { rollSgFixed } from "./rpg/setGearRoll";
import { getRpgStore } from "./rpg/store";
import type { CharacterState } from "./rpg/types";
import { deepGain, emptyDeep } from "./deep/state";
import { MATE_SCALE_MAX } from "./deep/mates";
import { grantSgDrops } from "./rpg/enhance";
import { memQueueAll, queueOf } from "./store/giftQueue";
import { K } from "./store/keys";
import type { GiftItem } from "./types";

// 12/12 관리자 선물 「모든 아이템」 중 다른 저장소로 가는 것 (집 가구·사냥 물건):
//  1) 받기 전 자리 확인 giftRoomCheck — 모자라면 받지 않는다 (선물은 선물함에 그대로, 409)
//  2) 받기 Lua가 대기 칸(lib/store/giftQueue)에 한 번만 넣는다
//  3) deliverGiftQueues가 곧바로 각 저장소로 — 저장소 연산 안에서 대기 칸을 빼며 넣으니 두 번 들어가지 않는다.
//     그 사이 자리가 차서 못 넣은 것은 대기 칸에 남고 선물함을 열 때·다음 받기 때 다시 넣는다

const queueRedis = (() => {
  let c: ReturnType<typeof redisClient> | null = null;
  return () => {
    const conn = env.redis();
    if (!conn) return null;
    return (c ??= redisClient(conn, "giftq"));
  };
})();

/** 대기 칸 하나 (Redis 또는 로컬 메모리) */
async function readQueue(key: string): Promise<Record<string, number>> {
  const r = queueRedis();
  return r ? queueOf(await r.hgetall(key)) : memQueueAll(key);
}

// ── 사냥 물건 → 캐릭터 (순수 함수) ──

/** 서버 난수 0..1 (세트 장비 옵션 굴리기 — 드롭과 같은 굴림, 직급·부위는 운영자가 고른 대로) */
const rand = () => randomInt(0, 2 ** 31) / 2 ** 31;

/**
 * 대기 칸 → 캐릭터: 장비는 가방(GEAR_INV_MAX)·세트 장비는 세트 가방(SG_INV_MAX)·물약은 한 종류 POTION_MAX_STACK까지만 넣고 남은 건 대기 칸에 둔다.
 * 재료·인장·비늘은 상한에서 자른다 (포인트 지갑 상한과 같은 규칙 — 다 뺀다). 받은 장비는 산 것이 아니다 (되팔면 주운 장비 값)
 */
export function applyRpgGifts(s0: CharacterState, q: Readonly<Record<string, number>>, r: () => number = rand): { state: CharacterState; took: Record<string, number> } {
  let s: CharacterState = structuredClone(s0);
  const took: Record<string, number> = {};
  const add = (f: string, n: number) => n > 0 && (took[f] = (took[f] ?? 0) + n);
  for (const [f, want] of Object.entries(q)) {
    if (!(want > 0)) continue;
    if (f === "sl") {
      s = { ...s, dp: deepGain(s.dp, 0, want) };
      add(f, want);
    } else if (f === "fs") {
      const dp = s.dp ?? emptyDeep();
      s = { ...s, dp: { ...dp, fs: Math.min(MATE_SCALE_MAX, (dp.fs ?? 0) + want) } };
      add(f, want);
    } else if (f.startsWith("g:")) {
      const room = Math.max(0, GEAR_INV_MAX - gearCount(s));
      const n = Math.min(want, room);
      if (n > 0) s = { ...s, inv: { ...s.inv, [f.slice(2)]: (s.inv[f.slice(2)] ?? 0) + n } };
      add(f, n);
    } else if (f.startsWith("p:")) {
      const id = f.slice(2);
      const n = Math.min(want, Math.max(0, POTION_MAX_STACK - (s.potions[id] ?? 0)));
      if (n > 0) s = { ...s, potions: { ...s.potions, [id]: (s.potions[id] ?? 0) + n } };
      add(f, n);
    } else if (f.startsWith("m:")) {
      const id = f.slice(2);
      if (!isMatId(id)) continue;
      const k = MAT_KEY[id];
      const m = { doc: s.mats?.doc ?? 0, seal: s.mats?.seal ?? 0, prot: s.mats?.prot ?? 0 };
      m[k] = Math.min(MAT_MAX, m[k] + want);
      s = { ...s, mats: m };
      add(f, want);
    } else {
      const v = giftSgOf(f);
      if (!v) continue;
      const n = Math.min(want, Math.max(0, SG_INV_MAX - (s.sg?.length ?? 0)));
      if (n <= 0) continue;
      const specs = Array.from({ length: n }, () => sgSpec(rollSgFixed(r, v.s, v.p, v.g as SgGrade)));
      s = grantSgDrops(s, specs.map((id) => ({ kind: "set" as const, id, qty: 1 }))).state;
      add(f, n);
    }
  }
  return { state: s, took };
}

// ── 받기 전 자리 확인 ──

const full = (code: string, msg: string) => new HttpError(409, code, msg);

/** 선물에 든 집 가구·사냥 물건이 들어갈 자리가 있는지 (없으면 409 — 선물은 그대로) */
export async function giftRoomCheck(acct: string, items: readonly GiftItem[], houses: HouseStore = getHouseStore()): Promise<void> {
  const house = giftNeedsOf(items, "house");
  if (house.size) {
    const zone = await furnitureZone(houses, acct);
    if (!zone) throw full("NO_HOUSE", "집 가구 선물은 집이 있어야 받을 수 있어요. 마을·포구·캠핑장 중 한 곳에서 집을 분양받고 다시 받아 주세요.");
    const pair = housePair(acct);
    const queued = await readQueue(K.giftHouseQ(acct));
    const needVillage = [...house.keys()].some((id) => isHouseOwnItem(id));
    const briefs = await houses.brief(houseIdsOf(acct));
    if (needVillage && !briefs[HOUSE_ZONES.indexOf("village")]) throw full("NO_HOUSE", "집 외관 선물은 마을 집이 있어야 받을 수 있어요.");
    const bags = new Map<string, Awaited<ReturnType<HouseStore["inventory"]>>>();
    const bagOf = async (z: typeof zone) => bags.get(z) ?? (bags.set(z, await houses.inventory(pair, z)), bags.get(z)!);
    const houseCount = briefs.filter(Boolean).length;
    for (const [id, n] of house) {
      const own = isHouseOwnItem(id);
      const bag = await bagOf(own ? "village" : zone);
      const owned = (bag.have[id] ?? 0) + (own ? 0 : (bag.away[id] ?? 0)) + (queued[id] ?? 0);
      const def = furnitureById(id);
      const cap = def?.skin === "window" ? Math.max(1, houseCount) : MAX_OWN_PER_ITEM;
      if (owned + n > cap)
        throw full("MAX_OWNED", `${def?.name ?? id}: 지금 ${owned}개라 ${n}개를 더 받으면 ${cap}개를 넘어요. 집 가구점에서 몇 개 팔고 다시 받아 주세요.`);
    }
  }
  const rpg = giftNeedsOf(items, "rpg");
  if (rpg.size) {
    const [s, queued] = await Promise.all([getRpgStore().get(acct), readQueue(K.giftRpgQ(acct))]);
    const sumOf = (m: Iterable<[string, number]>, pre: string) => [...m].filter(([f]) => f.startsWith(pre)).reduce((a, [, n]) => a + n, 0);
    const gear = sumOf(rpg, "g:") + sumOf(Object.entries(queued), "g:");
    if (gear > 0 && gearCount(s) + gear > GEAR_INV_MAX) throw full("INVENTORY_FULL", `사냥 장비 가방에 자리가 모자라요 (${GEAR_INV_MAX}개까지). 장비를 몇 개 팔고 다시 받아 주세요.`);
    const sg = sumOf(rpg, "sg:") + sumOf(Object.entries(queued), "sg:");
    if (sg > 0 && (s.sg?.length ?? 0) + sg > SG_INV_MAX) throw full("INVENTORY_FULL", `세트 장비 가방에 자리가 모자라요 (${SG_INV_MAX}개까지). 장비를 분해하거나 팔고 다시 받아 주세요.`);
    for (const [f, n] of rpg) {
      if (!f.startsWith("p:")) continue;
      const id = f.slice(2);
      if ((s.potions[id] ?? 0) + (queued[f] ?? 0) + n > POTION_MAX_STACK) throw full("STACK_FULL", `물약은 한 종류에 ${POTION_MAX_STACK}개까지 가질 수 있어요. 조금 쓰고 다시 받아 주세요.`);
    }
  }
}

// ── 대기 칸 → 저장소 ──

/** 집 가구 대기 칸을 집 가방으로 (가구·바닥·벽지는 첫 집 — 공용 가방, 외관은 마을 집). 넣은 개수 */
async function deliverHouse(acct: string, houses: HouseStore): Promise<number> {
  const key = K.giftHouseQ(acct);
  const q = await readQueue(key);
  const ids = Object.keys(q);
  if (!ids.length) return 0;
  const zone = await furnitureZone(houses, acct);
  if (!zone) return 0;
  const pair = housePair(acct);
  let got = 0;
  for (const id of ids) {
    const z = isHouseOwnItem(id) ? "village" : zone;
    for (let i = 0; i < q[id]; i++) {
      const r = await houses.addItem(pair, z, id, MAX_OWN_PER_ITEM, key);
      if (r !== "ok") break;
      got++;
    }
  }
  return got;
}

/**
 * 받은 뒤 곧바로 (그리고 선물함을 열 때) 대기 칸을 옮긴다. 실패는 대기 칸에 그대로 (다음에 다시) — 오류를 밖으로 던지지 않는다.
 * kinds = 이번 선물에 든 갈래 (없으면 둘 다 본다)
 */
export async function deliverGiftQueues(acct: string, kinds?: { house: boolean; rpg: boolean }): Promise<{ house: number; rpg: number }> {
  const out = { house: 0, rpg: 0 };
  if (!kinds || kinds.house) out.house = await deliverHouse(acct, getHouseStore()).catch(() => 0);
  if (!kinds || kinds.rpg)
    out.rpg = await getRpgStore()
      .takeGiftQueue(acct, (s, q) => applyRpgGifts(s, q))
      .then((t) => Object.values(t).reduce((a, n) => a + n, 0))
      .catch(() => 0);
  return out;
}

/** 이 선물에 집 가구·사냥 물건이 있나 */
export const giftQueueKinds = (items: readonly GiftItem[]) => ({
  house: items.some((i) => giftKindOf(i.itemId).kind === "house"),
  rpg: items.some((i) => giftKindOf(i.itemId).kind === "rpg"),
});

/** 대기 칸이 남았나 (선물함 열 때 — Redis는 HLEN 둘을 한 번에) */
export async function giftQueuesLeft(acct: string): Promise<{ house: boolean; rpg: boolean }> {
  const r = queueRedis();
  if (!r) return { house: Object.keys(memQueueAll(K.giftHouseQ(acct))).length > 0, rpg: Object.keys(memQueueAll(K.giftRpgQ(acct))).length > 0 };
  const [h, g] = await r.pipeline().hlen(K.giftHouseQ(acct)).hlen(K.giftRpgQ(acct)).exec<[number, number]>();
  return { house: Number(h) > 0, rpg: Number(g) > 0 };
}
