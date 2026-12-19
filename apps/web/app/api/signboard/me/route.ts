import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { isSignMap, type SignBoardMe } from "@/lib/signboard/rules";
import { signBoardMe } from "@/lib/signboard/service";

/** 12/17 전광판 창: 그 맵 판 + 내 칸(낸 값·취소 가능) + 내 포인트 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("signboard", req, visitorId);
  const map = req.nextUrl.searchParams.get("map");
  if (!isSignMap(map)) throw new HttpError(400, "BAD_MAP", "없는 전광판이에요.");
  return json<SignBoardMe>(await signBoardMe(visitorId, map), { headers: { "Cache-Control": "private, no-store" } });
});
