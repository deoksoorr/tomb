import { z } from "zod";
import { handler, json, notFound } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { seaOpen } from "@/lib/sea";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { patrolBoardGrant, yachtBoardGrant } from "@/lib/yacht/board";
import { PATROL_BERTH_N } from "@tomb/protocol";
import { myYacht, yachtStoreOf } from "@/lib/yacht/service";

const BoardSchema = z.object({ ch: z.number().int().min(1).max(100), patrol: z.literal(true).optional(), kind: z.literal("dinghy").optional() });

/** 12/9 요트 타기 증서 `{ ch }` → `{ grant, berth }` (내 요트가 그 채널 마리나에 있을 때만 — 게임이 실시간 서버 yBoard로 보낸다). 12/13 `{ ch, patrol: true }` = 운영자 어업지도단속선 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  if (!seaOpen()) throw notFound();
  const { ch, patrol, kind } = await readBody(req, BoardSchema);
  await rateLimit("shop", req, visitorId);
  // 12/13 운영자 어업지도단속선 (10번 칸 — 운영자 계정만)
  if (patrol) return json<{ grant: string; berth: number }>({ grant: await patrolBoardGrant(visitorId, ch), berth: PATROL_BERTH_N });
  // 12/16 { ch, kind: "dinghy" } = 내 쪽배 타기 (요트와 저장소·칸·배 id가 따로)
  const { yacht } = await myYacht(yachtStoreOf(kind), visitorId, ch, 0);
  const grant = await yachtBoardGrant(visitorId, yacht, ch, Date.now(), kind === "dinghy");
  return json<{ grant: string; berth: number }>({ grant, berth: yacht!.berth });
});
