import "server-only";
import { boutiqueBody, itemById, PERMANENT_UNTIL, type CosmeticSlot } from "@tomb/protocol";
import { changed } from "../dye/service";
import { HttpError } from "../http";
import { getAccounts } from "../store";
import { loadMe } from "../store/accounts";
import { getStyleStore } from "../store/style";
import type { Me } from "../types";
import { BOUTIQUE_COPY, BOUTIQUE_MSG, boutiqueGoods, boutiqueGoodsName, boutiqueGoodsOf, boutiqueNear, type BoutiqueKind, type BoutiqueMap } from "./catalog";

// 12/12 하이엔드 코디 부티크 (서버). 목록·자리·문구는 lib/boutique/catalog. 셀렉트숍 수레(lib/selectShop/service)와 같은 영구 구매 경로:
//  ① 화면이 보낸 맵·자리가 그 맵 상인 가까이인지 (아니면 403 BOUTIQUE_FAR — 그 맵에서만 판다) ② 그 부티크 판매 목록에 있는지
//  ③ 이미 영구로 가졌는지 ④ 차감 + 소장 = 영구 꾸미기 저장소 한 번 (style buyPermanent — 원자적: 포인트 모자람·이미 가짐·이용권도 거기서 막는다)
//  12/12 외형 6종(BOUTIQUE_BODIES)은 셀렉트숍 외형과 같은 길: reshape(unlock) 한 번 (값을 내고 소장 기록에 더하며 그 모습으로 바뀐다)
// 값은 고정 (칭호·포인트왕 할인 없음). 운영자 계정도 그대로 값을 낸다.

export type BoutiqueRow = { kind: BoutiqueKind; id: string; name: string; group: string; price: number; owned: boolean };
export type BoutiqueStatus = { open: boolean; items: BoutiqueRow[]; points: number };
export type BoutiqueBuyResult = BoutiqueStatus & { me: Me; lookGrant: string; got: string };
export type BoutiqueAt = { map: string; x: number; y: number };

/** 영구로 가진 꾸미기 · 소장한 외형 */
async function ownedOf(accountId: string, me: Me): Promise<Set<string>> {
  const out = new Set<string>();
  for (const e of [...me.equipped, ...me.stash]) if (e.until >= PERMANENT_UNTIL) out.add(e.itemId);
  for (const b of (await getStyleStore(getAccounts()).get(accountId)).bodies) out.add(b);
  if (me.body && boutiqueBody(me.body)) out.add(me.body);
  return out;
}

export async function boutiqueStatus(accountId: string, map: BoutiqueMap, now = Date.now()): Promise<BoutiqueStatus> {
  const me = await loadMe(getAccounts(), accountId, now);
  const have = await ownedOf(accountId, me);
  return {
    open: true,
    items: boutiqueGoods(map).map((g) => ({ kind: g.kind, id: g.id, name: boutiqueGoodsName(g), group: g.group, price: g.price, owned: have.has(g.id) })),
    points: me.points,
  };
}

export async function buyBoutique(accountId: string, map: BoutiqueMap, id: string, at: BoutiqueAt | null, now = Date.now()): Promise<BoutiqueBuyResult> {
  if (!boutiqueNear(map, at)) throw new HttpError(403, "BOUTIQUE_FAR", BOUTIQUE_MSG.far);
  const g = boutiqueGoodsOf(map, id);
  if (!g || g.price <= 0) throw new HttpError(400, "INVALID_INPUT", BOUTIQUE_MSG.notSold);
  const store = getStyleStore(getAccounts());
  const reason = `shop:${BOUTIQUE_COPY[map].title} ${id}`;
  if (g.kind === "body") {
    const b = boutiqueBody(id);
    if (!b || b.map !== map) throw new HttpError(400, "INVALID_INPUT", BOUTIQUE_MSG.notSold);
    if ((await store.get(accountId)).bodies.includes(id)) throw new HttpError(409, "ALREADY_OWNED", BOUTIQUE_MSG.owned);
    const r = await store.reshape(accountId, id, now, { price: g.price, reason });
    if (r === "insufficient") throw new HttpError(409, "NOT_ENOUGH_POINTS", BOUTIQUE_MSG.notEnough);
    if (r === "same") throw new HttpError(409, "ALREADY_OWNED", BOUTIQUE_MSG.owned);
  } else {
    const item = itemById(id);
    if (!item?.boutique || item.boutique !== map || !item.slot) throw new HttpError(400, "INVALID_INPUT", BOUTIQUE_MSG.notSold);
    const r = await store.buyPermanent(accountId, id, item.slot as CosmeticSlot, g.price, PERMANENT_UNTIL, reason, now);
    if (r === "owned") throw new HttpError(409, "ALREADY_OWNED", BOUTIQUE_MSG.owned);
    if (r === "ticket") throw new HttpError(409, "HAS_TICKET", BOUTIQUE_MSG.ticket);
    if (r === "insufficient") throw new HttpError(409, "NOT_ENOUGH_POINTS", BOUTIQUE_MSG.notEnough);
  }
  const res = await changed(accountId, now);
  return { ...(await boutiqueStatus(accountId, map, now)), me: res.me, lookGrant: res.lookGrant, got: boutiqueGoodsName(g) };
}
