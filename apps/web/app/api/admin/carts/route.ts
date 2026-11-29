import { requireAdmin } from "@/lib/admin";
import { loadAdminCarts, type AdminCartsResponse } from "@/lib/adminCarts";
import { handler, json } from "@/lib/http";

/** 11/29 관리자 대시보드: 비밀 수레 둘(셀렉트숍·붕어빵 수레) 지금 열렸는지 · 자리 · 다음 출현 (관리자만, 계산만 — Redis 없음) */
export const GET = handler(async (req) => {
  await requireAdmin(req);
  return json<AdminCartsResponse>(loadAdminCarts(), { headers: { "Cache-Control": "no-store" } });
});
