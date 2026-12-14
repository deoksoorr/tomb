import { DIR, isYachtSeatId, type FishingSpot } from "@tomb/protocol";

// 12/14 움직이는 낚시 자리(요트 갑판) — 찌 자리는 늘 「지금 자리 + 보는 쪽 × 던진 거리」로 계산한다.
// 낚싯대를 처음 그릴 때 받은 자리를 그대로 들고 있어서, 닻 내린 배가 다른 배에 박혀 밀리거나 돌면
// 찌·줄·낚싯대가 옛 물 위 자리에 남던 것 (2026-12-14 실서버 v105 신고). 매 프레임 배의 지금 자리로 옮겨 담는다.

const STEP: Record<number, [number, number]> = { [DIR.down]: [0, 1], [DIR.up]: [0, -1], [DIR.left]: [-1, 0], [DIR.right]: [1, 0] };

/** 찌가 떨어지는 기본 거리 (요트 갑판 자리는 spot.cast — 선체 밖 물까지) */
export const CAST_DIST = 24;

/** 보는 쪽 한 칸 (x, y) */
export const castStep = (facing: number): [number, number] => STEP[facing] ?? [0, 1];

/** 그 자리에서 던진 찌가 떨어지는 물 위 자리 (pull = 감아 들인 몫 0..1) */
export function castHome(spot: FishingSpot, pull = 0): { x: number; y: number } {
  const [dx, dy] = castStep(spot.facing);
  const dist = (spot.cast ?? CAST_DIST) * (1 - pull);
  return { x: spot.x + dx * dist, y: spot.y + dy * dist - (dy === 0 ? 2 : 0) };
}

/**
 * 요트 갑판 자리면 지금 배 자리표의 같은 자리(발 자리·보는 쪽·던진 거리)를 spot에 옮겨 담는다 (배 기준 상대 자리 그대로).
 * 지금 자리 목록에 없으면(닻을 올려 자리가 사라짐 등) 마지막 자리 그대로. 바뀌었으면 true
 */
export function followLiveSpot(spot: FishingSpot, live: readonly FishingSpot[]): boolean {
  if (!isYachtSeatId(spot.id)) return false;
  const now = live.find((s) => s.id === spot.id);
  if (!now) return false;
  if (now.x === spot.x && now.y === spot.y && now.facing === spot.facing && now.cast === spot.cast) return false;
  spot.x = now.x;
  spot.y = now.y;
  spot.facing = now.facing;
  if (now.cast !== undefined) spot.cast = now.cast;
  else delete spot.cast;
  return true;
}
