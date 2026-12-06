import { SEA_DIVE_STOP } from "@tomb/protocol";

// 12/5 달물결 심해 잠수 정류장 자리 (Phaser 없음 — game/sea/seaLayout이 상호작용·충돌로 쓴다). 그림 원점은 stationArt STATION_X0·Y0 (900, 688)
// 발판 SEA_DIVE_STOP (x 920~1000 · y 732~788) · 다리 SEA_DIVE_BRIDGE (x 904~924)

/** 「E 심해로」를 누르는 자리 (잠수 구멍 왼쪽 노란 발 디딤 표시 위) */
export const DIVE_STOP_SPOT = { x: 943, y: 776 } as const;
/**
 * 12/6 「E 심해로」가 닿는 곳 = 정류장 발판 전체 (가장자리 ZONE_PAD 6px 여유 — 다리 끝에서 막 올라선 자리 포함).
 * 예전엔 발 디딤 표시 둘레 반지름 20px만이라 발판 위·오른쪽(잠수종 밑)에서 E를 눌러도 아무 일이 없었다
 */
export const DIVE_STOP_ZONE = { x: SEA_DIVE_STOP.x, y: SEA_DIVE_STOP.y, w: SEA_DIVE_STOP.w, h: SEA_DIVE_STOP.h } as const;
/** 잠수종이 내려오는 자리 (잠수 구멍 가운데) */
export const DIVE_STOP_POOL = { x: 972, y: 764 } as const;

/** 12/5 레이스 게시판 (이번 주 1위 두 명 — 선착장 끝 데크 오른쪽 위, 다리 어귀 옆). 받침 가운데 아래 */
export const DIVE_BOARD = { x: 893, y: 733 } as const;

/** 막는 상자 (문틀 다리 둘 · 잠수 구멍 · 벤치 · 산소통 · 등불 둘). 표지판 기둥은 다리에서 내려서는 자리라 막지 않는다 (그림 앞뒤로만 겹친다) */
export const DIVE_STOP_COLLIDERS: readonly { x: number; y: number; w: number; h: number }[] = [
  { x: 951, y: 776, w: 7, h: 3 },
  { x: 986, y: 776, w: 7, h: 3 },
  { x: 960, y: 758, w: 24, h: 13 },
  { x: 924, y: 775, w: 14, h: 4 },
  { x: 990, y: 780, w: 9, h: 3 },
  { x: 921, y: 780, w: 4, h: 3 },
  { x: SEA_DIVE_STOP.x + SEA_DIVE_STOP.w - 3, y: 770, w: 4, h: 3 },
  // 레이스 게시판 기둥
  { x: DIVE_BOARD.x - 10, y: DIVE_BOARD.y - 3, w: 20, h: 3 },
];
