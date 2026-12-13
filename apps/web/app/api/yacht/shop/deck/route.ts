import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { getYachtBagStore } from "@/lib/yacht/bag";
import { notifyMarina } from "@/lib/yacht/notify";
import { getYachtStore } from "@/lib/yacht/service";
import { YachtDeckSchema } from "@/lib/yacht/shopSchemas";
import { saveYachtDeckChecked, type YachtShopStatus } from "@/lib/yacht/shopService";

/** 12/9 갑판 가구 배치 저장 `{ deck, base? }` — 칸(낚시 자리·키·통로 금지)·겹침·상한·보관함 검사 뒤 저장, 마리나에 알린다 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ch, deck, base, patrol } = await readBody(req, YachtDeckSchema);
  await rateLimit("shop", req, visitorId);
  const res = await saveYachtDeckChecked(getYachtStore(), getYachtBagStore(), visitorId, ch, deck, base, Date.now(), patrol === true);
  notifyMarina(res.yacht?.ch);
  return json<YachtShopStatus>(res);
});
