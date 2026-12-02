import { handler, json } from "@/lib/http";
import { rpgView } from "@/lib/rpg/service";
import type { RpgView } from "@/lib/rpg/types";
import { requireVisitor } from "@/lib/session";
import { storyHuntLevel } from "@/lib/storyServer";

/** 내 사냥터 캐릭터 (능력치·장비·스킬·포션) + 지갑 포인트 + 오늘 사냥 포인트/한도 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const view = await rpgView(visitorId);
  // 12/3 이야기 4장: 사냥터 Lv.50이면 시작 (이미 Lv.50인 옛 계정은 다음 사냥터 입장 때 — lib/storyServer)
  await storyHuntLevel(visitorId, view.character.level);
  return json<RpgView>(view);
});
