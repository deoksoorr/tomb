import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { statueBoard, type StatueBoard } from "@/lib/statue/service";

/**
 * 12/7 광장 기부 동상 판 (1·2·3위 이름·점수·동상 코디 + 마지막 축복). 모두에게 같은 응답이라 CDN에 잠깐 캐시한다 (브라우저는 no-store).
 * 화면은 실시간 statue 알림의 v를 붙여(?v=) 부른다 → 순위가 바뀌면 새 주소라 바로 새 판, 같은 v는 CDN이 한 번만 서버에 묻는다
 */
export const GET = handler(async (req) => {
  await rateLimit("rank", req);
  return json<StatueBoard>(await statueBoard(), {
    headers: { "Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "s-maxage=30, stale-while-revalidate=120" },
  });
});
