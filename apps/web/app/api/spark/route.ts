import { z } from "zod";
import { serverNow } from "@/lib/devClock";
import { buySpark, sparkStatus, type SparkBuyResult, type SparkStatus } from "@/lib/sparkShop/service";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const BuySchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{1,32}$/, "물건 이름이 올바르지 않아요."),
  // 반짝 씨에게 말을 건 맵·자리 (없거나 멀면 403 SPARK_FAR — lib/sparkShop/catalog sparkNear)
  at: z.string().max(16).optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
});

/** 12/17 반짝 공방: 판매 목록·값·남은 기간 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("shop", req, visitorId);
  return json<SparkStatus>(await sparkStatus(visitorId, serverNow(visitorId)));
});

/** 사기 `{ id, at, x, y }` (10일 — 다시 사면 연장). 멀면 403 SPARK_FAR, 이미 영구면 409 ALREADY_OWNED, 모자라면 409 NOT_ENOUGH_POINTS */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { id, at, x, y } = await readBody(req, BuySchema);
  await rateLimit("shop", req, visitorId);
  return json<SparkBuyResult>(await buySpark(visitorId, id, at !== undefined && x !== undefined && y !== undefined ? { map: at, x, y } : null, serverNow(visitorId)));
});
