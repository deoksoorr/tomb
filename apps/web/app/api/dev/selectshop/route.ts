import { z } from "zod";
import { env } from "@/lib/env";
import { handler, HttpError, json } from "@/lib/http";
import { SELECT_SPOTS } from "@/lib/selectShop/schedule";
import { devForcedSpot, setDevForcedSpot } from "@/lib/selectShop/service";
import { readBody } from "@/lib/validate";

const Schema = z.object({ spot: z.string().max(32).nullable() });

/**
 * 개발 전용 (운영 404): 셀렉트숍 수레를 지금 그 자리에 연다 `{ spot: "vRiver" }` · 닫는다 `{ spot: null }` (이 개발 서버 전체).
 * 11/29 화면은 GET /api/selectshop?view=1이 이 자리를 지금 자리로 알려 주어 그대로 그린다 (localStorage는 더 안 본다)
 */
export const POST = handler(async (req) => {
  if (env.isProd()) throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
  const { spot } = await readBody(req, Schema);
  if (spot !== null && !SELECT_SPOTS.some((s) => s.id === spot)) throw new HttpError(400, "INVALID_INPUT", `자리 id: ${SELECT_SPOTS.map((s) => s.id).join(", ")}`);
  setDevForcedSpot(spot);
  return json<{ spot: string | null }>({ spot: devForcedSpot() });
});
