import { z } from "zod";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { BLESS_BUFFS, type BlessId } from "@/lib/statue/rules";
import { blessNow, type BlessResult } from "@/lib/statue/service";
import { readBody } from "@/lib/validate";

const Body = z.object({ buff: z.enum(BLESS_BUFFS.map((b) => b.id) as [BlessId, ...BlessId[]]) });

/** 12/7 동상 1위 축복 내리기 (지금 1위만 · 서버 전체 쿨타임 4시간 · 지금 접속한 모두에게 30분 — lib/statue/service blessNow) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("statue", req, visitorId);
  const { buff } = await readBody(req, Body);
  return json<BlessResult>(await blessNow(visitorId, buff));
});
