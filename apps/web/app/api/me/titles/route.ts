import { isTitleId } from "@tomb/protocol";
import { z } from "zod";
import { env } from "@/lib/env";
import { handler, HttpError, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { requireVisitor } from "@/lib/session";
import { getAccounts } from "@/lib/store";
import { lookGrant, lookOf, loadMe } from "@/lib/store/accounts";
import { forgetTitles, titleHolderCounts, titleStatus } from "@/lib/titlesServer";
import type { TitlesResponse, WearResponse } from "@/lib/types";
import { readBody } from "@/lib/validate";

/**
 * 칭호 끼우기 `{ id, slot? }` (id = null이면 빼기). 12/9 칭호 두 칸: slot "perk" = 능력 칭호(효과만), "look" = 보이는 칭호(머리 위·이름 옆).
 * slot이 없으면 두 칸 모두 (예전 화면 — 칭호 하나가 능력도 보이기도 하던 때와 같게)
 */
const TitleSetSchema = z.object({
  id: z
    .string()
    .refine((s) => isTitleId(s), "모르는 칭호예요.")
    .nullable(),
  slot: z.enum(["perk", "look"]).optional(),
});

/**
 * GET: 얻은 칭호 id·지금 낀 칭호 + 알림 상태 (fresh = 새로 알릴 칭호, unseen = 가방에서 안 본 칭호, first = 처음 확인 — lib/titlesServer).
 * 목록·이름·얻는 방법은 화면이 lib/titles에서. 화면은 입장·도감 등록·1위 지급·집 저장 뒤 등에 이걸 보고 새 칭호 알림 창을 띄운다
 */
export const GET = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  // 계정 전체(loadMe)는 읽지 않는다: 단 칭호도 칭호 기억(lib/titlesServer — 계정마다 몇 분)에서 (Redis 명령 절약)
  const now = Date.now();
  // 12/5 희귀 칭호 가진 사람 수 (모든 계정이 같이 쓰는 45초 기억 — 읽기에 실패하면 빼고 보낸다)
  const [st, holders] = await Promise.all([titleStatus(visitorId, now), titleHolderCounts(now).catch(() => undefined)]);
  return json<TitlesResponse>({ ...st, ...(holders ? { holders } : {}) }, { headers: { "Cache-Control": "private, no-store" } });
});

/**
 * POST: 칭호 하나 끼우기·빼기 + 착용 증서 (보이는 칭호면 머리 위 칭호가 같은 방 사람들에게도 바로 바뀐다).
 * 얻은 칭호만 낄 수 있다 (도감·주간 1위·집 점수 — lib/titlesServer). 빼기는 언제나 된다
 */
export const POST = handler(async (req) => {
  const visitorId = await requireVisitor(req);
  const { id, slot } = await readBody(req, TitleSetSchema);
  await rateLimit("shop", req, visitorId);
  const now = Date.now();
  // titleStatus가 능력 칭호 칸이 없는 옛 계정의 칸을 먼저 채운다 (보이는 칭호만 바꿔도 능력 칭호는 예전 칭호로 남게)
  //  빼기도 먼저 확인한다 (옛 계정이 보이는 칭호만 빼면 능력 칭호까지 비지 않게)
  const { earned } = await titleStatus(visitorId, now);
  if (id && !earned.includes(id)) throw new HttpError(403, "TITLE_LOCKED", "아직 얻지 못한 칭호예요.");
  const accounts = getAccounts();
  await Promise.all([slot !== "perk" ? accounts.setTitle(visitorId, id) : undefined, slot !== "look" ? accounts.setPerkTitle(visitorId, id) : undefined]);
  forgetTitles(visitorId);
  const me = await loadMe(accounts, visitorId, now);
  return json<WearResponse>({ me, lookGrant: await lookGrant(env.joinSecret(), visitorId, lookOf(me), now, me) });
});
