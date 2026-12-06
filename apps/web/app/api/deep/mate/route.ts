import { z } from "zod";
import { mateDex, recolorMate, type MateDexResponse, type MateRecolorResponse } from "@/lib/deep/mateService";
import { MATE_SPECIES } from "@/lib/deep/mates";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const Body = z.object({ species: z.enum(MATE_SPECIES), color: z.number().int().min(1).max(3) });

/** 12/5 도감 [동료 물고기] 탭: 가진 종·색·끼운 색·비늘 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  return json<MateDexResponse>(await mateDex(visitorId));
});

/** 비늘 10개로 그 종의 새 색 열기 `{ species, color }` → 바로 끼운다 (착용 증서 같이) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { species, color } = await readBody(req, Body);
  await rateLimit("shop", req, visitorId);
  return json<MateRecolorResponse>(await recolorMate(visitorId, species, color));
});
