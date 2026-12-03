import { handler, json } from "@/lib/http";
import { deliverOrder } from "@/lib/cooking/orderService";
import { OrderSchema } from "@/lib/cooking/schemas";
import type { OrderResponse } from "@/lib/cooking/types";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash, requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

/** 12/3 오늘의 주문 내기 `{ idx }` → 요리 칸에서 그 요리 하나를 빼고 1.5배 포인트 (포인트 항목 "cook"). 오늘 주문 목록은 GET /api/cook의 orders */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("cook", req, visitorId);
  const { idx } = await readBody(req, OrderSchema);
  return json<OrderResponse>(await deliverOrder(visitorId, idx, ipHash(req)));
});
