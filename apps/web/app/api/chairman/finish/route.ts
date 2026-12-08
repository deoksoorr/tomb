import { storyTick } from "@/lib/storyServer";
import { z } from "zod";
import { finishChair, type ChairFinishResponse } from "@/lib/chairman/service";
import { handler, json } from "@/lib/http";
import { requireVisitor } from "@/lib/session";
import { readBody } from "@/lib/validate";
import { leftNoteText, leftPart, putLeftNoteSafe } from "@/lib/runLeftNote";

const Body = z.object({
  ticket: z.string().min(1).max(1000),
  damage: z.number().finite().min(0).max(1e16),
  durationMs: z.number().finite().min(0).max(24 * 3_600_000),
  /** 11/21 개발 서버 무적(시험) 판 → 연습 판 (운영에서는 서비스가 무시) */
  god: z.boolean().optional(),
  /** 12/7 판 도중 창이 닫혀(새로고침·뒤로 가기) 보낸 판 (game/runLeave) — 판 안 그만두기(그 자리에서 쓰러짐)와 같고, 다음 접속 알림 한 줄만 남긴다 */
  left: z.boolean().optional(),
});

/** 11/20 회장님 독대 끝 `{ ticket, damage, durationMs }` → 기록·포인트(지갑 전용). 판 시간·피해 상한을 넘으면 422 (기록·포인트 없이 티켓만 쓴다) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { ticket, damage, durationMs, god, left } = await readBody(req, Body);
  const res = await finishChair(visitorId, ticket, damage, durationMs, Date.now(), { god });
  if (left) await putLeftNoteSafe(visitorId, leftNoteText("지난 회장님 독대는 창이 닫혀 그때까지 넣은 피해로 기록했어요", [leftPart.damage(res.damage), leftPart.points(res.points)]));
  // 12/3 이야기 4장: 퇴근 도장 5개을 모은 뒤 독대 한 판 (이기든 지든 끝까지 — lib/story)
  await storyTick(visitorId, "boss");
  return json<ChairFinishResponse>(res);
});
