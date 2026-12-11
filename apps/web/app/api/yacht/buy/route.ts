import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { notifyMarina } from "@/lib/yacht/notify";
import { YachtBuySchema } from "@/lib/yacht/schemas";
import { buyYacht, getYachtStore } from "@/lib/yacht/service";
import type { MyYachtResponse } from "@/lib/yacht/types";

/** 12/9 요트 분양 `{ ch, berth, design, name? }`: 50,000P로 ch 채널 마리나의 빈 칸에 1단계 요트 (12/10 채널마다 한 척 — 다른 채널에 내 배가 있으면 500,000P, 같은 칸 동시 분양은 하나만) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const body = await readBody(req, YachtBuySchema);
  await rateLimit("shop", req, visitorId);
  const res = await buyYacht(getYachtStore(), visitorId, body);
  notifyMarina(res.yacht?.ch);
  return json<MyYachtResponse>(res, { status: 201 });
});
