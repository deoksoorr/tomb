import { ITEMS, PERMANENT_UNTIL, SELECT_WAVE2_IDS } from "@tomb/protocol";
import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { handler, HttpError, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { getStaffStore } from "@/lib/staff";
import { getAccounts } from "@/lib/store";
import { forgetTitles } from "@/lib/titlesServer";

/**
 * 개발 전용 (운영 404): 11/28 비밀 수레 「밤의 셀렉트숍」 1차 코디 열두 점을 내 계정에 영구로 넣는다 (판매처는 아직 없음 — 운영자가 로컬에서 입어 보기용).
 * 브라우저에서 로그인한 채 /api/dev/select-gear 를 열면 된다 (GET). 가방 [꾸미기]에 들어가고, 한 벌을 다 입으면 칭호 「런웨이 모델」·「파우더 데이」가 열린다.
 * 11/29 2차(호텔 라운지 · 요트 클럽 · 페르시안)도 같이 — ?wave=1 / ?wave=2 로 한쪽만. 2차는 수레 판매가 닫혀 있어도 여기서는 받는다 (개발 전용)
 */
async function give(req: NextRequest) {
  if (env.isProd()) throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
  const visitorId = await requireVisitor(req);
  // 11/29 ?wave=1 = 1차만 · ?wave=2 = 2차만(수레 판매가 닫혀 있어도 로컬에서 입어 보기) · 없으면 모두
  const wave = req.nextUrl.searchParams.get("wave");
  const pick = (id: string) => (wave === "1" ? !SELECT_WAVE2_IDS.includes(id) : wave === "2" ? SELECT_WAVE2_IDS.includes(id) : true);
  const items = ITEMS.filter((i) => i.select && i.slot && pick(i.id)).map((i) => ({ itemId: i.id, slot: i.slot! }));
  await getStaffStore().grant(getAccounts(), visitorId, items, PERMANENT_UNTIL);
  forgetTitles(visitorId);
  return json({ ok: true, granted: items.map((i) => i.itemId), next: "가방 [꾸미기]에서 입어 보세요. 한 벌을 다 입으면 칭호가 열려요." });
}
export const GET = handler(give);
export const POST = handler(give);
