import type { BoutiqueMap } from "./items";

// 12/12 하이엔드 코디 부티크 상인·부스 자리 (서버·클라이언트·테스트 공통 — 순수 숫자).
// 운영자 「부티크는 누구한테 사야 하나? NPC 있어야 하는 거 아냐」 → 맵마다 전용 상인 + 작은 부스.
//  - 바닷가 「마리나 부티크」: 마리나 입구 광장 동쪽 끝 (다리로 들어오면 바로 보이는 자리 — 두 건물 앞은 비워 둔다는 광장 규칙 그대로)
//  - 캠핑장 「트레일 부티크」: 윤슬 낚시터 아래 바베큐 그릴 오른쪽 풀밭 (12/12 운영자 「너무 아래에 있다, 윤슬 낚시터 아래로」 — 처음엔 관리소 맞은편 길 아래)
// 부스 그림은 web game/sprites/boutiqueBooth (폭 70 · 데크 앞 끝 = 발바닥 y), 상인·말 걸기는 web game/world/BoutiqueView, 판매 판정은 web lib/boutique.

type Rect = { x: number; y: number; w: number; h: number };
export type BoutiqueBoothSpot = {
  map: BoutiqueMap;
  /** 부스 발바닥 가운데 (데크 앞 끝) */
  x: number;
  y: number;
  /** 상인이 서는 자리 (발바닥) · 평소 보는 쪽 */
  merchant: { x: number; y: number; facing: "down" | "left" | "right" | "up" };
};
export const BOUTIQUE_BOOTHS: Readonly<Record<BoutiqueMap, BoutiqueBoothSpot>> = {
  sea: { map: "sea", x: 392, y: 828, merchant: { x: 346, y: 836, facing: "down" } },
  camp: { map: "camp", x: 1196, y: 542, merchant: { x: 1146, y: 538, facing: "down" } },
};
/** 부스 데크 반 폭 (그림 폭 70 — 데크 양 끝 2칸 안) · 막는 깊이 (데크 앞 끝에서 위로) */
export const BOUTIQUE_BOOTH_HALF = 32;
export const BOUTIQUE_BOOTH_DEPTH = 14;
/** 상인에게 말 걸기 반지름 (캠핑장 NPC와 같다 — 발 아래 10px 가운데) */
export const BOUTIQUE_MERCHANT_R = 26;

/** 부스·상인 발밑 충돌 (부스 앞은 비워서 상인 옆을 지나간다) */
export function boutiqueBoothColliders(map: BoutiqueMap): Rect[] {
  const b = BOUTIQUE_BOOTHS[map];
  const m = b.merchant;
  return [
    { x: b.x - BOUTIQUE_BOOTH_HALF, y: b.y - BOUTIQUE_BOOTH_DEPTH, w: BOUTIQUE_BOOTH_HALF * 2, h: BOUTIQUE_BOOTH_DEPTH },
    { x: m.x - 6, y: m.y - 5, w: 12, h: 5 },
  ];
}
