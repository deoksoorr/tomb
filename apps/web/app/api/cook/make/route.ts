import { storyTick } from "@/lib/storyServer";
import { handler, json } from "@/lib/http";
import { CookSchema } from "@/lib/cooking/schemas";
import { cook } from "@/lib/cooking/service";
import type { CookResponse } from "@/lib/cooking/types";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

/** 12/1 요리하기 `{ items: 종 id[], where, recipe?, n? }` → 서버가 굴린 결과 (성공·대성공·탄 요리). 재료는 채집 가방에서 한 번에 빠진다 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("cook", req, visitorId);
  // 12/1 요리하기만 따로 1분 20번 (여러 번 만들기 한 번 = 10번까지 — 화면은 한 번에 3초 연출)
  await rateLimit("cookMake", req, visitorId);
  const { items, where, recipe, n } = await readBody(req, CookSchema);
  const res = await cook(visitorId, items, where, recipe, Date.now(), undefined, n ?? 1);
  // 12/3 이야기 3장: 모닥불 요리 1개 · 바베큐 그릴 요리도 「바베큐」로 (3장 중일 때만 — lib/story)
  if (where === "bonfire" || where === "grill") await storyTick(visitorId, where === "bonfire" ? "cook" : "bbq");
  return json<CookResponse>(res);
});
