import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { getYachtBagStore } from "@/lib/yacht/bag";
import type { YachtGearSlot } from "@/lib/yacht/gear";
import { notifyMarina } from "@/lib/yacht/notify";
import { getYachtStore } from "@/lib/yacht/service";
import { YachtGearSchema } from "@/lib/yacht/shopSchemas";
import { equipYachtGear, type YachtShopStatus } from "@/lib/yacht/shopService";

/** 12/9 깃발·선체 무늬·이름판·조명·뱃고동·물살 끼우기 `{ slot, itemId }` (itemId null = 기본으로, 무늬는 벗기). 마리나에 바로 보이게 알린다 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ch, slot, itemId } = await readBody(req, YachtGearSchema);
  await rateLimit("shop", req, visitorId);
  const res = await equipYachtGear(getYachtStore(), getYachtBagStore(), visitorId, ch, slot as YachtGearSlot, itemId);
  notifyMarina(res.yacht?.ch);
  return json<YachtShopStatus>(res);
});
