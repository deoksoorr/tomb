import { arenaMe } from "@/lib/arena/service";
import type { ArenaMeResponse } from "@/lib/arena/types";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";

/** 12/3 눈싸움 배틀존 내 기록: 누적 승·패·무, 오늘 남은 보상, 포인트 걸기 가능 여부·오늘 건 합, 지금 포인트, 이번 주 승·순위, 다음 칭호 (읽기만) */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("arena", req, visitorId);
  return json<ArenaMeResponse>(await arenaMe(visitorId));
});
