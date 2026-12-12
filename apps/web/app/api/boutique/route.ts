import { z } from "zod";
import { serverNow } from "@/lib/devClock";
import { BOUTIQUE_MAPS, isBoutiqueMap } from "@/lib/boutique/catalog";
import { boutiqueStatus, buyBoutique, type BoutiqueBuyResult, type BoutiqueStatus } from "@/lib/boutique/service";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const BuySchema = z.object({
  map: z.enum(BOUTIQUE_MAPS as unknown as [string, ...string[]]),
  id: z.string().regex(/^[a-z0-9_]{1,32}$/, "물건 이름이 올바르지 않아요."),
  // 상인에게 말을 건 맵·자리 (없거나 멀면 403 BOUTIQUE_FAR — lib/boutique/catalog boutiqueNear)
  at: z.string().max(16).optional(),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
});

/** 12/12 하이엔드 코디 부티크 `?map=sea|camp`: 판매 목록·값·가진 것 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const map = req.nextUrl.searchParams.get("map");
  if (!isBoutiqueMap(map)) throw new HttpError(400, "INVALID_INPUT", "가게가 올바르지 않아요.");
  await rateLimit("shop", req, visitorId);
  return json<BoutiqueStatus>(await boutiqueStatus(visitorId, map, serverNow(visitorId)));
});

/** 사기 `{ map, id, at, x, y }`. 상인에게서 멀면 403 BOUTIQUE_FAR, 이미 가졌으면 409 ALREADY_OWNED, 모자라면 409 NOT_ENOUGH_POINTS */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { map, id, at, x, y } = await readBody(req, BuySchema);
  if (!isBoutiqueMap(map)) throw new HttpError(400, "INVALID_INPUT", "가게가 올바르지 않아요.");
  await rateLimit("shop", req, visitorId);
  return json<BoutiqueBuyResult>(await buyBoutique(visitorId, map, id, at !== undefined && x !== undefined && y !== undefined ? { map: at, x, y } : null, serverNow(visitorId)));
});
