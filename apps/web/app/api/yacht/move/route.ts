import { runAfter } from "@/lib/analyticsService";
import { homesNotify } from "@/lib/ban";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { notifyMarina } from "@/lib/yacht/notify";
import { YachtMoveSchema } from "@/lib/yacht/schemas";
import { moveYacht, yachtStoreOf } from "@/lib/yacht/service";
import type { MyYachtResponse } from "@/lib/yacht/types";

/**
 * 12/9 칸 옮기기 `{ from, ch, berth }` (집 이사와 같다): from 채널의 내 배를 같은 채널 안 빈 칸으로만 (12/10 — ch가 from과 다르면 OTHER_CHANNEL 거절). 이전비 = 요트 값의 50%, 7일에 한 번. 요트는 그대로.
 * 그 채널에 알림
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { from, ch, berth, kind } = await readBody(req, YachtMoveSchema);
  await rateLimit("shop", req, visitorId);
  const now = Date.now();
  const r = await moveYacht(yachtStoreOf(kind), visitorId, from, ch, berth, now);
  notifyMarina(ch, now);
  if (r.from.ch !== ch) runAfter(() => homesNotify(r.from.ch, "marina", now));
  return json<MyYachtResponse & { paid: number }>({ ...r.res, paid: r.paid });
});
