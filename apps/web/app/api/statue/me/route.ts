import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { statueMe, type StatueMe } from "@/lib/statue/service";

/** 12/7 기부 동상: 내 순위·점수·1위인지(축복 내리기)·내게 걸린 축복 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("statue", req, visitorId);
  return json<StatueMe>(await statueMe(visitorId), { headers: { "Cache-Control": "private, no-store" } });
});
