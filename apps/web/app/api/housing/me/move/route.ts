import { handler, json } from "@/lib/http";
import { homesNotify } from "@/lib/ban";
import { runAfter } from "@/lib/analyticsService";
import { MoveSchema } from "@/lib/housing/schemas";
import { getHouseStore, moveHouse } from "@/lib/housing/service";
import type { MyHouseResponse } from "@/lib/housing/types";
import { notifyHomes } from "@/lib/housing/homesNotify";
import { forgetFriendCard } from "@/lib/friendCard";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

/**
 * 12/9 이사 `{ zone, ch, lot, kind? }`: 내 집을 같은 종류의 빈 자리로 (집 안팎 그대로, 자리만). 값 = 이전비(집값 50%) + 더 비싼 자리면 차액.
 * 새 자리 채널과 옛 자리 채널(다르면) 모두에 집 바뀜 알림
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { zone, ch, lot, kind } = await readBody(req, MoveSchema);
  await rateLimit("shop", req, visitorId);
  const r = await moveHouse(getHouseStore(), visitorId, zone, ch, lot, kind);
  const now = Date.now();
  if (r.from.ch !== ch) runAfter(() => homesNotify(r.from.ch, zone, now));
  forgetFriendCard(visitorId);
  return json<MyHouseResponse & { paid: number }>({ ...notifyHomes(r.house, now), paid: r.paid });
});
