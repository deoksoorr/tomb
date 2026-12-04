import { requireAdmin } from "@/lib/admin";
import { arenaAdmin, arenaDevAge, arenaUnrank } from "@/lib/arena/service";
import type { ArenaAdminResponse } from "@/lib/arena/types";
import { env } from "@/lib/env";
import { apiError, handler, json } from "@/lib/http";

/** 12/3 관리자 눈싸움: 최근 7일 같은 두 사람이 3번 넘게 포인트 걸기를 한 기록(많은 순) + 최근 경기 50판 */
export const GET = handler(async (req) => {
  await requireAdmin(req);
  return json<ArenaAdminResponse>(await arenaAdmin());
});

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * { op: "unrank", accountId } → 이번 주 눈싸움 랭킹에서 뺀다 (12/4 점검 계정 — 운영에서도 된다)
 * 개발 전용 (운영·테스트 서버에서는 404): { op: "devAge", accountId, days? } → 그 계정을 가입한 지 days일(기본 4일) 된 것으로 바꾼다
 * (새 시험 계정으로 포인트 걸기 3일 조건을 넘기려고)
 */
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const b = (await req.json().catch(() => null)) as { op?: unknown; accountId?: unknown; days?: unknown } | null;
  if (typeof b?.accountId !== "string" || !ID_RE.test(b.accountId)) return apiError(400, "BAD_REQUEST", "accountId가 필요해요.");
  if (b.op === "unrank") return json({ ok: true, accountId: b.accountId, removed: await arenaUnrank(b.accountId) });
  if (env.isProd()) return apiError(404, "NOT_FOUND", "없는 경로예요.");
  if (b.op !== "devAge") return apiError(400, "BAD_REQUEST", "op: unrank 또는 devAge가 필요해요.");
  const days = typeof b.days === "number" && Number.isFinite(b.days) ? Math.min(3650, Math.max(0, b.days)) : 4;
  return json({ ok: true, accountId: b.accountId, createdAt: await arenaDevAge(b.accountId, days) });
});
