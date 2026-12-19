import { liveOwnerStore } from "../ownerNames";
import { createHmac } from "node:crypto";
import { env } from "../env";
import { yachtOwnerKey } from "./ownerKey";
import { HttpError } from "../http";
import { myBrief, refundAndThrow, spend } from "../housing/points";
import {
  berthLabel,
  DINGHY_PRICE,
  dinghyBuyPrice,
  dinghyBerthLabel,
  dinghyDesignFee,
  isDinghyBerthN,
  isDinghyDesign,
  dinghyDyePartOf,
  dinghyDyeChOf,
  type YachtKind,
  isBerth,
  isMarinaChannel,
  isYachtDesign,
  MARINA_BERTH_COUNT,
  nextYachtTier,
  YACHT_DESIGN_INFO,
  YACHT_DYE_PART_NAME,
  YACHT_DYE_RESET_PRICE,
  YACHT_MOVE_COOLDOWN_MS,
  YACHT_TIERS,
  yachtBuyPrice,
  yachtDesignFee,
  yachtDyeChOf,
  yachtDyePartOf,
  yachtFurnitureCap,
  yachtMoveBase,
  yachtMoveFee,
  type YachtDesignId,
  type YachtDyePart,
  type YachtTierId,
} from "./catalog";
import { MemoryYachtStore, type YachtRecord, type YachtStore } from "./store";
import { PATROL_OWNER, patrolMarinaYacht } from "./patrol";
import { PATROL_BERTH_N } from "@tomb/protocol";
import { RedisYachtStore } from "./store-redis";
import type { DeckPlaced, FleetYacht, MarinaResponse, MarinaYacht, MyYachtResponse, PublicYacht, YachtPrices } from "./types";

// 12/9 요트 서버 동작 (라우트가 부른다). 집 분양(lib/housing/service)과 같은 순서:
// 검사 → spendPoints → 요트 쪽 Lua → 요트 쪽이 경합으로 실패하면(같은 칸 동시 분양·두 번 누름) 쓴 포인트를 그대로 돌려준다.
// 12/10 운영자 「집처럼 채널마다 한 척씩인데, 두 번째 배부터 값은 10배로」: 요트는 (계정, 채널)마다 한 척. 화면·API는 「지금 채널의 내 배」 기준 (ch).
//  다른 채널에 내 배가 있으면 분양가만 ×10 (catalog yachtBuyPrice). 단계·디자인·칸 옮기기 값은 배마다 보통 규칙.

const g = globalThis as typeof globalThis & { __tombYachts?: YachtStore; __tombDinghies?: YachtStore };

/** 12/19 주인 이름은 읽을 때 계정의 지금 닉네임으로 (lib/ownerNames) */
const YACHT_READS = ["get", "mine", "marina", "listAll"] as const;

export function getYachtStore(): YachtStore {
  return liveOwnerStore(rawYachtStore(), YACHT_READS);
}

export function getDinghyStore(): YachtStore {
  return liveOwnerStore(rawDinghyStore(), YACHT_READS);
}

function rawYachtStore(): YachtStore {
  const conn = env.redis();
  const cur = g.__tombYachts;
  if (conn) return cur instanceof RedisYachtStore ? cur : (g.__tombYachts = new RedisYachtStore(conn));
  if (env.isProd()) throw new Error("[yacht] Redis 환경변수가 없습니다.");
  if (cur instanceof MemoryYachtStore) return cur;
  // HMR로 클래스가 바뀌어도 로컬에서 만든 요트를 잃지 않게 필드를 옮긴다
  g.__tombYachts = cur ? Object.assign(new MemoryYachtStore(), cur) : new MemoryYachtStore();
  return g.__tombYachts;
}

/** 12/16 쪽배 저장소 (요트와 같은 짜임 · 다른 키 — store-redis DINGHY_YK) */
function rawDinghyStore(): YachtStore {
  const conn = env.redis();
  const cur = g.__tombDinghies;
  if (conn) return cur instanceof RedisYachtStore ? cur : (g.__tombDinghies = new RedisYachtStore(conn, "dinghy"));
  if (env.isProd()) throw new Error("[yacht] Redis 환경변수가 없습니다.");
  if (cur instanceof MemoryYachtStore) return cur;
  g.__tombDinghies = cur ? Object.assign(new MemoryYachtStore("dinghy"), cur) : new MemoryYachtStore("dinghy");
  return g.__tombDinghies;
}
/** 요청의 kind로 저장소 고르기 (라우트) */
export const yachtStoreOf = (kind: YachtKind | undefined): YachtStore => (kind === "dinghy" ? getDinghyStore() : getYachtStore());
/** 그 저장소의 칸 이름 (휴면 정리 쪽지·안내) */
export const kindBerthLabel = (kind: YachtKind, ch: number, berth: number): string => (kind === "dinghy" ? dinghyBerthLabel(ch, berth) : berthLabel(ch, berth));

const hmac12 = (s: string) => createHmac("sha256", env.sessionSecret()).update(s).digest("base64url").slice(0, 12);
/** 계정 단위 키 (선박용품 보관함·휴면 정리 기록) — 12/12 lib/yacht/ownerKey로 옮겼다 (선물 받기가 이 모듈 전체를 부르지 않게) */
export { yachtOwnerKey };
/**
 * 12/10 새 요트 id: (계정, 분양받은 채널)의 HMAC 앞 12자. 칸을 다른 채널로 옮겨도 id는 그대로라,
 * 그 채널에서 또 분양받을 때 id가 이미 있으면 salt(분양 시각)를 더한다. 계정 id는 id·응답에 없다
 */
export function yachtIdFor(accountId: string, ch: number, salt?: number): string {
  return hmac12(`yacht:${accountId}:${ch}${salt !== undefined ? `:${salt}` : ""}`);
}
/** 12/16 쪽배 id: 계정·채널의 HMAC (요트 id와 다른 글 — 12/17 채널마다 한 척, 다시 분양받으면 salt) */
export function dinghyIdFor(accountId: string, ch: number, salt?: number): string {
  return hmac12(`dinghy:${accountId}:${ch}${salt !== undefined ? `:${salt}` : ""}`);
}
const YACHT_ID_RE = /^[A-Za-z0-9_-]{12}$/;
export const isYachtId = (id: string) => YACHT_ID_RE.test(id);

export function toPublicYacht(r: YachtRecord): PublicYacht {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { owner, paid, movedAt, ...pub } = r;
  return pub;
}
export function toMarinaYacht(r: YachtRecord): MarinaYacht {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { owner, paid, movedAt, createdAt, updatedAt, ...pub } = r;
  return pub;
}
const toFleet = (r: YachtRecord): FleetYacht => ({ id: r.id, ch: r.ch, berth: r.berth, tier: r.tier, design: r.design, hull: r.hull, accent: r.accent, name: r.name });

/** 12/10 내 요트 중 채널 ch의 배 (ch null = 채널을 안 보낸 옛 요청 — 가장 먼저 분양받은 배) */
export function yachtIn<T extends { ch: number; createdAt: number }>(list: readonly T[], ch: number | null): T | null {
  if (ch !== null) return list.find((y) => y.ch === ch) ?? null;
  return [...list].sort((a, b) => a.createdAt - b.createdAt)[0] ?? null;
}

const noYacht = (ch?: number | null) =>
  new HttpError(409, "NO_YACHT", ch ? `${ch}채널 마리나엔 아직 내 요트가 없어요. 마리나 사무소에서 분양받아 주세요.` : "먼저 마리나 사무소에서 요트를 분양받아 주세요.");
const noDinghy = () => new HttpError(409, "NO_YACHT", "아직 쪽배가 없어요. 마리나 사무소에서 분양받아 주세요.");
const badDinghyBerth = () => new HttpError(400, "INVALID_INPUT", "쪽배 칸은 쪽배 1~8번 칸 중에서 골라 주세요.");
const channelOwned = (ch: number) => new HttpError(409, "CHANNEL_OWNED", `${ch}채널에는 이미 내 요트가 있어요. 요트는 채널마다 한 척씩 가질 수 있어요.`);
const priceChanged = () => new HttpError(409, "PRICE_CHANGED", "그 사이 내 요트 수가 바뀌어서 분양가가 달라졌어요. 값을 다시 확인해 주세요.");
const badChannel = () => new HttpError(400, "INVALID_INPUT", "채널 번호가 올바르지 않아요.");
const badBerth = () => new HttpError(400, "INVALID_INPUT", `정박 칸은 1~${MARINA_BERTH_COUNT}번 중에서 골라 주세요.`);
const berthTaken = () => new HttpError(409, "BERTH_TAKEN", "그 칸은 방금 다른 분이 분양받았어요. 다른 칸을 골라 주세요.");

/** 12/16 쪽배 값표 (단계 없음). 12/17 others = 다른 채널의 내 쪽배 수 (있으면 분양가 ×10 — 요트와 같은 규칙) */
function dinghyPrices(y: YachtRecord | null, others: number, now: number): YachtPrices {
  const readyAt = y?.movedAt ? y.movedAt + YACHT_MOVE_COOLDOWN_MS : 0;
  return {
    buy: dinghyBuyPrice(others),
    buyExtra: others > 0,
    upgrade: null,
    design: dinghyDesignFee(),
    move: y ? { fee: yachtMoveFee(Math.min(y.paid, DINGHY_PRICE)), readyAt: readyAt > now ? readyAt : 0 } : null,
    dyeReset: YACHT_DYE_RESET_PRICE,
  };
}

/** 이 사람 기준 값표. others = 다른 채널의 내 요트 수 (있으면 분양가 ×10) */
export function yachtPrices(y: YachtRecord | null, others = 0, now = Date.now()): YachtPrices {
  const next = y ? nextYachtTier(y.tier) : null;
  const readyAt = y?.movedAt ? y.movedAt + YACHT_MOVE_COOLDOWN_MS : 0;
  return {
    buy: yachtBuyPrice(others),
    buyExtra: others > 0,
    upgrade: y && next ? { to: next, price: YACHT_TIERS[next].price } : null,
    design: yachtDesignFee(y?.tier ?? 1),
    move: y ? { fee: yachtMoveFee(yachtMoveBase(y.paid, y.tier)), readyAt: readyAt > now ? readyAt : 0 } : null,
    dyeReset: YACHT_DYE_RESET_PRICE,
  };
}

/** 내 요트 창 응답 — 채널 ch의 내 배 기준 (ch null = 가장 먼저 분양받은 배). points = 이미 읽은 잔액이 있으면 그것으로 */
export async function myYacht(store: YachtStore, accountId: string, ch: number | null, points?: number): Promise<MyYachtResponse> {
  const [list, m] = await Promise.all([store.mine(accountId), points === undefined ? myBrief(accountId) : Promise.resolve({ points })]);
  // 12/17 쪽배도 채널마다 한 척 — 채널 ch의 내 쪽배 (다른 채널에 쪽배가 있으면 분양가 ×10)
  if (store.kind === "dinghy") {
    const d = yachtIn(list, ch);
    const at = ch ?? d?.ch ?? 1;
    return { ch: at, yacht: d ? toPublicYacht(d) : null, fleet: list.map(toFleet), paid: d?.paid ?? 0, points: m.points, prices: dinghyPrices(d, list.filter((o) => o.ch !== at).length, Date.now()) };
  }
  const y = yachtIn(list, ch);
  const at = ch ?? y?.ch ?? 1;
  return { ch: at, yacht: y ? toPublicYacht(y) : null, fleet: list.map(toFleet), paid: y?.paid ?? 0, points: m.points, prices: yachtPrices(y, list.filter((o) => o.ch !== at).length) };
}

/** 채널 ch의 내 요트 (없으면 409) */
const mustHave = async (store: YachtStore, accountId: string, ch: number | null): Promise<YachtRecord> => {
  const list = await store.mine(accountId);
  const y = yachtIn(list, ch);
  if (!y) throw store.kind === "dinghy" ? noDinghy() : noYacht(ch);
  return y;
};

/** 한 채널 마리나 (요트 8칸 중 찬 칸 + 어업지도단속선 + 12/16 쪽배 칸 — dinghies를 주면 쪽배 칸 11~14의 쪽배도) */
export async function marina(store: YachtStore, ch: number, now = Date.now(), dinghies?: YachtStore): Promise<MarinaResponse> {
  if (!isMarinaChannel(ch)) throw badChannel();
  const small = dinghies ? (await dinghies.marina(ch)).filter((y) => isDinghyBerthN(y.berth) && isDinghyDesign(y.design)).map(toMarinaYacht) : [];
  // 12/10 12칸 → 6칸: 칸 번호가 6을 넘는 옛 로컬 시험 요트는 마리나에 그리지 않는다 (배포 전이라 실서버 이관 없음)
  const all = await store.marina(ch);
  const list = all.filter((y) => isBerth(y.berth) && y.owner !== PATROL_OWNER);
  // 12/13 운영자 어업지도단속선 (10번 칸 — 늘 있다, 분양 칸 수에는 안 든다)
  const patrol = patrolMarinaYacht(ch, all.find((y) => y.owner === PATROL_OWNER && y.berth === PATROL_BERTH_N) ?? null, now);
  return { ch, berths: MARINA_BERTH_COUNT, yachts: [...list.map(toMarinaYacht), patrol, ...small], generatedAt: now };
}

/**
 * 분양: 채널 ch의 빈 칸 berth에 1단계 요트 (디자인 고르기는 무료). 12/10 채널마다 한 척 — 그 채널에 내 배가 있으면 거절,
 * 다른 채널에 내 배가 있으면 분양가 ×10 (낸 값 paid에 그대로 — 휴면 정리 때 100% 돌려준다).
 * 같은 칸을 둘이 동시에 사면 Lua가 하나만 받고, 진 쪽은 쓴 포인트를 그대로 돌려받는다. 다른 채널 분양이 겹쳐 척수가 바뀌었으면 돌려주고 다시 묻는다
 */
export async function buyYacht(
  store: YachtStore,
  accountId: string,
  body: { ch: number; berth: number; design: YachtDesignId; name?: string },
  now = Date.now(),
  other?: YachtStore,
): Promise<MyYachtResponse> {
  if (!isMarinaChannel(body.ch)) throw badChannel();
  if (store.kind === "dinghy") return buyDinghy(store, accountId, body, now, other ?? getYachtStore());
  if (!isBerth(body.berth)) throw badBerth();
  if (!isYachtDesign(body.design)) throw new HttpError(400, "INVALID_INPUT", "알 수 없는 요트 디자인이에요.");
  // 12/17 운영자 「쪽배 있는 채널에서는 요트 구매 막아, 한 채널에는 배 하나씩」
  if ((await (other ?? getDinghyStore()).mine(accountId)).some((d) => d.ch === body.ch)) throw new HttpError(409, "DINGHY_OWNER", YACHT_DINGHY_OWNER_MSG);
  const list = await store.mine(accountId);
  const had = list.find((y) => y.ch === body.ch);
  if (had) throw new HttpError(409, "ALREADY_OWNED", `이미 ${berthLabel(had.ch, had.berth)}에 내 요트가 있어요. 요트는 채널마다 한 척씩 가질 수 있어요.`);
  if ((await store.marina(body.ch)).some((y) => y.berth === body.berth)) throw berthTaken();
  const price = yachtBuyPrice(list.length);
  // 그 채널에서 분양받아 다른 채널로 옮긴 배가 같은 id를 쓰고 있으면 분양 시각을 더한 id
  let id = yachtIdFor(accountId, body.ch);
  if (await store.get(id)) id = yachtIdFor(accountId, body.ch, now);
  const me = await spend(accountId, price, list.length ? "yacht:buy2" : "yacht:buy");
  const r = await store.create({
    id,
    owner: accountId,
    ownerName: me.name ?? "이름 없는 유령",
    name: body.name ?? "",
    ch: body.ch,
    berth: body.berth,
    design: body.design,
    paid: price,
    others: list.length,
    now,
  });
  if (r === "exists" || r === "channel_owned") await refundAndThrow(accountId, price, channelOwned(body.ch));
  if (r === "price_changed") await refundAndThrow(accountId, price, priceChanged());
  if (r === "berth_taken") await refundAndThrow(accountId, price, berthTaken());
  return myYacht(store, accountId, body.ch, me.points);
}

/**
 * 12/16 쪽배 분양: 채널 ch의 빈 쪽배 칸(11~18)에 35,000P (디자인 고르기 무료). 12/17 운영자 「쪽배도 채널당 1척씩」 — 그 채널에 내 쪽배가 있으면 거절 .
 * 12/17 그 채널에 내 요트가 있으면 못 산다 (다른 채널 요트는 상관없음) · 다른 채널에 내 쪽배가 있으면 분양가 ×10 (yachts = 요트 저장소 — 라우트는 getYachtStore).
 * 같은 칸 동시 분양·두 번 누름은 저장소 Lua가 하나만 받고 진 쪽은 포인트를 그대로 돌려받는다
 */
async function buyDinghy(store: YachtStore, accountId: string, body: { ch: number; berth: number; design: YachtDesignId; name?: string }, now: number, yachts: YachtStore): Promise<MyYachtResponse> {
  if (!isDinghyBerthN(body.berth)) throw badDinghyBerth();
  if (!isDinghyDesign(body.design)) throw new HttpError(400, "INVALID_INPUT", "알 수 없는 쪽배 디자인이에요.");
  // 12/16 운영자 「요트를 가진 계정은 쪽배를 살 수 없게」 → 12/17 같은 채널 기준: 그 채널에 내 요트가 있을 때만 막는다
  if ((await yachts.mine(accountId)).some((y) => y.ch === body.ch)) throw new HttpError(409, "YACHT_OWNER", DINGHY_YACHT_OWNER_MSG);
  const list = await store.mine(accountId);
  const had = list.find((y) => y.ch === body.ch);
  if (had) throw dinghyOwned(had);
  if ((await store.marina(body.ch)).some((y) => y.berth === body.berth)) throw berthTaken();
  const price = dinghyBuyPrice(list.length);
  let id = dinghyIdFor(accountId, body.ch);
  if (await store.get(id)) id = dinghyIdFor(accountId, body.ch, now);
  const me = await spend(accountId, price, list.length ? "dinghy:buy2" : "dinghy:buy");
  // others: 저장소 Lua가 「그 채널에 내 쪽배 없음」·「본 척수 그대로」를 같은 단계에서 본다 (요트와 같은 짜임)
  const r = await store.create({ id, owner: accountId, ownerName: me.name ?? "이름 없는 유령", name: body.name ?? "", ch: body.ch, berth: body.berth, design: body.design, paid: price, others: list.length, now });
  if (r === "exists" || r === "channel_owned") await refundAndThrow(accountId, price, new HttpError(409, "ALREADY_OWNED", DINGHY_PER_CHANNEL));
  if (r === "price_changed") await refundAndThrow(accountId, price, priceChanged());
  if (r === "berth_taken") await refundAndThrow(accountId, price, berthTaken());
  return myYacht(store, accountId, body.ch, me.points);
}
/** 12/17 같은 채널에 내 요트가 있으면 쪽배를 못 산다 (분양 창 쪽배 카드도 같은 말) */
export const DINGHY_YACHT_OWNER_MSG = "이 채널에 요트가 있으면 쪽배는 살 수 없어요.";
/** 12/17 같은 채널에 내 쪽배가 있으면 요트를 못 산다 (분양 창 요트 카드도 같은 말) */
export const YACHT_DINGHY_OWNER_MSG = "이 채널에 쪽배가 있으면 요트는 살 수 없어요.";
const DINGHY_PER_CHANNEL = "쪽배는 채널마다 한 척씩 가질 수 있어요.";
const dinghyOwned = (y: YachtRecord) => new HttpError(409, "ALREADY_OWNED", `이미 ${dinghyBerthLabel(y.ch, y.berth)}에 내 쪽배가 있어요. ${DINGHY_PER_CHANNEL}`);

/** 단계 올리기: 바로 다음 단계로만 (to가 다음 단계가 아니면 거절 — 두 번 눌러 두 번 올리지 않게) */
export async function upgradeYacht(store: YachtStore, accountId: string, ch: number | null, to: YachtTierId, now = Date.now()): Promise<MyYachtResponse> {
  if (store.kind === "dinghy") throw new HttpError(409, "MAX_TIER", "쪽배는 단계가 없어요.");
  const y = await mustHave(store, accountId, ch);
  const next = nextYachtTier(y.tier);
  if (!next) throw new HttpError(409, "MAX_TIER", "이미 3단계예요.");
  if (next !== to) throw new HttpError(409, "BAD_TIER", "지금 단계에서 바로 올릴 수 있는 단계가 아니에요.");
  const price = YACHT_TIERS[next].price;
  const me = await spend(accountId, price, `yacht:tier${next}`);
  if (!(await store.upgrade(y.id, y.tier, next, now, price)))
    await refundAndThrow(accountId, price, new HttpError(409, "CONFLICT", "요트 단계가 이미 바뀌었어요. 다시 확인해 주세요."));
  return myYacht(store, accountId, y.ch, me.points);
}

/** 디자인 바꾸기 (집 외관 바꾸기처럼 값을 낸다 — 지금 요트 값의 10%). 단계·염색·이름·갑판 가구는 그대로 */
export async function changeYachtDesign(store: YachtStore, accountId: string, ch: number | null, design: YachtDesignId, now = Date.now()): Promise<MyYachtResponse> {
  const dinghy = store.kind === "dinghy";
  if (dinghy ? !isDinghyDesign(design) : !isYachtDesign(design)) throw new HttpError(400, "INVALID_INPUT", dinghy ? "알 수 없는 쪽배 디자인이에요." : "알 수 없는 요트 디자인이에요.");
  const y = await mustHave(store, accountId, ch);
  if (y.design === design) throw new HttpError(409, "NO_CHANGE", `이미 ${YACHT_DESIGN_INFO[design].name}예요.`);
  // 바뀐 디자인의 가구 상한보다 많이 놓았으면 먼저 치워 달라고 (가구가 갑판 밖에 남지 않게)
  const cap = yachtFurnitureCap(design, y.tier);
  if (y.deck.length > cap) throw new HttpError(409, "DECK_FULL", `${YACHT_DESIGN_INFO[design].name}에는 가구를 ${cap}개까지 놓을 수 있어요. 갑판 가구를 ${y.deck.length - cap}개 치운 뒤 바꿔 주세요.`);
  const fee = dinghy ? dinghyDesignFee() : yachtDesignFee(y.tier);
  const me = await spend(accountId, fee, `${dinghy ? "dinghy" : "yacht"}:design:${design}`);
  if (!(await store.setDesign(y.id, y.design, design, now)))
    await refundAndThrow(accountId, fee, new HttpError(409, "CONFLICT", "디자인이 이미 바뀌었어요. 다시 확인해 주세요."));
  // 디자인마다 갑판 칸이 달라 놓은 가구 자리는 비운다 (가구는 보관함에 그대로)
  if (y.deck.length) await store.saveDeck(y.id, [], now).catch(() => undefined);
  return myYacht(store, accountId, y.ch, me.points);
}

/** 배 이름 (무료, 금칙어 — lib/yacht/text checkYachtName을 거친 이름 · 배마다). renamed = 실제로 바뀌었는지 (이름표 알림) */
export async function renameYacht(store: YachtStore, accountId: string, ch: number | null, name: string, now = Date.now()): Promise<{ res: MyYachtResponse; renamed: boolean }> {
  const y = await mustHave(store, accountId, ch);
  const prev = await store.setName(y.id, name, now);
  if (prev === null) throw noYacht(ch);
  return { res: await myYacht(store, accountId, y.ch), renamed: prev !== name };
}

/**
 * 칸 옮기기 (집 이사와 같다): from 채널의 내 배를 같은 채널 안 빈 칸으로만 (12/10 운영자 — 다른 채널로는 OTHER_CHANNEL 거절).
 * 이전비 = 요트 값의 50% (두 번째 배의 분양가 10배 몫은 빼고 — 보통 규칙), 7일에 한 번. 단계·디자인·염색·이름·갑판 가구 그대로 (요트 id 그대로).
 * 이전비는 낸 값(paid)에 더하지 않는다 (휴면 정리 때 돌려주는 값은 요트 값만). res = 그 채널 기준
 */
export async function moveYacht(
  store: YachtStore,
  accountId: string,
  from: number | null,
  ch: number,
  berth: number,
  now = Date.now(),
  other?: YachtStore,
): Promise<{ res: MyYachtResponse; from: { ch: number; berth: number }; paid: number }> {
  if (!isMarinaChannel(ch)) throw badChannel();
  const dinghy = store.kind === "dinghy";
  // 12/16 쪽배는 쪽배 칸끼리만 (요트 칸·쪽배 칸은 섞이지 않는다)
  if (dinghy ? !isDinghyBerthN(berth) : !isBerth(berth)) throw dinghy ? badDinghyBerth() : badBerth();
  const list = await store.mine(accountId);
  const y = yachtIn(list, from);
  if (!y) throw dinghy ? noDinghy() : noYacht(from);
  if (y.ch === ch && y.berth === berth) throw new HttpError(400, "SAME_BERTH", "지금 정박한 칸이에요. 다른 빈 칸을 골라 주세요.");
  // 12/10 운영자 「칸 옮기는 건 그 채널 안에서만」 — 다른 채널로는 거절 (집 이사하기가 같은 맵 안 빈 터로만인 것과 같다)
  if (y.ch !== ch) throw new HttpError(400, "OTHER_CHANNEL", `칸 옮기기는 같은 채널 안 빈 칸으로만 할 수 있어요. 내 ${dinghy ? "쪽배" : "요트"}는 ${y.ch}채널 마리나에 있어요.`);
  // 12/17 한 채널에는 배 하나씩: 옮겨 갈 채널에 다른 종류의 내 배가 있으면 거절
  if ((await (other ?? (dinghy ? getYachtStore() : getDinghyStore())).mine(accountId)).some((o) => o.ch === ch))
    throw new HttpError(409, dinghy ? "YACHT_OWNER" : "DINGHY_OWNER", dinghy ? DINGHY_YACHT_OWNER_MSG : YACHT_DINGHY_OWNER_MSG);
  if (y.movedAt && now - y.movedAt < YACHT_MOVE_COOLDOWN_MS) throw moveCooldown(y.movedAt + YACHT_MOVE_COOLDOWN_MS - now);
  if ((await store.marina(ch)).some((o) => o.berth === berth && o.id !== y.id)) throw berthTaken();
  const fee = yachtMoveFee(dinghy ? Math.min(y.paid, DINGHY_PRICE) : yachtMoveBase(y.paid, y.tier));
  const me = await spend(accountId, fee, dinghy ? "dinghy:move" : "yacht:move");
  const r = await store.move(y.id, { fromCh: y.ch, fromBerth: y.berth, ch, berth, now, cooldownMs: YACHT_MOVE_COOLDOWN_MS });
  if (r === "no_yacht") await refundAndThrow(accountId, fee, noYacht(from));
  if (r === "taken") await refundAndThrow(accountId, fee, berthTaken());
  if (r === "channel_owned") await refundAndThrow(accountId, fee, dinghy ? new HttpError(409, "CHANNEL_OWNED", `${ch}채널에는 이미 내 쪽배가 있어요.`) : moveChannelOwned(ch));
  if (r === "cooldown") await refundAndThrow(accountId, fee, moveCooldown(YACHT_MOVE_COOLDOWN_MS));
  if (r === "changed") await refundAndThrow(accountId, fee, new HttpError(409, "CONFLICT", "방금 요트 자리가 바뀌었어요. 창을 다시 열어 주세요."));
  return { res: await myYacht(store, accountId, y.ch, me.points), from: { ch: y.ch, berth: y.berth }, paid: fee };
}

const moveChannelOwned = (ch: number) =>
  new HttpError(409, "CHANNEL_OWNED", `${ch}채널에는 이미 내 요트가 있어요. 칸 옮기기는 같은 채널 안 빈 칸으로만 할 수 있어요.`);

/** 칸 옮기기 7일 제한 안내 (left = 남은 ms) */
function moveCooldown(left: number): HttpError {
  const h = Math.max(1, Math.ceil(left / 3_600_000));
  const when = h >= 24 ? `${Math.floor(h / 24)}일${h % 24 ? ` ${h % 24}시간` : ""}` : `${h}시간`;
  return new HttpError(409, "MOVE_COOLDOWN", `칸 옮기기는 7일에 한 번 할 수 있어요. ${when} 뒤에 다시 할 수 있어요.`);
}

/** 휴면 정리 선물 보내는 이 (lib/yacht/reclaim) */
export const YACHT_GIFT_FROM = "마리나 사무소";

/** 기본색 되돌리기 (150P — 염색 되돌리기와 같은 값). 이미 기본색이면 거절 (포인트를 쓰지 않는다) */
export async function resetYachtDye(store: YachtStore, accountId: string, ch: number | null, part: YachtDyePart, now = Date.now()): Promise<MyYachtResponse> {
  const y = await mustHave(store, accountId, ch);
  if (!y[part]) throw new HttpError(409, "NO_CHANGE", `${YACHT_DYE_PART_NAME[part]}는 이미 기본색이에요.`);
  const me = await spend(accountId, YACHT_DYE_RESET_PRICE, `yacht:dyereset:${part}`);
  if (!(await store.setDye(y.id, part, null, now))) await refundAndThrow(accountId, YACHT_DYE_RESET_PRICE, noYacht(ch));
  return myYacht(store, accountId, y.ch, me.points);
}

/**
 * 염색권으로 칠한 색을 요트에 남긴다 (lib/dye/service changed가 부른다 — 대상이 yacht:hull[:ch]·yacht:accent[:ch]일 때).
 * 12/10 칠할 배 = 대상의 채널에 있는 내 배 (채널 없는 옛 대상은 가장 먼저 분양받은 배). 칠했으면 그 채널 (알림용), 아니면 null
 */
export async function syncYachtDye(accountId: string, target: string, color: string, now = Date.now()): Promise<{ ch: number } | null> {
  const part = yachtDyePartOf(target);
  if (!part) return null;
  const store = getYachtStore();
  const y = yachtIn(await store.mine(accountId), yachtDyeChOf(target));
  if (!y || !(await store.setDye(y.id, part, color, now))) return null;
  return { ch: y.ch };
}

/** 12/16 쪽배 염색권으로 칠한 색을 쪽배 기록에 (대상 dinghy:hull:3 — 12/17 그 채널의 내 쪽배, 채널 없는 옛 대상은 가장 먼저 분양받은 배). 칠했으면 그 채널 (알림용), 아니면 null */
export async function syncDinghyDye(accountId: string, target: string, color: string, now = Date.now(), store: YachtStore = getDinghyStore()): Promise<{ ch: number } | null> {
  const part = dinghyDyePartOf(target);
  if (!part) return null;
  const y = yachtIn(await store.mine(accountId), dinghyDyeChOf(target));
  if (!y || !(await store.setDye(y.id, part, color, now))) return null;
  return { ch: y.ch };
}

/** 이 계정이 그 채널에 요트를 가졌는지 (ch null = 아무 채널이나 — 염색 대상 검사: 요트가 없으면 요트 대상 염색을 막는다) */
export async function hasYacht(accountId: string, ch: number | null = null): Promise<boolean> {
  return !!yachtIn(await getYachtStore().mine(accountId), ch);
}

/**
 * 갑판 가구 배치 저장 (기본 검사만: 가구 수 ≤ 디자인·단계 상한, 배치 id 겹침 없음). 칸·보관함 개수 검사는 갑판 꾸미기 쪽이 더한다.
 * base = 읽은 updatedAt (그 사이 다른 저장이 있으면 409)
 */
export async function saveYachtDeck(store: YachtStore, accountId: string, ch: number | null, deck: DeckPlaced[], base?: number, now = Date.now()): Promise<MyYachtResponse> {
  const y = await mustHave(store, accountId, ch);
  const cap = yachtFurnitureCap(y.design, y.tier);
  if (deck.length > cap) throw new HttpError(400, "DECK_FULL", `지금 요트에는 가구를 ${cap}개까지 놓을 수 있어요.`);
  if (new Set(deck.map((p) => p.u)).size !== deck.length) throw new HttpError(400, "INVALID_INPUT", "배치가 올바르지 않아요.");
  const r = await store.saveDeck(y.id, deck, now, base);
  if (r === "no_yacht") throw noYacht(ch);
  if (r === "conflict") throw new HttpError(409, "CONFLICT", "다른 곳에서 갑판을 먼저 저장했어요. 다시 불러온 뒤 저장해 주세요.");
  return myYacht(store, accountId, y.ch);
}
