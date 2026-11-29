import type { MapId } from "@tomb/protocol";

// 11/29 비밀 수레 「지금 상태」 (GET /api/bungeo?view=1 · /api/selectshop?view=1 — 화면이 가끔 묻는다). 타입·숫자만 (화면·서버 공용).
// 일정(다음에 언제·어디)은 절대 싣지 않는다: 지금 열렸는지 · 열린 동안만 맵·자리·닫는 시각 · 지금 띄울 외침 · 다음에 물어볼 때

/** 수레 바닥 가운데 월드 좌표 (붕어빵 수레는 장수 자리가 다른 자리만 vendor) */
export type CartSpotView = { map: MapId; x: number; y: number; vendor?: { dx: number; dy: number } };
export type CartCall = { key: string; text: string };
export type CartView = {
  /** 서버 시각 (화면 시계 맞추기) */
  now: number;
  open: boolean;
  /** 열린 동안만 */
  spot: CartSpotView | null;
  closesAt: number | null;
  /** 붕어빵 수레: 닫힌 동안 바퀴 자국을 남길 지난 회차 자리 (셀렉트숍은 늘 null) */
  last: CartSpotView | null;
  /** 지금 띄울 지나가는 사람 외침 (정각 뒤 CART_CALL_LATE_MS 안 — 같은 key는 한 번만) */
  calls: CartCall[];
  /** 이때 다시 물어본다 (닫힌 동안은 늘 now + CART_CLOSED_POLL_MS — 여는 시각과 상관없다) */
  nextCheck: number;
};

/** 닫힌 동안 다시 묻는 간격 */
export const CART_CLOSED_POLL_MS = 90_000;
/** 열린 동안에도 이만큼마다는 다시 묻는다 (개발 강제 닫기 등) */
export const CART_OPEN_POLL_MS = 5 * 60_000;
/** 외침은 정각 뒤 이만큼 안에 물어본 화면에만 (닫힌 동안 묻는 간격보다 넉넉히) */
export const CART_CALL_LATE_MS = 120_000;

/** 다음에 물어볼 시각 (서버) */
export function cartNextCheck(now: number, closesAt: number | null, nextCallAt: number | null): number {
  if (closesAt == null) return now + CART_CLOSED_POLL_MS;
  return Math.min(closesAt, nextCallAt ?? Infinity, now + CART_OPEN_POLL_MS);
}
