import { z } from "zod";
import { env } from "@/lib/env";
import { isSpeciesId, speciesById, STACK_MAX } from "@/lib/forage/catalog";
import { getForageStore } from "@/lib/forage/store";
import { kstDay } from "@/lib/store/accounts";
import { handler, HttpError, json } from "@/lib/http";
import { requireAdmin } from "@/lib/admin";
import { requireVisitor } from "@/lib/session";
import { staffAccountId } from "@/lib/staff";
import { readBody } from "@/lib/validate";
import { forgetTitlesOnBigFish } from "@/lib/titlesServer";

const DevSchema = z.object({
  items: z.record(z.string().max(40).refine(isSpeciesId, "모르는 재료예요."), z.number().int().min(1).max(20)),
  /** 12/1 운영자 QA: "staff" = 운영자 계정 가방에 넣는다 (관리자 키 필요) */
  to: z.literal("staff").optional(),
});

/**
 * 개발 전용 (운영 404): 12/1 요리 QA. 내 채집 가방에 재료(종 id → 개수)를 넣는다 (요리 창에서 모닥불·그릴·집 부엌 요리를 실제로 해 보려고).
 * `to: "staff"`면 관리자 키로 운영자 계정 가방에 넣는다
 */
export const POST = handler(async (req) => {
  if (env.isProd()) throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
  const body = await readBody(req, DevSchema);
  let visitorId: string;
  if (body.to === "staff") {
    await requireAdmin(req);
    const staff = await staffAccountId();
    if (!staff) throw new HttpError(404, "NOT_FOUND", "운영자 계정이 없어요.");
    visitorId = staff;
  } else visitorId = await requireVisitor(req);
  const items = Object.entries(body.items).flatMap(([id, n]) => Array.from({ length: n }, () => ({ id, size: (speciesById(id)?.size?.[0] ?? 1) * 10 })));
  const r = await getForageStore().grant(visitorId, kstDay(Date.now()), "gather", items, STACK_MAX);
  // 12/10 QA: 큰 물고기 칭호 확인용 — 낚시와 같이 칭호 기억을 지운다
  forgetTitlesOnBigFish(visitorId, r);
  return json({ ok: !!r, n: r?.length ?? 0, kept: r?.filter((x) => x.kept).length ?? 0 });
});
