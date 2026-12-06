import { requireAdmin } from "@/lib/admin";
import { deepUnrank } from "@/lib/deep/raceRank";
import { apiError, handler, json } from "@/lib/http";

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * 12/5 관리자 심해 레이스: { op: "unrank", accountId } → 이번 주 「심해 깊이」·「결재권자 피해량」 순위에서 뺀다 (점검 계정 — 운영에서도 된다, 눈싸움 unrank와 같다).
 * 응답 removed = 레이스마다 지웠는지
 */
export const POST = handler(async (req) => {
  await requireAdmin(req);
  const b = (await req.json().catch(() => null)) as { op?: unknown; accountId?: unknown } | null;
  if (typeof b?.accountId !== "string" || !ID_RE.test(b.accountId)) return apiError(400, "BAD_REQUEST", "accountId가 필요해요.");
  if (b.op !== "unrank") return apiError(400, "BAD_REQUEST", "op: unrank가 필요해요.");
  return json({ ok: true, accountId: b.accountId, removed: await deepUnrank(b.accountId) });
});
