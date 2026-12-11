import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { getYachtBagStore } from "@/lib/yacht/bag";
import { notifyMarina } from "@/lib/yacht/notify";
import { getYachtStore } from "@/lib/yacht/service";
import { YachtFurnDyeResetSchema } from "@/lib/yacht/shopSchemas";
import { resetYachtFurnDye, type YachtShopStatus } from "@/lib/yacht/shopService";

/** 12/9 갑판 가구 천 기본색 되돌리기 `{ u, reset: true }` (150P — 선체 되돌리기와 같다). 칠하기는 염색권 길(/api/dye/*, 대상 "yachtf:{u}") */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ch, u } = await readBody(req, YachtFurnDyeResetSchema);
  await rateLimit("shop", req, visitorId);
  const res = await resetYachtFurnDye(getYachtStore(), getYachtBagStore(), visitorId, ch, u);
  notifyMarina(res.yacht?.ch);
  return json<YachtShopStatus>(res);
});
