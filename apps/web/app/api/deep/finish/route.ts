import { z } from "zod";
import { finishDeep, verifyDeep, type DeepFinishResponse } from "@/lib/deep/service";
import type { DiveFinishResponse } from "@/lib/deep/dive";
import type { TrenchFinishResponse } from "@/lib/deep/trench";
import type { DeepZoneId } from "@/lib/deep/rules";
import { leftNoteText, leftPart, putLeftNoteSafe } from "@/lib/runLeftNote";
import { handler, json } from "@/lib/http";
import { recordHuntLevel } from "@/lib/huntLevelRank";
import { ipHash, requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";

const Count = z.record(z.string().max(40), z.number().int().min(0).max(100_000)).refine((o) => Object.keys(o).length <= 40);
const Body = z.object({
  ticket: z.string().min(1).max(2000),
  result: z.object({
    floors: z.number().int().min(0).max(3),
    floorMs: z.array(z.number().finite().min(0).max(24 * 3_600_000)).max(3),
    durationMs: z.number().finite().min(0).max(24 * 3_600_000),
    kills: Count,
    died: z.boolean(),
    quit: z.boolean().optional(),
    potionsUsed: z.record(z.string().max(32), z.number().int().min(0).max(9999)).optional(),
    // 12/5 유람선: 연 「성과급 보관실」 층
    vaults: z.array(z.number().int().min(0).max(2)).max(3).optional(),
    idFloors: z.array(z.number().int().min(0).max(2)).max(3).optional(),
    // 12/5 산호 미로: 대왕문어 처치 · 처치 시각 (floors·floorMs는 지킨 거점 수·점령 시각)
    boss: z.boolean().optional(),
    bossMs: z.number().finite().min(0).max(24 * 3_600_000).optional(),
    // 12/5 해구의 결재권자: 보스에게 넣은 피해 · 처치 (floors 0 · floorMs [])
    damage: z.number().finite().min(0).max(1e15).optional(),
    killed: z.boolean().optional(),
    // 12/5 심해 잠수: 도달한 최대 깊이(m) · 20m 통로 통과 시각 · 수면까지 올라옴 · 개발 서버 깊이 건너뛰기 (floors 0 · floorMs [])
    depth: z.number().finite().min(0).max(100_000).optional(),
    gateMs: z.array(z.number().finite().min(0).max(24 * 3_600_000)).max(200).optional(),
    surfaced: z.boolean().optional(),
    devSkip: z.boolean().optional(),
  }),
  // 12/7 판 도중 창이 닫혀(새로고침·뒤로 가기) 보낸 「그만둔 판」 (game/runLeave) — 결과·검증은 판 안 그만두기와 같고, 다음 접속 알림 한 줄만 남긴다
  left: z.boolean().optional(),
});

/** 12/7 창이 닫혀 끝난 판 알림 한 줄 (기존 쓰러짐·그만둠 규칙 그대로 받은 결과) */
function leftNote(zone: DeepZoneId, res: DeepFinishResponse): string {
  const r = res.reward;
  const tail = [leftPart.pearls(r.pearls), leftPart.points(r.points)];
  if (zone === "dive") return leftNoteText("지난 심해 잠수는 창이 닫혀 구조선으로 마무리했어요", ["dive" in res ? leftPart.depth((res as DiveFinishResponse).dive.depth) : null, ...tail]);
  if (zone === "boss") return leftNoteText("지난 해구의 결재권자 판은 창이 닫혀 그때까지 넣은 피해로 마무리했어요", ["trench" in res ? leftPart.damage((res as TrenchFinishResponse).trench.damage) : null, ...tail]);
  if (zone === "maze") return leftNoteText("지난 산호 미로 판은 창이 닫혀 지킨 거점까지 기록했어요", [leftPart.held(r.floors), ...tail]);
  return leftNoteText("지난 유람선 판은 창이 닫혀 깬 층까지 기록했어요", [leftPart.floors(r.floors), ...tail]);
}

/** 12/5 달물결 심해 판 끝 `{ ticket, result }` → 검증(판 시간·층 시간·처치 수) 뒤 진주·포인트·초월 경험치·드롭. 거짓 결과는 422 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ticket, result, left } = await readBody(req, Body);
  const { res, state } = await finishDeep(visitorId, ticket, result, ipHash(req));
  await recordHuntLevel(visitorId, state); // 사냥 레벨 랭킹 (초월 레벨이 오를 수 있다)
  if (left) {
    const t = await verifyDeep(ticket);
    if (t) await putLeftNoteSafe(visitorId, leftNote(t.z, res));
  }
  return json<DeepFinishResponse>(res);
});
