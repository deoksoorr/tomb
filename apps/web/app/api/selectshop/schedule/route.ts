import { serverNow } from "@/lib/devClock";
import { handler, json } from "@/lib/http";
import { selectSchedule, type SelectSchedule } from "@/lib/selectShop/service";
import { requireVisitor } from "@/lib/session";

/** 11/29 셀렉트숍 다음 출현 일정 (운영자 계정만 — 아니면 403. 게임 안 운영자 창이 부른다) */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  return json<SelectSchedule>(await selectSchedule(visitorId, serverNow(visitorId)));
});
