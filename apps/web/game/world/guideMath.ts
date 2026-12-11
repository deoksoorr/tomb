// 안내 화살표의 순수 계산 (Phaser 없이 테스트한다)

/** 화면 가장자리 여백 (화면 px) */
export const EDGE = 34;

/** 좌우(x)·위아래(y) 여백 (화면 px) */
export type EdgeMargin = { x: number; y: number };

/** 화면 밖 대상을 가리킬 가장자리 위치와 각도 (순수 계산: 화면 px 기준). inside면 null */
export function edgePoint(sx: number, sy: number, w: number, h: number, margin: number | EdgeMargin = EDGE): { x: number; y: number; angle: number } | null {
  // 12/10 QA: 좌우·위아래 여백을 따로 (이야기 안내는 위아래 HUD 줄만 넓게 — 좌우까지 넓으면 폰에서 화살표가 맵 가운데 쪽 소품 위에 떴다)
  const mx = typeof margin === "number" ? margin : margin.x;
  const my = typeof margin === "number" ? margin : margin.y;
  if (sx >= mx && sx <= w - mx && sy >= my && sy <= h - my) return null;
  const cx = w / 2;
  const cy = h / 2;
  const dx = sx - cx;
  const dy = sy - cy;
  const kx = dx !== 0 ? (cx - mx) / Math.abs(dx) : Infinity;
  const ky = dy !== 0 ? (cy - my) / Math.abs(dy) : Infinity;
  const k = Math.min(kx, ky);
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) };
}

