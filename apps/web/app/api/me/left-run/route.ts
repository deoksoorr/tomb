import { handler, json } from "@/lib/http";
import { takeLeftNote } from "@/lib/runLeftNote";
import { requireVisitor } from "@/lib/session";

/** 12/7 판 도중 창이 닫혀 「그만둔 판」으로 받은 결과 알림 한 줄을 꺼낸다 (한 번 — 꺼내면 지운다, game/runLeave resumeLeftRun) */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  return json<{ note: string | null }>({ note: await takeLeftNote(visitorId) });
});
