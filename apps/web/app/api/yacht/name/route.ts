import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { notifyMarina } from "@/lib/yacht/notify";
import { YachtNameSchema } from "@/lib/yacht/schemas";
import { renameYacht, yachtStoreOf } from "@/lib/yacht/service";
import type { MyYachtResponse } from "@/lib/yacht/types";

/** 12/9 배 이름 `{ name }` (무료, 10자, 닉네임과 같은 금칙어. 빈 이름 = 단계 이름) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ch, name, kind } = await readBody(req, YachtNameSchema);
  await rateLimit("shop", req, visitorId);
  const { res, renamed } = await renameYacht(yachtStoreOf(kind), visitorId, ch, name);
  if (renamed) notifyMarina(res.yacht?.ch);
  return json<MyYachtResponse>(res);
});
