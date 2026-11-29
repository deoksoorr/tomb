import { z } from "zod";
import { serverNow } from "@/lib/devClock";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { buyBungeo, bungeoStatus, type BungeoBuyResult, type BungeoStatus } from "@/lib/bungeo/service";
import { bungeoView } from "@/lib/bungeo/schedule";
import type { CartView } from "@/lib/carts/view";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const BuySchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{1,32}$/, "물건 이름이 올바르지 않아요."),
  // 11/23 수레에 말을 건 맵·자리 (없거나 멀면 403 BUNGEO_FAR — lib/bungeo/schedule bungeoNear)
  map: z.string().max(16).optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
});

/**
 * 11/22 골목 붕어빵 수레: 열려 있는지 · (열린 밤에만) 판매 목록·값·가진 것. 일정은 싣지 않는다.
 * 11/29 `?view=1` = 화면이 수레를 세울 지금 상태만 (열린 동안만 맵·자리·닫는 시각 · 지금 띄울 외침 · 다음에 물어볼 때 — lib/carts/view). 저장소는 안 읽는다
 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  if (req.nextUrl.searchParams.get("view") === "1") {
    await rateLimit("cartView", req, visitorId);
    return json<CartView>(bungeoView(serverNow(visitorId)));
  }
  await rateLimit("shop", req, visitorId);
  return json<BungeoStatus>(await bungeoStatus(visitorId, serverNow(visitorId)));
});

/** 사기 `{ id, map, x, y }`. 닫힌 시간이면 409 BUNGEO_CLOSED, 수레에서 멀면(다른 맵·64px 밖) 403 BUNGEO_FAR, 이미 가졌으면 409 ALREADY_OWNED, 모자라면 409 NOT_ENOUGH_POINTS */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { id, map, x, y } = await readBody(req, BuySchema);
  await rateLimit("shop", req, visitorId);
  return json<BungeoBuyResult>(await buyBungeo(visitorId, id, map !== undefined && x !== undefined && y !== undefined ? { map, x, y } : null, serverNow(visitorId)));
});
