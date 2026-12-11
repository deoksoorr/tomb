import { FOOD_STACK_MAX, FOOD_TOTAL_MAX } from "@/lib/cooking/catalog";
import { bagMaxOf } from "@/lib/forage/catalog";
import { getForageStore } from "@/lib/forage/store";
import { giftAccountCreatedAt } from "@/lib/gifts";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { getAccounts, getGifts } from "@/lib/store";
import { loadMe } from "@/lib/store/accounts";
import type { GiftClaimResponse, GiftEntry } from "@/lib/types";

const gone = () => new HttpError(404, "NOT_FOUND", "선물을 찾을 수 없어요. 보관 기간(30일)이 지났을 수 있어요.");

/** 받기: 한 번만 (원자적). 포인트는 지갑 상한까지, 아이템은 가방으로 */
export const POST = handler<{ id: string }>(async (req, { id }) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("gift", req, visitorId);
  const now = Date.now();
  const r = await getGifts().claim(visitorId, id, await giftAccountCreatedAt(visitorId, now), now);
  if (!r.ok && r.reason === "gone") throw gone();
  // 12/2 재료·요리 선물: 자리가 모자라면 받지 않는다 (선물함에 그대로 — 비우고 다시 받기)
  // 12/10 한 종 한도는 없앴다 — 가방 한도(상점 가방 확장)만
  if (!r.ok && r.reason === "bag") {
    const max = bagMaxOf(await getForageStore().bagLevel(visitorId));
    throw new HttpError(409, "BAG_FULL", `채집 가방에 자리가 모자라요. (모두 ${max.toLocaleString("ko-KR")}개까지) 가방을 조금 비우고 다시 받아 주세요. 상점에서 가방을 넓힐 수도 있어요.`);
  }
  if (!r.ok && r.reason === "food") throw new HttpError(409, "FOOD_FULL", `요리 칸에 자리가 모자라요. (한 종류 ${FOOD_STACK_MAX}개, 모두 ${FOOD_TOTAL_MAX}개까지) 요리를 조금 먹거나 팔고 다시 받아 주세요.`);
  if (!r.ok) throw new HttpError(409, "ALREADY", "이미 받았거나 지운 선물이에요.");
  const { gift } = r;
  const entry: GiftEntry = {
    id: gift.id,
    from: gift.from,
    note: gift.note,
    points: gift.points,
    items: gift.items,
    createdAt: gift.createdAt,
    expiresAt: gift.expiresAt,
    claimedAt: now,
  };
  return json<GiftClaimResponse>({ gift: entry, me: await loadMe(getAccounts(), visitorId, now), points: r.points });
});

/** 지우기 (안 받은 선물을 지우면 버려진다) */
export const DELETE = handler<{ id: string }>(async (req, { id }) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("gift", req, visitorId);
  const now = Date.now();
  if (!(await getGifts().remove(visitorId, id, await giftAccountCreatedAt(visitorId, now), now))) throw gone();
  return json({ ok: true });
});
