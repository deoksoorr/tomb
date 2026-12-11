import { HttpError } from "../http";
import { getAccounts } from "../store";
import { loadMe } from "../store/accounts";
import type { Me } from "../types";
import { BAG_LEVEL_MAX, bagLevelOf, bagMaxOf, nextBagExpand } from "./catalog";
import { getForageStore } from "./store";

// 12/10 상점 「가방 확장」 (영구, 차례대로만): 500 → 650 → 800 → 950, 값 20,000 · 50,000 · 90,000P (catalog BAG_EXPAND_PRICES).
// 한 종 한도는 없다 (catalog STACK_MAX = 가장 큰 가방). 확인·포인트 빼기·단계 올리기는 저장소에서 한 번에 (forage store buyBag) — 두 번 눌러도 한 번만.
// 포인트 기록 사유 "bag:…" → 경제 통계 spend:bag (store/types spendCategory, 관리자 경제 화면 「가방 확장」)

export type BagShopStatus = {
  level: number;
  /** 지금 가방 한도 */
  max: number;
  maxLevel: number;
  /** 다음에 살 단계 (다 샀으면 null) */
  next: { level: number; price: number; from: number; to: number } | null;
};
export type BagShopBuyResponse = { status: BagShopStatus; me: Me };

export const statusOf = (level: number): BagShopStatus => {
  const lv = bagLevelOf(level);
  return { level: lv, max: bagMaxOf(lv), maxLevel: BAG_LEVEL_MAX, next: nextBagExpand(lv) };
};

export async function bagShopStatus(acct: string): Promise<BagShopStatus> {
  return statusOf(await getForageStore().bagLevel(acct));
}

/** 사기: level = 화면이 본 지금 단계 (그 사이 바뀌었으면 409 — 두 번 눌림·다른 창) */
export async function buyBagExpand(acct: string, level: number, now = Date.now()): Promise<BagShopBuyResponse> {
  const next = nextBagExpand(level);
  if (bagLevelOf(level) !== level) throw new HttpError(400, "INVALID_INPUT", "단계가 올바르지 않아요.");
  if (!next) throw new HttpError(409, "BAG_MAX_LEVEL", `가방이 가장 커요 (${bagMaxOf(BAG_LEVEL_MAX)}).`);
  const r = await getForageStore().buyBag(acct, level, next.price, `bag:가방 확장 ${next.level}단계 (${next.from} → ${next.to})`, now);
  if (!r.ok) {
    if (r.why === "POINTS") throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
    if (r.why === "MAX") throw new HttpError(409, "BAG_MAX_LEVEL", `가방이 가장 커요 (${bagMaxOf(BAG_LEVEL_MAX)}).`);
    throw new HttpError(409, "BAG_LEVEL_CHANGED", `가방이 이미 ${bagMaxOf(r.level)}칸이에요. 다시 확인해 주세요.`);
  }
  return { status: statusOf(r.level), me: await loadMe(getAccounts(), acct, now) };
}
