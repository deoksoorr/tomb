import { giftAccountCreatedAt } from "@/lib/gifts";
import { deliverReclaim } from "@/lib/housing/reclaim";
import { getHouseStore } from "@/lib/housing/service";
import { handler, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { getGifts } from "@/lib/store";
import type { GiftListResponse } from "@/lib/types";
import { deliverYachtReclaim } from "@/lib/yacht/reclaim";
import { getYachtStore } from "@/lib/yacht/service";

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
  const gifts = await getGifts().inbox(visitorId, await giftAccountCreatedAt(visitorId, now), now);
  return json<GiftListResponse>({ gifts, unclaimed: gifts.filter((g) => g.claimedAt === null).length, ...(notice || yachtNotice ? { notice: [notice, yachtNotice].filter(Boolean).join(" ") } : {}) });
});
