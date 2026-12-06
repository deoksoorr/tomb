import { HttpError } from "../http";
import { furnitureById, MAX_OWN_PER_ITEM } from "../housing/catalog";
import { npcHouseZone } from "../housing/npcFurnShop";
import { findVisibleHouse, getHouseStore, housePair } from "../housing/service";
import { liveStates, placedSig } from "../housing/states";
import type { HouseStore } from "../housing/store";
import { getRpgStore, type RpgStore } from "../rpg/store";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import { AQ_DEFS, AQ_IDS, AQ_MOB_IDS, aqCheckPicks, aqDecode, aqFishOwned, isAqId, type AqId } from "./aquaCatalog";
import { deepGain } from "./state";

// 12/5 달물결 심해 2단계 「심해 수족관 가구」 서버 (API: app/api/deep/aquarium). 표는 lib/deep/aquaCatalog (순수).
//  - 사기: 해변 「수족관 문어」 창. 집이 있어야 산다 (가구를 넣을 집 = 가구 상점과 같은 npcHouseZone 규칙 — 마을 집 → 포구 오두막 → 캠핑장 집).
//    진주(rpg 저장소 dp.pr)와 가구 가방(집 저장소)이 다른 저장소라: 진주를 먼저 빼고(모자라면 거절 — 한 번에 확인·차감), 가방에 못 넣으면 진주를 돌려준다
//  - 미니어처 고르기: 집주인만, 지금 놓인 그 수조에, 잡은 심해 몬스터(dp.mb)·가진 동료 물고기만, 칸 수(1·3·5)까지 → 집 가구 상태(비트)

export type AquaShopRow = { id: AqId; name: string; desc: string; base: number; cost: number; have: number };
export type AquaShopStatus = { furn: AquaShopRow[]; pearls: number; house: boolean };
export type AquaBuyResult = AquaShopStatus & { got: string };
export type AquaTankView = {
  item: AqId;
  /** 지금 수조에 든 미니어처 (표 순서) */
  picks: string[];
  /** 집주인이 지금까지 잡은 심해 몬스터 (미니어처로 고를 수 있는 것 — 표에 있는 것만) */
  caught: string[];
  /** 집주인이 가진 동료 물고기 종 키 (집주인이 볼 때만 — 손님이면 빈 목록) */
  fish: string[];
  /** 내 집 수조 (고를 수 있다) */
  mine: boolean;
};

type Deps = { houses?: HouseStore; rpg?: RpgStore; ownedItems?: (acct: string) => Promise<string[]> };

/** 가진 꾸미기 id (가방·입은 것·벗어 둔 것 — 동료 물고기 확인용) */
async function ownedItemsOf(acct: string): Promise<string[]> {
  const now = Date.now();
  const me = await getAccounts().get(acct, kstDay(now), now);
  return [
    ...Object.keys(me.inventory ?? {}),
    ...(me.equipped ?? []).filter((e) => e.until > now).map((e) => e.itemId),
    ...(me.stash ?? []).filter((e) => e.until > now).map((e) => e.itemId),
  ];
}

async function rows(acct: string, hasHouse: boolean, houses: HouseStore): Promise<AquaShopRow[]> {
  const zone = hasHouse ? await npcHouseZone(acct) : null;
  const bag = zone ? await houses.inventory(housePair(acct), zone) : null;
  return AQ_IDS.map((id) => ({
    id,
    name: AQ_DEFS[id].name,
    desc: AQ_DEFS[id].desc,
    base: AQ_DEFS[id].pearls,
    cost: AQ_DEFS[id].pearls,
    have: (bag?.have[id] ?? 0) + (bag?.away[id] ?? 0),
  }));
}

/** 판매 창: 파는 수족관 · 내 진주 · 집이 있는지 */
export async function aquaShop(acct: string, d: Deps = {}): Promise<AquaShopStatus> {
  const houses = d.houses ?? getHouseStore();
  const [c, zone] = await Promise.all([(d.rpg ?? getRpgStore()).get(acct), npcHouseZone(acct)]);
  return { furn: await rows(acct, zone !== null, houses), pearls: c.dp?.pr ?? 0, house: zone !== null };
}

/** 수족관 사기 (진주 → 가구 가방 +1) */
export async function aquaBuy(acct: string, id: string, d: Deps = {}): Promise<AquaBuyResult> {
  if (!isAqId(id) || !furnitureById(id)?.pearl) throw new HttpError(400, "NOT_SOLD", "수족관 문어가 파는 물건이 아니에요.");
  const houses = d.houses ?? getHouseStore();
  const rpg = d.rpg ?? getRpgStore();
  const def = AQ_DEFS[id];
  const zone = await npcHouseZone(acct);
  if (!zone) throw new HttpError(409, "NO_HOUSE", "수족관은 집이 있어야 살 수 있어요. 마을 분양 사무소·포구 부동산·캠핑장에서 집을 분양받아요.");
  const bag = await houses.inventory(housePair(acct), zone);
  if ((bag.have[id] ?? 0) + (bag.away[id] ?? 0) >= MAX_OWN_PER_ITEM)
    throw new HttpError(409, "MAX_OWNED", `${def.name}, 이미 ${MAX_OWN_PER_ITEM}개를 다 가졌어요.`);
  // 진주 먼저 (모자라면 그대로 거절 — 확인과 차감이 한 번에)
  const paid = await rpg.update(acct, (s) => {
    const have = s.dp?.pr ?? 0;
    if (have < def.pearls) throw new HttpError(409, "NO_PEARLS", `진주가 모자라요. ${def.name}은 진주 ${def.pearls}개예요 (지금 ${have}개).`);
    return { state: { ...s, dp: { ...(s.dp ?? { pr: 0, sl: 0 }), pr: have - def.pearls } }, result: have - def.pearls };
  });
  let r: Awaited<ReturnType<HouseStore["addItem"]>>;
  try {
    r = await houses.addItem(housePair(acct), zone, id, MAX_OWN_PER_ITEM);
  } catch (e) {
    await refundPearls(rpg, acct, def.pearls);
    throw e;
  }
  if (r !== "ok") {
    await refundPearls(rpg, acct, def.pearls);
    throw r === "max"
      ? new HttpError(409, "MAX_OWNED", `${def.name}, 이미 ${MAX_OWN_PER_ITEM}개를 다 가졌어요.`)
      : new HttpError(409, "NO_HOUSE", "수족관은 집이 있어야 살 수 있어요.");
  }
  return { furn: await rows(acct, true, houses), pearls: paid.result, house: true, got: def.name };
}

async function refundPearls(rpg: RpgStore, acct: string, n: number): Promise<void> {
  await rpg
    .update(acct, (s) => ({ state: { ...s, dp: deepGain(s.dp, n) }, result: null }))
    .catch((e) => console.error("[aquarium] 진주 되돌리기 실패", acct.slice(0, 6), n, e));
}

/** 그 집에 놓인 수조 하나 (없으면 404) */
async function tankOf(houses: HouseStore, houseId: string, u: string) {
  const h = await findVisibleHouse(houses, houseId);
  const p = h.layout.items.find((x) => x.u === u);
  if (!p || !isAqId(p.i)) throw new HttpError(404, "NO_TARGET", "그 수조를 찾을 수 없어요.");
  return { h, item: p.i as AqId };
}

/** 들여다보기 창 (누구든 — 집주인이면 고를 수 있게 가진 물고기까지) */
export async function aquaTank(viewer: string | null, houseId: string, u: string, d: Deps = {}): Promise<AquaTankView> {
  const houses = d.houses ?? getHouseStore();
  const { h, item } = await tankOf(houses, houseId, u);
  const mine = !!viewer && h.owner === viewer;
  const [st, owner, items] = await Promise.all([
    houses.states(h.id),
    (d.rpg ?? getRpgStore()).get(h.owner),
    mine ? (d.ownedItems ?? ownedItemsOf)(h.owner) : Promise.resolve([] as string[]),
  ]);
  const v = liveStates(h.layout, h.tier, st)[u] ?? 0;
  const mb = owner.dp?.mb ?? [];
  return { item, picks: aqDecode(v), caught: AQ_MOB_IDS.filter((id) => mb.includes(id)), fish: aqFishOwned(items), mine };
}

/** 미니어처 넣기·빼기 (집주인만 — 잡은 것·가진 물고기만, 칸 수까지) */
export async function aquaFill(acct: string, houseId: string, u: string, picks: readonly string[], d: Deps = {}): Promise<AquaTankView> {
  const houses = d.houses ?? getHouseStore();
  const { h, item } = await tankOf(houses, houseId, u);
  if (h.owner !== acct) throw new HttpError(403, "FORBIDDEN", "내 집 수조만 바꿀 수 있어요.");
  const [owner, items] = await Promise.all([(d.rpg ?? getRpgStore()).get(acct), (d.ownedItems ?? ownedItemsOf)(acct)]);
  const mb = owner.dp?.mb ?? [];
  const fish = aqFishOwned(items);
  const v = aqCheckPicks(item, picks, mb, fish);
  if (!v.ok) throw new HttpError(400, "BAD_PICK", v.why);
  const p = h.layout.items.find((x) => x.u === u)!;
  await houses.setState(h.id, u, v.value ? { a: v.value, s: placedSig(p) } : null);
  return { item, picks: aqDecode(v.value), caught: AQ_MOB_IDS.filter((id) => mb.includes(id)), fish, mine: true };
}
