import { bagShopStatus, buyBagExpand, type BagShopBuyResponse, type BagShopStatus } from "@/lib/forage/bagShop";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { BagExpandSchema, readBody } from "@/lib/validate";

/** 12/10 상점 「가방 확장」: 지금 단계·한도·다음 단계 값 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  return json<BagShopStatus>(await bagShopStatus(visitorId));
});

/** 사기 `{ level }` (화면이 본 지금 단계 — 그 사이 바뀌었으면 409 BAG_LEVEL_CHANGED). 포인트·단계는 한 번에 (두 번 눌러도 한 번만) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { level } = await readBody(req, BagExpandSchema);
  await rateLimit("shop", req, visitorId);
  return json<BagShopBuyResponse>(await buyBagExpand(visitorId, level));
});
