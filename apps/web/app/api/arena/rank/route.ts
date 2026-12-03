import { arenaRank } from "@/lib/arena/service";
import type { ArenaRankResponse } from "@/lib/arena/types";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";

/** 12/3 눈싸움 배틀존 주간 랭킹: 이번 주 승 수 상위 20명 + 내 순위 + 지난주 1~3위 + 주간 보상 (운영자 빠짐, 읽기만) */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("arena", req, visitorId);
  return json<ArenaRankResponse>(await arenaRank(visitorId));
});
