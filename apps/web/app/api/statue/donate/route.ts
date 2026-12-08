import { z } from "zod";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { STATUE_DONATE_MAX, STATUE_UNIT } from "@/lib/statue/rules";
import { donate, type DonateResult } from "@/lib/statue/service";
import { readBody } from "@/lib/validate";

const Body = z.object({ amount: z.number().int().min(STATUE_UNIT).max(STATUE_DONATE_MAX) });

/** 12/7 기부 동상에 포인트 기부 (100P 단위, 돌려받을 수 없다 — 판정은 lib/statue/service donate) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("statue", req, visitorId);
  const { amount } = await readBody(req, Body);
  return json<DonateResult>(await donate(visitorId, amount));
});
