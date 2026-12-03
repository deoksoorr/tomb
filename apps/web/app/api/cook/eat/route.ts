import { nanoid } from "nanoid";
import { GRANT_TTL_SEC, signGrant } from "@tomb/protocol";
import { env } from "@/lib/env";
import { handler, json } from "@/lib/http";
import { cookFxOf } from "@/lib/cooking/fx";
import { EatSchema } from "@/lib/cooking/schemas";
import { eat } from "@/lib/cooking/service";
import { offerShare } from "@/lib/cooking/share";
import type { EatResponse } from "@/lib/cooking/types";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

/**
 * 12/1 먹기 `{ food }` → 요리 하나를 빼고 버프를 붙인다 (꾸미기 칸마다 하나·최대 4, 기능 최대 2).
 * grant = 먹은 뒤 걸린 꾸미기 버프 목록 전체 증서 (grants "cook", 60초) — 화면이 실시간 서버로 보내 같은 맵 사람에게도 보이게 한다
 * 12/4 share = 모닥불 옆에서 먹었으면 나눔 증서 (grants "share" — lib/cooking/share). 나눔이 실패해도 먹기는 그대로
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("cook", req, visitorId);
  const { food } = await readBody(req, EatSchema);
  const r = await eat(visitorId, food);
  const now = Date.now();
  const grant = await signGrant(env.joinSecret(), { kind: "cook", visitorId, ck: cookFxOf(r.state.buffs, now), nonce: nanoid(12), exp: Math.floor(now / 1000) + GRANT_TTL_SEC });
  const share = await offerShare(visitorId, food, now).catch((e) => {
    console.error("[cook] 나눔 만들기 실패", e);
    return null;
  });
  return json<EatResponse>({ ...r, grant, ...(share ? { share } : {}) });
});
