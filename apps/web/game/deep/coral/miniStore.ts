import type { CoralMaze } from "./coralMap";

// 12/6 산호 미로 작은 지도 자료 (판 ↔ 오버레이 — 같은 화면 안이라 매번 실어 보내지 않고 여기서 함께 본다).
// 미로 모양은 판 시드로 만든 그대로, seen은 가 본 칸(1 = 밝혀짐 — CoralArena가 내 둘레를 밝힌다).
export const coralMini: { maze: CoralMaze | null; seen: Uint8Array | null } = { maze: null, seen: null };
