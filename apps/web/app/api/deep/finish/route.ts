import { z } from "zod";
import { finishDeep, type DeepFinishResponse } from "@/lib/deep/service";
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
});

/** 12/5 달물결 심해 판 끝 `{ ticket, result }` → 검증(판 시간·층 시간·처치 수) 뒤 진주·포인트·초월 경험치·드롭. 거짓 결과는 422 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ticket, result } = await readBody(req, Body);
  const { res, state } = await finishDeep(visitorId, ticket, result, ipHash(req));
  await recordHuntLevel(visitorId, state); // 사냥 레벨 랭킹 (초월 레벨이 오를 수 있다)
  return json<DeepFinishResponse>(res);
});
