import { z } from "zod";
import { env } from "@/lib/env";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { getAccounts } from "@/lib/store";
import { loadMe, lookGrant, lookOf } from "@/lib/store/accounts";
import { getChamp } from "@/lib/store/champ";
import type { WearResponse } from "@/lib/types";
import { readBody } from "@/lib/validate";
import { isStaff } from "@/lib/staff";

const AuraSchema = z.object({ on: z.boolean() });

/**
 * 31번 운영자 "운영자 오라 보이기" 켜기·끄기 `{ on }` (기본 켜짐). 운영자만 (아니면 409 NOT_STAFF).
 * 12/5 레이스 1위 오라는 아이템(꾸미기 [레이스 오라] 칸)이 되어 여기서 끄지 않는다 — 칸에서 벗고 낀다.
 * 응답의 착용 증서를 게임이 실시간 서버로 보내 다른 사람 화면의 오라도 바로 바뀐다
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { on } = await readBody(req, AuraSchema);
  await rateLimit("shop", req, visitorId);
  const now = Date.now();
  if (!(await isStaff(visitorId))) throw new HttpError(409, "NOT_STAFF", "레이스 오라는 꾸미기 [레이스 오라] 칸에서 벗거나 낄 수 있어요.");
  await getChamp().setAuraOff(visitorId, !on);
  const me = await loadMe(getAccounts(), visitorId, now);
  return json<WearResponse>({ me, lookGrant: await lookGrant(env.joinSecret(), visitorId, lookOf(me), now, me) });
});
