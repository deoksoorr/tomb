import { handler, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { yachtChQuery } from "@/lib/yacht/schemas";
import { myYacht, yachtStoreOf } from "@/lib/yacht/service";
import type { MyYachtResponse } from "@/lib/yacht/types";

/** 12/9 내 요트 + 포인트 + 값표 (방문자별이라 캐시하지 않는다). 12/10 ?ch= 지금 채널의 내 배 기준 (fleet = 내 배 전부). 12/16 ?kind=dinghy = 내 쪽배 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const kind = req.nextUrl.searchParams.get("kind") === "dinghy" ? "dinghy" : undefined;
  return json<MyYachtResponse>(await myYacht(yachtStoreOf(kind), visitorId, yachtChQuery(req.nextUrl.searchParams.get("ch"))));
});
