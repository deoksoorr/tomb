import { handler, json } from "@/lib/http";
import { cookState } from "@/lib/cooking/service";
import type { CookState } from "@/lib/cooking/types";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";

/** 12/1 내 요리: 요리 칸·걸린 버프·레시피 도감·만든 수·요리 경험치 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("cook", req, visitorId);
  return json<CookState>(await cookState(visitorId));
});
