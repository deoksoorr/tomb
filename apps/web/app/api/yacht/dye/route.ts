import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { notifyMarina } from "@/lib/yacht/notify";
import { YachtDyeResetSchema } from "@/lib/yacht/schemas";
import { resetYachtDye, yachtStoreOf } from "@/lib/yacht/service";
import type { MyYachtResponse } from "@/lib/yacht/types";

/**
 * 12/9 요트 염색 `{ part, reset: true }` = 기본색 되돌리기 (150P).
 * 칠하기는 가방의 염색권 그대로 — /api/dye/start·fixed·pick·special에 part "yacht:hull"·"yacht:accent"를 보낸다 (lib/dye/service가 요트 기록에도 남긴다).
 * 12/16 kind "dinghy" = 내 쪽배 (칠하기 대상은 "dinghy:hull"·"dinghy:accent")
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ch, part, kind } = await readBody(req, YachtDyeResetSchema);
  await rateLimit("shop", req, visitorId);
  const res = await resetYachtDye(yachtStoreOf(kind), visitorId, ch, part);
  notifyMarina(res.yacht?.ch);
  return json<MyYachtResponse>(res);
});
