import { z } from "zod";
import { EG_SLOTS } from "@/lib/deep/engrave";
import { engraveAction, type EngraveResponse } from "@/lib/deep/engraveService";
import { handler, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const slot = z.enum(EG_SLOTS);
const Body = z.discriminatedUnion("type", [
  z.object({ type: z.literal("carve"), slot }),
  z.object({ type: z.literal("pick"), slot, keep: z.enum(["old", "new"]) }),
  z.object({ type: z.literal("up"), slot }),
]);

/**
 * 12/5 슬롯 각인 (사냥 장비창 칸 아래 [슬롯 각인]): 새기기·다시 새기기 진주 40(carve) · 새 결과/이전 것 고르기(pick) · 등급 올리기 인장 1(up — 60·30·10%, 실패하면 인장만).
 * 12/6 효과 바꾸기는 없앴다 (그때 만든 각인은 그대로)
 * 굴림은 서버 (lib/deep/engraveService) — 화면 정보(view)와 결과를 돌려준다
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const action = await readBody(req, Body);
  // 강화처럼 여러 번 이어 누르니 같은 넉넉한 한도
  await rateLimit("rpgSkill", req, visitorId);
  return json<EngraveResponse>(await engraveAction(visitorId, action));
});
