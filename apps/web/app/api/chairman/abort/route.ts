import { z } from "zod";
import { abortChair, type ChairAbortResponse } from "@/lib/chairman/service";
import { handler, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { putLeftNoteSafe } from "@/lib/runLeftNote";

const Body = z.object({
  ticket: z.string().min(1).max(1000),
  /** 싸운 시간 (시작 전이면 0 — 0이 아니면 판을 돌려주지 않는다) */
  durationMs: z.number().finite().min(0).max(24 * 3_600_000),
  /** 12/7 브리핑 중 창이 닫혀(새로고침·뒤로 가기) 보낸 나가기 (game/runLeave) — 다음 접속 알림 한 줄 */
  left: z.boolean().optional(),
});

/** 11/22 회장님 독대 시작 전(브리핑) 나가기 `{ ticket, durationMs: 0 }` → 티켓을 버리고, 하루 한 번 유료 판을 돌려준다. 끝났거나 시간이 지난 판은 410 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ticket, durationMs, left } = await readBody(req, Body);
  const res = await abortChair(visitorId, ticket, durationMs);
  if (left && res.refunded) await putLeftNoteSafe(visitorId, "지난 회장님 독대는 시작 전에 창이 닫혀 판을 돌려받았어요");
  return json<ChairAbortResponse>(res);
});
