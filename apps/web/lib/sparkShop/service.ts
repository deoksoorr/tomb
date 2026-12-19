import "server-only";
import { BUBBLE_THEME_TERM_MS, itemById, PERMANENT_UNTIL, type CosmeticSlot } from "@tomb/protocol";
import { changed } from "../dye/service";
import { HttpError } from "../http";
import { getAccounts } from "../store";
import { loadMe } from "../store/accounts";
import { getStyleStore } from "../store/style";
import type { Me } from "../types";
import { SPARK_COPY, SPARK_MSG, sparkGoods, sparkGoodsName, sparkGoodsOf, sparkIsPermanent, sparkNear } from "./catalog";

// 12/17 반짝 공방 (서버). 부티크(lib/boutique/service)와 같은 길이되 10일 기간제:
//  ① 말을 건 자리가 반짝 씨 가까이인지 (아니면 403 SPARK_FAR) ② 판매 목록에 있는지 ③ 차감 + 만료 시각 10일 늘리기 = style buyTerm 한 번 (원자적)
// 이미 영구(관리자 선물 등)로 가졌으면 409 ALREADY_OWNED. 값 고정 (할인 없음).

export type SparkRow = { kind: "cosmetic"; id: string; name: string; group: string; price: number; owned: boolean; until: number | null };
export type SparkStatus = { open: boolean; items: SparkRow[]; points: number };
export type SparkBuyResult = SparkStatus & { me: Me; lookGrant: string; got: string };
export type SparkAt = { map: string; x: number; y: number };

/** 그 꾸미기의 지금 만료 시각 (입음·벗어 둠 중 늦은 것, 없으면 null) */
function untilOf(me: Me, id: string, now: number): number | null {
  let u = 0;
  for (const e of [...me.equipped, ...me.stash]) if (e.itemId === id && e.until > now) u = Math.max(u, e.until);
  return u || null;
}

export async function sparkStatus(accountId: string, now = Date.now()): Promise<SparkStatus> {
  const me = await loadMe(getAccounts(), accountId, now);
  return {
    open: true,
    items: sparkGoods().map((g) => {
      const until = untilOf(me, g.id, now);
      return { kind: "cosmetic" as const, id: g.id, name: sparkGoodsName(g.id), group: g.group, price: g.price, owned: until !== null && until >= PERMANENT_UNTIL, until };
    }),
    points: me.points,
  };
}

export async function buySpark(accountId: string, id: string, at: SparkAt | null, now = Date.now()): Promise<SparkBuyResult> {
  if (!sparkNear(at)) throw new HttpError(403, "SPARK_FAR", SPARK_MSG.far);
  const g = sparkGoodsOf(id);
  const item = itemById(id);
  if (!g || !item?.spark || !item.slot) throw new HttpError(400, "INVALID_INPUT", SPARK_MSG.notSold);
  // 12/17 이름표 테마 = 영구 소장 (부티크와 같은 buyPermanent — 가방에 같은 이용권이 있어도 이미 가진 것으로 본다)
  const store = getStyleStore(getAccounts());
  const r = sparkIsPermanent(id)
    ? await store.buyPermanent(accountId, id, item.slot as CosmeticSlot, g.price, PERMANENT_UNTIL, `shop:${SPARK_COPY.title} ${id}`, now).then((x) => (x === "ticket" ? "owned" : x))
    : await store.buyTerm(accountId, id, item.slot as CosmeticSlot, g.price, BUBBLE_THEME_TERM_MS, `shop:${SPARK_COPY.title} ${id}`, now);
  if (r === "owned") throw new HttpError(409, "ALREADY_OWNED", SPARK_MSG.owned);
  if (r === "insufficient") throw new HttpError(409, "NOT_ENOUGH_POINTS", SPARK_MSG.notEnough);
  const res = await changed(accountId, now);
  return { ...(await sparkStatus(accountId, now)), me: res.me, lookGrant: res.lookGrant, got: sparkGoodsName(id) };
}
