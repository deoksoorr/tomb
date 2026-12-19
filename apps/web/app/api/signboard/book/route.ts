import { z } from "zod";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { SIGN_MAPS } from "@/lib/signboard/rules";
import { bookSign, type SignBookResult } from "@/lib/signboard/service";
import { readBody } from "@/lib/validate";

const Body = z.object({ map: z.enum(SIGN_MAPS), start: z.number().int().positive(), text: z.string().max(200) });

/** 12/17 전광판 칸 잡기 `{ map, start, text }` (값·한도·겹침·문구 검사는 lib/signboard/service bookSign) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("signboard", req, visitorId);
  const { map, start, text } = await readBody(req, Body);
  return json<SignBookResult>(await bookSign(visitorId, { map, start, text }));
});
