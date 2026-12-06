import { z } from "zod";
import { DEEP_ZONE_IDS } from "@/lib/deep/rules";
import { startDeep, type DeepStartResponse } from "@/lib/deep/service";
import { handler, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const Body = z.object({ zone: z.enum(DEEP_ZONE_IDS) });

/** 12/5 달물결 심해 판 시작 `{ zone }` → 서명한 티켓 + 시드 + 보상 판 여부. ★가 모자라면 403, 준비 중인 곳은 400 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { zone } = await readBody(req, Body);
  return json<DeepStartResponse>(await startDeep(visitorId, zone));
});
