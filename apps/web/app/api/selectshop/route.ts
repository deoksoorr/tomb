import { z } from "zod";
import { serverNow } from "@/lib/devClock";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { buySelect, selectStatus, selectViewNow, type SelectBuyResult, type SelectStatus } from "@/lib/selectShop/service";
import type { CartView } from "@/lib/carts/view";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const BuySchema = z.object({
  id: z.string().regex(/^[a-z0-9_]{1,32}$/, "물건 이름이 올바르지 않아요."),
  // 수레에 말을 건 맵·자리 (없거나 멀면 403 SELECT_FAR — lib/selectShop/schedule selectNear)
  map: z.string().max(16).optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
});

/**
 * 11/29 비밀 수레 「밤의 셀렉트숍」: 열려 있는지 · (열린 동안에만) 판매 목록·값·가진 것. 일정은 싣지 않는다.
 * `?view=1` = 화면이 수레를 세울 지금 상태만 (열린 동안만 맵·자리·닫는 시각 · 지금 띄울 외침 · 다음에 물어볼 때 — lib/carts/view). 저장소는 안 읽는다
 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  if (req.nextUrl.searchParams.get("view") === "1") {
    await rateLimit("cartView", req, visitorId);
    return json<CartView>(selectViewNow(serverNow(visitorId)));
  }
  await rateLimit("shop", req, visitorId);
  return json<SelectStatus>(await selectStatus(visitorId, serverNow(visitorId)));
});

/** 사기 `{ id, map, x, y }`. 닫혀 있으면 409 SELECT_CLOSED, 수레에서 멀면 403 SELECT_FAR, 이미 가졌으면 409 ALREADY_OWNED, 모자라면 409 NOT_ENOUGH_POINTS */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { id, map, x, y } = await readBody(req, BuySchema);
  await rateLimit("shop", req, visitorId);
  return json<SelectBuyResult>(await buySelect(visitorId, id, map !== undefined && x !== undefined && y !== undefined ? { map, x, y } : null, serverNow(visitorId)));
});
