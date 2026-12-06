import { deepStatus, type DeepStatusResponse } from "@/lib/deep/service";
import { handler, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";

/** 12/5 달물결 심해 행선지 창: 내 ★·진주·인장·행선지마다 남은 보상 판·잠금 (캐릭터 읽기 1번) */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  return json<DeepStatusResponse>(await deepStatus(visitorId));
});
