import { handler, json } from "@/lib/http";
import { FoodSellSchema } from "@/lib/cooking/schemas";
import { sellFood } from "@/lib/cooking/service";
import type { FoodSellResponse } from "@/lib/cooking/types";
import { ipHash, requireVisitor } from "@/lib/session";
import { rateLimit } from "@/lib/ratelimit";
import { readBody } from "@/lib/validate";

/** 12/1 요리 팔기 `{ items: { 요리 칸 id: 개수 } }` → 판 만큼 포인트 (포인트 항목 "cook") */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("cook", req, visitorId);
  const { items } = await readBody(req, FoodSellSchema);
  return json<FoodSellResponse>(await sellFood(visitorId, items as Record<string, number>, ipHash(req)));
});
