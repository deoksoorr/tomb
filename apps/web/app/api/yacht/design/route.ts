import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { notifyMarina } from "@/lib/yacht/notify";
import { YachtDesignSchema } from "@/lib/yacht/schemas";
import { changeYachtDesign, yachtStoreOf } from "@/lib/yacht/service";
import type { MyYachtResponse } from "@/lib/yacht/types";

/** 12/9 디자인 바꾸기 `{ design }` (지금 요트 값의 10% — 단계·염색·이름 그대로, 갑판 가구는 보관함으로) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ch, design, kind } = await readBody(req, YachtDesignSchema);
  await rateLimit("shop", req, visitorId);
  const res = await changeYachtDesign(yachtStoreOf(kind), visitorId, ch, design);
  notifyMarina(res.yacht?.ch);
  return json<MyYachtResponse>(res);
});
