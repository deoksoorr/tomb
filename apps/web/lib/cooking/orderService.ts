import { WALLET_MAX } from "../economy";
import { HttpError } from "../http";
import { earnTerms } from "../pointEvent";
import { earnPointsOnly, getAccounts } from "../store";
import { kstDay, loadMe } from "../store/accounts";
import { earnBoost } from "../store/pointEvent";
import { foodName } from "./catalog";
import { todaysOrders } from "./orders";
import { cookState, cookStore } from "./service";
import type { CookStore } from "./store";
import type { OrderResponse } from "./types";
import { josa } from "./view";

// 12/3 요리 2차 「오늘의 주문」 내기 (서버): 그날 주문 하나에 그 요리 하나 → 기본 판매가 × 1.5 포인트 (포인트 항목 "cook" — 요리 팔기와 같은 적립).
// 위치는 보지 않는다 (요리 팔기·수집 의뢰 납품과 같은 이유 — 화면은 의뢰 게시판에서만 단추를 보인다).
// 요리 빼기와 「낸 것」 적기는 한 번에 (저장소 deliverOrder), 지갑이 가득 찼으면 내기 전에 막는다.

export async function deliverOrder(acct: string, idx: number, ipHash: string, now = Date.now(), store: CookStore = cookStore()): Promise<OrderResponse> {
  const day = kstDay(now);
  const order = todaysOrders(day).find((o) => o.idx === idx);
  if (!order) throw new HttpError(400, "INVALID_INPUT", "그런 주문은 없어요.");
  const [acc, boost] = await Promise.all([getAccounts().get(acct, day, now), earnBoost(now)]);
  const terms = earnTerms(boost, "cook");
  // 요리 팔기와 같은 지갑 검사 (받을 포인트가 지갑 여유보다 크면 요리를 빼지 않는다)
  if (order.reward * terms.m100 > Math.max(0, WALLET_MAX - acc.points) * 100) throw new HttpError(409, "WALLET_FULL", "지갑이 가득 차서 주문을 받을 수 없어요.");
  const r = await store.deliverOrder(acct, day, idx, order.recipe);
  if (r === "done") throw new HttpError(409, "ORDER_DONE", "오늘 이미 낸 주문이에요.");
  if (r === "none") throw new HttpError(409, "NO_FOOD", `요리 칸에 「${foodName(order.recipe)}」${josa(foodName(order.recipe), "이", "가")} 없어요.`);
  const paid = await earnPointsOnly(acct, "cook", order.reward, ipHash, boost);
  const [state, me] = await Promise.all([cookState(acct, now, store), loadMe(getAccounts(), acct)]);
  return { idx, food: order.recipe, earned: paid.earned, state, me };
}
