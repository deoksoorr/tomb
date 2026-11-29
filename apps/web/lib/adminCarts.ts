import "server-only";
import { bungeoOpen, bungeoUpcoming } from "./bungeo/schedule";
import { gameDay } from "./gameDay";
import { selectUpcoming } from "./selectShop/schedule";
import { selectCurrentSlot } from "./selectShop/service";

// 11/29 관리자 대시보드 「셀렉트숍」·「붕어빵 수레」 카드 (GET /api/admin/carts — 관리자만). 지금 열려 있는지 · 어디 · 언제까지 · 다음 출현.
// 일정은 게임 날짜 씨앗으로 계산만 한다 (Redis 없음). 셀렉트숍은 개발 강제 열기도 지금 회차로 보인다

export type AdminCartSlot = { day: string; opensAt: number; closesAt: number; map: string; spot: string };
export type AdminCartView = { open: AdminCartSlot | null; next: AdminCartSlot | null };
export type AdminCartsResponse = { now: number; select: AdminCartView; bungeo: AdminCartView };

export function loadAdminCarts(now = Date.now()): AdminCartsResponse {
  const cur = selectCurrentSlot(now);
  const selOpen: AdminCartSlot | null = cur ? { day: cur.day, opensAt: cur.opensAt, closesAt: cur.closesAt, map: cur.spot.map, spot: cur.spot.name } : null;
  const selNext = selectUpcoming(now, 3).find((s) => s.opensAt > now && s.day !== cur?.day) ?? null;
  const bunUp = bungeoUpcoming(now, 3);
  const bunOpenDay = bungeoOpen(now) ? gameDay(now) : null;
  const bunOpen = bunOpenDay ? (bunUp.find((s) => s.day === bunOpenDay) ?? null) : null;
  const bunNext = bunUp.find((s) => s.opensAt > now) ?? null;
  const row = (s: { day: string; opensAt: number; closesAt: number; map: string; spot: string }): AdminCartSlot => ({ day: s.day, opensAt: s.opensAt, closesAt: s.closesAt, map: s.map, spot: s.spot });
  return {
    now,
    select: { open: selOpen, next: selNext ? row({ ...selNext, map: selNext.spot.map, spot: selNext.spot.name }) : null },
    bungeo: { open: bunOpen ? row(bunOpen) : null, next: bunNext ? row(bunNext) : null },
  };
}
