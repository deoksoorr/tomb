import { z } from "zod";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { SIGN_MAPS } from "@/lib/signboard/rules";
import { cancelSign, type SignCancelResult } from "@/lib/signboard/service";
import { readBody } from "@/lib/validate";

const Body = z.object({ map: z.enum(SIGN_MAPS), start: z.number().int().positive() });

/** 12/17 내 전광판 칸 취소 `{ map, start }` — 시작 1시간 전까지, 낸 값의 90%를 돌려받는다 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("signboard", req, visitorId);
  const { map, start } = await readBody(req, Body);
  return json<SignCancelResult>(await cancelSign(visitorId, map, start));
});
