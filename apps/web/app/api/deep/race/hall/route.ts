import { deepRaceHall, type DeepHallResponse } from "@/lib/deep/raceRank";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

/** 12/5 심해 레이스 명예의 전당: 지난 주들 레이스별 1위 (2관왕은 한 줄) + 지난주 깊이 1위 기록(칭호 이름). 누구에게나 같다 → CDN 30초 */
export const GET = handler(async (req) => {
  await rateLimit("rank", req);
  return json<DeepHallResponse>(await deepRaceHall(), { headers: { "Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "s-maxage=30, stale-while-revalidate=300" } });
});
