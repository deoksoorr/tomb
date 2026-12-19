import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { isSignMap, type SignBoard } from "@/lib/signboard/rules";
import { signBoard } from "@/lib/signboard/service";

/**
 * 12/17 맵 전광판 판 `?map=village|sea|camp`: 지금 칸부터 12칸(2시간씩) 안의 잡힌 칸 (문구·산 사람 이름).
 * 모든 채널·모든 사람에게 같은 응답이라 CDN에 잠깐 캐시한다 (브라우저는 no-store) — 화면은 1분마다·정시마다 다시 묻는다 (lib/signboard/client)
 */
export const GET = handler(async (req) => {
  await rateLimit("rank", req);
  const map = req.nextUrl.searchParams.get("map");
  if (!isSignMap(map)) throw new HttpError(400, "BAD_MAP", "없는 전광판이에요.");
  return json<SignBoard>(await signBoard(map), {
    headers: { "Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "s-maxage=15, stale-while-revalidate=30" },
  });
});
