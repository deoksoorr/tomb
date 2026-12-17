import { deliverGiftQueues, giftQueuesLeft } from "@/lib/giftDeliver";
import { giftAccountCreatedAt } from "@/lib/gifts";
import { deliverReclaim } from "@/lib/housing/reclaim";
import { getHouseStore } from "@/lib/housing/service";
import { handler, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { getGifts } from "@/lib/store";
import type { GiftListResponse } from "@/lib/types";
import { deliverYachtReclaim } from "@/lib/yacht/reclaim";
import { getDinghyStore, getYachtStore } from "@/lib/yacht/service";

/**
 * 11번 내 선물함 (최신 먼저, 지운 것·보관 기간이 지난 것 제외). unclaimed = 아직 안 받은 수 (빨간 점).
 * 오래 비워 정리한 내 집이 있으면 먼저 낸 포인트를 선물로 넣고 notice로 한 번 알린다 (lib/housing/reclaim.ts)
 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const now = Date.now();
  const notice = await deliverReclaim(getHouseStore(), visitorId, now).catch((e: unknown) => {
    console.error("[gifts] 집 정리 환불 보내기 실패", e);
    return null;
  });
  // 12/9 7일 비워 칸에서 뺀 요트 값도 같은 길로 (선물 + 한 번 알림)
  const yachtNotice = await deliverYachtReclaim(getYachtStore(), visitorId, now).catch((e: unknown) => {
    console.error("[gifts] 요트 정리 환불 보내기 실패", e);
    return null;
  });
  // 12/16 쪽배도 같은 길 (쪽배 저장소의 정리 기록)
  const dinghyNotice = await deliverYachtReclaim(getDinghyStore(), visitorId, now).catch((e: unknown) => {
    console.error("[gifts] 쪽배 정리 환불 보내기 실패", e);
    return null;
  });
  // 12/12 받은 선물 중 자리가 없어 대기 칸에 남은 집 가구·사냥 물건이 있으면 다시 넣어 본다 (없으면 HLEN 둘만)
  const left = await giftQueuesLeft(visitorId).catch(() => null);
  if (left && (left.house || left.rpg)) await deliverGiftQueues(visitorId, left);
  const gifts = await getGifts().inbox(visitorId, await giftAccountCreatedAt(visitorId, now), now);
  return json<GiftListResponse>({ gifts, unclaimed: gifts.filter((g) => g.claimedAt === null).length, ...(notice || yachtNotice || dinghyNotice ? { notice: [notice, yachtNotice, dinghyNotice].filter(Boolean).join(" ") } : {}) });
});
