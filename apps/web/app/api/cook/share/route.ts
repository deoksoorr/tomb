import { z } from "zod";
import { COOK_SHARE_ID_RE } from "@tomb/protocol";
import { handler, json } from "@/lib/http";
import { takeShare, type ShareTakeResponse } from "@/lib/cooking/share";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const ShareSchema = z.object({ id: z.string().regex(COOK_SHARE_ID_RE, "모르는 나눔이에요.") });

/**
 * 12/4 모닥불 나눠먹기 받기 `{ id }` → 그 요리의 꾸미기 버프만 붙인다 (lib/cooking/share takeShare — 같은 모닥불 옆·5명·한 번).
 * grant = 받은 뒤 걸린 꾸미기 버프 목록 전체 증서 (grants "cook" — 먹기와 같다, 화면이 실시간 서버로 보낸다)
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  await rateLimit("cook", req, visitorId);
  const { id } = await readBody(req, ShareSchema);
  return json<ShareTakeResponse>(await takeShare(visitorId, id));
});
