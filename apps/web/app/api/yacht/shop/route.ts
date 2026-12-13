import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { getYachtBagStore } from "@/lib/yacht/bag";
import { yachtChQuery } from "@/lib/yacht/schemas";
import { getYachtStore } from "@/lib/yacht/service";
import { YachtShopBuySchema } from "@/lib/yacht/shopSchemas";
import { buyYachtItem, yachtShopStatus, type YachtShopStatus } from "@/lib/yacht/shopService";

/** 12/9 선박용품점: 내 요트 · 요트 보관함 · 포인트 · 지금 파는 것 (방문자별이라 캐시하지 않는다) */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  // 12/13 ?patrol=1 = 운영자 어업지도단속선 갑판 (운영자만)
  const patrol = req.nextUrl.searchParams.get("patrol") === "1";
  return json<YachtShopStatus>(await yachtShopStatus(getYachtStore(), getYachtBagStore(), visitorId, yachtChQuery(req.nextUrl.searchParams.get("ch")), Date.now(), undefined, patrol));
});

/** 12/9 선박용품점에서 사기 `{ itemId }` → 요트 보관함 +1 (요트가 있어야 산다) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ch, itemId } = await readBody(req, YachtShopBuySchema);
  await rateLimit("shop", req, visitorId);
  return json<YachtShopStatus & { got: string }>(await buyYachtItem(getYachtStore(), getYachtBagStore(), visitorId, ch, itemId));
});
