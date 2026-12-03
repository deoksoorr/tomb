import { ARENA_ARCH, ARENA_BLOCK_BOXES, ARENA_BOARD, ARENA_FENCE, ARENA_GATE, ARENA_YARD, arenaPileFoot } from "@tomb/protocol";
import type { Rect } from "../world/layout";

// 12/3 눈싸움장 (예전 오리 연못 + 범퍼카장 서쪽 1/3) — 순수 데이터 (Phaser 없음 → arenaLayout.test.ts가 겹침·틈·걸어서 닿는지 검사한다).
// 자리 원본은 protocol arena.ts (울타리·입구·아치·게시판·눈벽·둔덕·소품·더미), 그림은 arena/ArenaView + arenaArt<Skin>.ts (판마다).
// 충돌은 layout.staticColliders()에 들어가 걷기 격자·길찾기·새로고침 복원이 모두 같은 상자를 본다.
// 눈벽은 무너져도 충돌은 그대로 둔다 (걷기 격자는 고정 — 무너진 눈 더미 위로는 못 걷는다).
//
//   y=784 ━━━━━━━━━━━━━━━━━━━━[강 건너 오솔길]━━━━━━━━━━━━━━━━━━━━━━━━
//        [나무]   [구경 벤치 bX] [게시판] ┃「눈싸움장」┃ [벤치 bS] [구경 벤치 bP]
//   y=822 ┏━━━━━━━━━━━ 울타리 ━━━━━━━━━┛ 입구 ┗━━━━━━━━━━━ 울타리 ━━━━━━━━━━━┓
//         ┃ 더미      ▭눈벽        ▭눈벽        ▭눈벽      더미 ┃
//         ┃ ⚑ ) 빨강 진지     ▭          더미        ▭    파랑 진지 ( ⚑ ┃
//         ┃ 더미      ▭눈벽        ▭눈벽        ▭눈벽      더미 ┃
//   y=1000┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
//         x=356                                                     x=692

const F = ARENA_FENCE;

/** 울타리 충돌 (가로는 선 위 3px ~ 아래 2px, 세로는 선 양옆 2px). 북쪽은 입구(ARENA_GATE)를 비운다 */
export const ARENA_FENCE_COLLIDERS: readonly Rect[] = [
  { x: F.x0, y: F.y0 - 3, w: ARENA_GATE.x0 - F.x0, h: 5 },
  { x: ARENA_GATE.x1, y: F.y0 - 3, w: F.x1 - ARENA_GATE.x1, h: 5 },
  { x: F.x0, y: F.y1 - 3, w: F.x1 - F.x0, h: 5 },
  { x: F.x0 - 2, y: F.y0, w: 4, h: F.y1 - F.y0 },
  { x: F.x1 - 2, y: F.y0, w: 4, h: F.y1 - F.y0 },
];

/** 울타리 등불 기둥 (네 귀퉁이 + 남쪽 둘 — 그림 자리와 같다). 울타리 선 위에 선다 */
export const ARENA_LAMP_POSTS: readonly { x: number; y: number }[] = [
  { x: F.x0, y: F.y0 },
  { x: F.x1, y: F.y0 },
  { x: F.x0, y: F.y1 },
  { x: F.x1, y: F.y1 },
  { x: 476, y: F.y1 },
  { x: 572, y: F.y1 },
];

/** 울타리 밖 북쪽 마당 (아치 기둥 둘·게시판 다리·등 기둥) */
export const ARENA_OUTER_COLLIDERS: readonly Rect[] = [
  { x: ARENA_ARCH.x - 30, y: ARENA_ARCH.y - 7, w: 6, h: 5 },
  { x: ARENA_ARCH.x + 25, y: ARENA_ARCH.y - 7, w: 6, h: 5 },
  { x: ARENA_BOARD.x - 18, y: ARENA_BOARD.y - 5, w: 36, h: 5 },
  ...ARENA_LAMP_POSTS.map((p) => ({ x: p.x - 3, y: p.y - 4, w: 6, h: 6 })),
];

/** 눈 더미 발 상자 (가운데 둘레 18×5) */
export const pileFoot: (p: { x: number; y: number }) => Rect = arenaPileFoot;

/** 울타리 안 걷기를 막는 것: 눈벽 6 · 진지 둔덕 2 · 탄약 상자·깃발 받침 4 · 눈 더미 5 */
export const ARENA_INNER_COLLIDERS: readonly Rect[] = ARENA_BLOCK_BOXES; // 서버(실시간 arenaWalk)와 같은 상자

/** 눈싸움장 걷기 충돌 전부 (layout.staticColliders) */
export function arenaColliders(): Rect[] {
  return [...ARENA_FENCE_COLLIDERS, ...ARENA_OUTER_COLLIDERS, ...ARENA_INNER_COLLIDERS];
}

/** 울타리 안 (pad만큼 넓혀 본다). 주민·고양이는 들어가지 않고, 흩뿌리는 나무·장식도 두지 않는다 */
export function inArenaPen(x: number, y: number, pad = 0): boolean {
  return x >= F.x0 - pad && x <= F.x1 + pad && y >= F.y0 - pad && y <= F.y1 + pad;
}

/** 눈싸움장 그림 사각형 안 (예전 오리 연못 둑 — 바닥 그림이 덮는 곳) */
export function inArenaYard(x: number, y: number, pad = 0): boolean {
  const Y = ARENA_YARD;
  return x >= Y.x - pad && x <= Y.x + Y.w + pad && y >= Y.y - pad && y <= Y.y + Y.h + pad;
}

/** 울타리 북쪽 구경 마당 (오솔길 아래 ~ 북쪽 울타리, 울타리 서쪽 끝 ~ 동쪽 끝). 구경 벤치·게시판·아치만 두고 흩뿌리는 나무·덤불은 비운다 */
export function inArenaFrontYard(x: number, y: number): boolean {
  return x >= F.x0 - 2 && x <= F.x1 + 2 && y >= ARENA_YARD.y && y < F.y0;
}

/** 미니맵·안내 장소 표시 자리 (울타리 안 가운데) */
export const ARENA_LANDMARK = { x: (F.x0 + F.x1) / 2, y: (F.y0 + F.y1) / 2 } as const;
