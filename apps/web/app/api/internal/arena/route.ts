import { INTERNAL_SIG_HEADER, verifyInternal, type ArenaResultReply, type ArenaStartResult } from "@tomb/protocol";
import { arenaResult, arenaStart } from "@/lib/arena/service";
import { env } from "@/lib/env";
import { apiError, handler, json } from "@/lib/http";

/**
 * 12/3 눈싸움 배틀존: 실시간 서버(채널 DO)가 경기 시작 직전(arenaStart — 포인트 걸기면 두 사람 포인트를 맡긴다)과
 * 경기 끝(arenaResult — 참가 보상·걸기 정산·기록·랭킹·칭호, 같은 판은 한 번만)을 보낸다.
 * 본문 서명(JOIN_SECRET)이 맞을 때만 — 틀리면 경로가 없는 것처럼 404 (손님 화면은 결과를 보낼 수 없다)
 */
export const POST = handler(async (req) => {
  const sig = req.headers.get(INTERNAL_SIG_HEADER);
  const r = sig ? await verifyInternal(env.joinSecret(), await req.text(), sig) : null;
  if (!r || (r.op !== "arenaStart" && r.op !== "arenaResult")) return apiError(404, "NOT_FOUND", "없는 경로예요.");
  const headers = { "cache-control": "no-store" };
  if (r.op === "arenaStart") return json<ArenaStartResult>(await arenaStart(r), { headers });
  return json<ArenaResultReply>(await arenaResult(r), { headers });
});
