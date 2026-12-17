import { isDinghyArt } from "./yachtArt";

// 12/17 운영자 「먼바다에서 지도 볼 때 쪽배도 표현해 줘야 함」: 먼바다 작은·큰 지도에 넘기는 배 점 (요트·쪽배 모두 — 쪽배는 dg로 작은 점)

/** 이름 없는 배의 이름표 (요트 「요트」 · 쪽배 「쪽배」) */
export const openSeaShipName = (nm: string | undefined, d: string | undefined): string => nm || (isDinghyArt(d) ? "쪽배" : "요트");

export type OpenSeaShipDot = { x: number; y: number; f?: 1 | -1; out?: true; nm?: string; dg?: true };

/** 먼바다에 나간 다른 배들 → 지도 점 (내 배 빼고, 먼바다 밖 빼고, 칸 밖이면 out) */
export function openSeaShipDots(
  boats: readonly { id: string; d?: string; nm: string; pose: { x: number; y: number; f: 1 | -1 } }[],
  mine: string | null,
  inSea: (x: number, y: number) => boolean,
  inWin: (x: number, y: number) => boolean,
): OpenSeaShipDot[] {
  return boats
    .filter((b) => b.id !== mine && inSea(b.pose.x, b.pose.y))
    .map((b) => ({
      x: Math.round(b.pose.x),
      y: Math.round(b.pose.y),
      f: b.pose.f,
      nm: openSeaShipName(b.nm, b.d),
      ...(isDinghyArt(b.d) ? { dg: true as const } : {}),
      ...(inWin(b.pose.x, b.pose.y) ? {} : { out: true as const }),
    }));
}
