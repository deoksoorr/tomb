import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { notifyMarina } from "@/lib/yacht/notify";
import { YachtUpgradeSchema } from "@/lib/yacht/schemas";
import { getYachtStore, upgradeYacht } from "@/lib/yacht/service";
import type { MyYachtResponse } from "@/lib/yacht/types";

/** 12/9 단계 올리기 `{ to }` (바로 다음 단계만 — 2단계 +100,000P · 3단계 +200,000P) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ch, to } = await readBody(req, YachtUpgradeSchema);
  await rateLimit("shop", req, visitorId);
  const res = await upgradeYacht(getYachtStore(), visitorId, ch, to);
  notifyMarina(res.yacht?.ch);
  return json<MyYachtResponse>(res);
});
