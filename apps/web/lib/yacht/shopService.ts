import { HttpError } from "../http";
import { josa } from "@/lib/josa";
import { myBrief, refundAndThrow, spend } from "../housing/points";
import type { YachtBagStore } from "./bag";
import { checkDeck, cleanGear, gearSlotOf, yachtBagFor, yachtOnSale, yachtOwned, yachtOwnMax, YACHT_GEAR_DEFAULT, YACHT_GEAR_SLOT_NAME, type YachtGearSlot } from "./gear";
import { saveYachtDeck, toPublicYacht, yachtIn, yachtOwnerKey } from "./service";
import { YACHT_SHOP, yachtShopRow } from "./shopCatalog";
import type { YachtRecord, YachtStore } from "./store";
import type { DeckPlaced, PublicYacht } from "./types";
import { YACHT_DYE_RESET_PRICE } from "./catalog";
import { PATROL_OWNER, assertPatrolStaff, ensurePatrol } from "./patrol";

// 12/9 선박용품점 서버 동작 (라우트 app/api/yacht/shop/*가 부른다). 요트 기록·값표는 lib/yacht/service (요트 작업자), 보관함은 lib/yacht/bag.
//  - 사기: 요트가 있어야 산다 (없으면 구경만). 지금 파는 것만 (계절 한정은 그 철에만, 드롭 한정·기본은 안 판다). 결제 → 보관함 +1, 보관함이 가득이면 돌려준다.
//  - 끼우기: 가진 것(기본 포함)만. 무늬는 null로 벗는다. 요트 기록 gear에 남아 마리나·같이 탄 사람에게 보인다 (notifyMarina는 라우트가).
//  - 갑판 저장: 칸·겹침·상한·단계·보관함 개수 검사(lib/yacht/gear checkDeck) 뒤 요트 작업자의 saveYachtDeck (상한·u 겹침·동시 저장 409).
// 12/10 채널마다 한 척: 보관함은 계정 공용 (yachtOwnerKey — 산 물건은 한 번), 장착·갑판 배치는 배마다 (요청의 ch = 지금 채널의 내 배).
//  가구는 한 개를 한 배에만 놓는다 — 다른 배 갑판에 놓인 개수(away)는 이 배에 놓을 수 있는 수에서 뺀다. 깃발·무늬 같은 장착은 배마다 따로 끼운다.

/** GET·POST /api/yacht/shop* 응답 */
export type YachtShopStatus = {
  /** 지금 채널의 내 요트 (없으면 null — 다른 채널에 배가 있으면 사기는 되고 끼우기·갑판은 그 채널에서) */
  yacht: PublicYacht | null;
  /** 12/10 아무 채널에나 내 요트가 있는지 (사기는 이것으로) */
  owns: boolean;
  /** 12/10 내 다른 요트 갑판에 놓인 가구 (id → 개수 — 이 배 보관함 남은 수 = 보관함 − away − 이 배 갑판) */
  away: Record<string, number>;
  /** 요트 보관함 (산 것 id → 개수, 기본 free는 빠진다 — 화면은 yachtOwned로 센다) */
  bag: Record<string, number>;
  points: number;
  /** 지금 상점에서 파는 id (계절 한정 포함) */
  onSale: string[];
  /** 서버 시각 (계절 한정 판정 기준) */
  now: number;
};

const noYacht = () => new HttpError(409, "NO_YACHT", "요트를 먼저 분양받아요. 마리나 사무소에서 분양받을 수 있어요.");

export const yachtOnSaleIds = (now: number) => YACHT_SHOP.filter((r) => yachtOnSale(r, now)).map((r) => r.id);

/** 다른 배 갑판에 놓인 가구 개수 */
function awayOf(list: readonly YachtRecord[], y: YachtRecord | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const o of list) if (o.id !== y?.id) for (const p of o.deck) out[p.i] = (out[p.i] ?? 0) + 1;
  return out;
}

export async function yachtShopStatus(store: YachtStore, bags: YachtBagStore, accountId: string, ch: number | null, now = Date.now(), points?: number, patrol = false): Promise<YachtShopStatus> {
  const [ships, bag, me] = await Promise.all([shipsOf(store, accountId, ch, patrol, now), bags.get(yachtOwnerKey(accountId)), points === undefined ? myBrief(accountId) : Promise.resolve({ points })]);
  const { list, y } = ships;
  return { yacht: y ? toPublicYacht(y) : null, owns: list.length > 0, away: awayOf(list, y), bag, points: me.points, onSale: yachtOnSaleIds(now), now };
}

/**
 * 12/13 꾸밀 배 고르기: 보통은 지금 채널의 내 배. patrol = 운영자 어업지도단속선 (운영자만 — 그 채널 기록이 없으면 만든다).
 * 운영자의 가구는 내 요트들과 모든 채널 어업지도단속선 갑판에 놓인 것을 다 센다 (가구 하나는 한 배에만)
 */
async function shipsOf(store: YachtStore, accountId: string, ch: number | null, patrol: boolean, now: number): Promise<{ list: YachtRecord[]; y: YachtRecord | null }> {
  const mine = await store.mine(accountId);
  if (!patrol) return { list: mine, y: yachtIn(mine, ch) };
  await assertPatrolStaff(accountId);
  if (ch === null) throw new HttpError(400, "INVALID_INPUT", "채널 번호가 올바르지 않아요.");
  const y = await ensurePatrol(store, ch, now);
  const others = (await store.mine(PATROL_OWNER)).filter((p) => p.id !== y.id);
  return { list: [...mine, ...others, y], y };
}

/** 선박용품점에서 하나 사기 → 요트 보관함 */
export async function buyYachtItem(store: YachtStore, bags: YachtBagStore, accountId: string, ch: number | null, itemId: string, now = Date.now()): Promise<YachtShopStatus & { got: string }> {
  const row = yachtShopRow(itemId);
  if (!row) throw new HttpError(400, "INVALID_INPUT", "알 수 없는 물건이에요.");
  if (row.kind === "paint") throw new HttpError(400, "INVALID_INPUT", "도장은 가방의 염색권으로 칠해요.");
  if (row.source === "free") throw new HttpError(409, "ALREADY_OWNED", `${josa(row.name, "은", "는")} 처음부터 가지고 있어요.`);
  if (row.source === "drop") throw new HttpError(400, "NOT_FOR_SALE", `${josa(row.name, "은", "는")} 상점에서 팔지 않아요. 먼바다에서만 얻을 수 있어요.`);
  if (!yachtOnSale(row, now)) throw new HttpError(400, "NOT_FOR_SALE", `${josa(row.name, "은", "는")} 지금 팔지 않아요. ${row.season === "christmas" ? "12월" : "겨울(12~2월)"}에만 팔아요.`);
  const id = yachtOwnerKey(accountId);
  const [list, bag] = await Promise.all([store.mine(accountId), bags.get(id)]);
  if (!list.length) throw noYacht();
  const max = yachtOwnMax(row);
  const tooMany = () => new HttpError(409, "MAX_OWNED", max > 1 ? `${row.name}, 이미 ${max}개를 다 가졌어요.` : `${josa(row.name, "은", "는")} 이미 가지고 있어요.`);
  if (yachtOwned(bag, itemId) >= max) throw tooMany();
  const me = await spend(accountId, row.price, `yacht:shop:${itemId}`);
  if ((await bags.add(id, itemId, max)) !== "ok") await refundAndThrow(accountId, row.price, tooMany());
  return { ...(await yachtShopStatus(store, bags, accountId, ch, now, me.points)), got: itemId };
}

/** 끼우기 (itemId null = 기본으로 — 선체 무늬는 벗기) */
export async function equipYachtGear(store: YachtStore, bags: YachtBagStore, accountId: string, ch: number | null, slot: YachtGearSlot, itemId: string | null, now = Date.now()): Promise<YachtShopStatus> {
  const [list, bag] = await Promise.all([store.mine(accountId), bags.get(yachtOwnerKey(accountId))]);
  const y = yachtIn(list, ch);
  if (!y) throw noYachtHere(list.length > 0);
  const want = itemId ?? YACHT_GEAR_DEFAULT[slot];
  if (want !== null) {
    const row = yachtShopRow(want);
    if (!row || gearSlotOf(row.kind) !== slot) throw new HttpError(400, "INVALID_INPUT", `${YACHT_GEAR_SLOT_NAME[slot]}에 끼울 수 없는 물건이에요.`);
    if (yachtOwned(bag, want) < 1) throw new HttpError(409, "NOT_OWNED", `${josa(row.name, "을", "를")} 먼저 사 주세요.`);
  }
  const gear = cleanGear({ ...(y.gear ?? {}), [slot]: want ?? undefined });
  if (want === null) delete gear[slot];
  if (!(await store.setGear(y.id, gear, now))) throw noYacht();
  return yachtShopStatus(store, bags, accountId, y.ch, now);
}

/** 그 채널에 내 배가 없을 때 (다른 채널에 있으면 그 채널에서 하라고) */
const noYachtHere = (elsewhere: boolean) =>
  elsewhere ? new HttpError(409, "NO_YACHT", "이 채널엔 내 요트가 없어요. 장착·갑판 꾸미기는 그 배가 있는 채널에서 해요.") : noYacht();

/** 칠할·되돌릴 가구가 놓인 내 배: ch가 있으면 그 채널의 배, 없으면(옛 대상) 그 배치가 놓인 배 */
async function furnYacht(store: YachtStore, accountId: string, u: string, ch: number | null): Promise<YachtRecord | null> {
  const list = await store.mine(accountId);
  return ch !== null ? yachtIn(list, ch) : (list.find((y) => y.deck.some((p) => p.u === u)) ?? null);
}

/** 천 염색할 수 있는 놓인 가구인지 (염색권을 쓰기 전에 — 아니면 409). 그 배치 */
export async function assertYachtFurnDyeable(store: YachtStore, accountId: string, u: string, ch: number | null = null): Promise<DeckPlaced> {
  const y = await furnYacht(store, accountId, u, ch);
  if (!y) throw new HttpError(409, "NOT_DYEABLE", "요트가 있어야 칠할 수 있어요. 마리나 사무소에서 분양받아 주세요.");
  const p = y.deck.find((q) => q.u === u);
  if (!p) throw new HttpError(409, "NOT_DYEABLE", "갑판에 놓인 가구만 칠할 수 있어요. 갑판 꾸미기에서 먼저 놓아 주세요.");
  const row = yachtShopRow(p.i);
  if (!row?.dye) throw new HttpError(409, "NOT_DYEABLE", `${row?.name ?? "그 가구"}은(는) 천이 없어 염색할 수 없어요.`);
  return p;
}

/**
 * 칠한 색을 그 배치에 남긴다 (lib/dye/service changed가 부른다 — 대상 "yachtf:{u}"). color null = 기본색.
 * 동시에 갑판을 저장하면 몇 번 다시 읽어 그 배치에만 색을 넣는다. 남겼으면 그 채널 (알림용), 배치가 없어졌으면 null
 */
export async function syncYachtFurnDye(store: YachtStore, accountId: string, u: string, color: string | null, ch: number | null = null, now = Date.now()): Promise<{ ch: number } | null> {
  const first = await furnYacht(store, accountId, u, ch);
  if (!first) return null;
  const id = first.id;
  for (let i = 0; i < 4; i++) {
    const y = i === 0 ? first : await store.get(id);
    if (!y || !y.deck.some((p) => p.u === u)) return null;
    const deck = y.deck.map((p) => {
      if (p.u !== u) return p;
      const rest = { ...p };
      delete rest.c;
      return color ? { ...rest, c: color } : rest;
    });
    const r = await store.saveDeck(id, deck, now, y.updatedAt);
    if (r === "ok") return { ch: y.ch };
    if (r === "no_yacht") return null;
  }
  return null;
}

/** 가구 천 기본색 되돌리기 (선체 되돌리기와 같은 150P). 이미 기본색이면 거절 (포인트를 쓰지 않는다) */
export async function resetYachtFurnDye(store: YachtStore, bags: YachtBagStore, accountId: string, ch: number | null, u: string, now = Date.now()): Promise<YachtShopStatus> {
  const p = await assertYachtFurnDyeable(store, accountId, u, ch);
  if (!p.c) throw new HttpError(409, "NO_CHANGE", "이미 기본색이에요.");
  const me = await spend(accountId, YACHT_DYE_RESET_PRICE, `yacht:furndye:reset`);
  const done = await syncYachtFurnDye(store, accountId, u, null, ch, now);
  if (!done) await refundAndThrow(accountId, YACHT_DYE_RESET_PRICE, new HttpError(409, "CONFLICT", "그 가구가 갑판에서 빠졌어요. 다시 불러와 주세요."));
  return yachtShopStatus(store, bags, accountId, done?.ch ?? ch, now, me.points);
}

/** 갑판 가구 배치 저장 (칸·겹침·상한·단계·보관함 검사 뒤 저장). base = 읽은 updatedAt */
export async function saveYachtDeckChecked(store: YachtStore, bags: YachtBagStore, accountId: string, ch: number | null, deck: DeckPlaced[], base?: number, now = Date.now(), patrol = false): Promise<YachtShopStatus> {
  const [{ list, y }, all] = await Promise.all([shipsOf(store, accountId, ch, patrol, now), bags.get(yachtOwnerKey(accountId))]);
  if (!y) throw noYachtHere(list.length > 0);
  // 12/10 다른 배 갑판에 놓인 가구는 빼고 센다 (가구 하나는 한 배에만)
  const bag = yachtBagFor(all, awayOf(list, y));
  // 천 염색 색은 염색권으로만 바뀐다: 요청의 c는 버리고 같은 배치(u)에 저장된 색을 이어 붙인다
  const kept = new Map(y.deck.filter((p) => p.c).map((p) => [p.u, p.c!]));
  deck = deck.map((p) => {
    const q = { ...p };
    delete q.c;
    return kept.has(q.u) ? { ...q, c: kept.get(q.u)! } : q;
  });
  const bad = checkDeck(y.design, y.tier, deck, bag);
  if (bad) throw new HttpError(bad.code === "DECK_FULL" ? 400 : 409, bad.code, bad.message);
  if (patrol) {
    // 12/13 어업지도단속선 (운영자 계정의 내 요트가 아니라 saveYachtDeck 대신 같은 검사로 바로 저장)
    if (new Set(deck.map((p) => p.u)).size !== deck.length) throw new HttpError(400, "INVALID_INPUT", "배치가 올바르지 않아요.");
    const r = await store.saveDeck(y.id, deck, now, base);
    if (r === "conflict") throw new HttpError(409, "CONFLICT", "다른 곳에서 갑판을 먼저 저장했어요. 다시 불러온 뒤 저장해 주세요.");
    if (r === "no_yacht") throw new HttpError(409, "NO_YACHT", "어업지도단속선을 찾지 못했어요. 다시 열어 주세요.");
    return yachtShopStatus(store, bags, accountId, y.ch, now, undefined, true);
  }
  await saveYachtDeck(store, accountId, y.ch, deck, base, now);
  return yachtShopStatus(store, bags, accountId, y.ch, now);
}
