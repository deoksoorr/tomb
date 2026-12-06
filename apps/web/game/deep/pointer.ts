import type * as Phaser from "phaser";

// 12/6 심해 「갈 곳」 화살표 (산호 미로 CoralRun.drawPointer와 같은 그림 — 유람선 밸브·내려가는 문에 쓴다).
//  - 내 둘레에 작은 화살표 (가까우면 숨김)
//  - 갈 곳이 화면 밖이면 화면 가장자리에 큰 화살표 (깜빡 — 화면 가운데에서 갈 곳 쪽)

type Pt = { x: number; y: number };

export type PointerOpt = {
  /** 화살표 색 (금빛 0xffe070) */
  color?: number;
  /** 화면 밖이면 가장자리 화살표 */
  edge?: boolean;
  /** 이만큼 가까우면 숨김 (월드 px) */
  near?: number;
  /** 내 둘레 화살표 크기 */
  size?: number;
  /** 가장자리 화살표만 (내 둘레 화살표 없이 — 잠수 공기 방울) */
  edgeOnly?: boolean;
  /** 가장자리 화살표 크기 배수 (1 = 산호 미로 대왕문어와 같은 크기) */
  edgeSize?: number;
};

/**
 * (cx, cy)에 (ux, uy) 쪽을 가리키는 화살촉 ➤ (끝 · 날개 둘 · 오목한 꼬리).
 * 산호 미로의 정삼각형 세모는 작으면 어느 쪽인지 헷갈려(유람선 2차 캡처 — 왼쪽 아래를 가리키는데 ▲로 보였다) 길쭉한 촉으로
 */
function tri(g: Phaser.GameObjects.Graphics, col: number, cx: number, cy: number, ux: number, uy: number, s: number, a: number): void {
  const px = -uy;
  const py = ux;
  const pts = [
    { x: cx + ux * s, y: cy + uy * s },
    { x: cx - ux * s * 0.65 + px * s * 0.7, y: cy - uy * s * 0.65 + py * s * 0.7 },
    { x: cx - ux * s * 0.2, y: cy - uy * s * 0.2 },
    { x: cx - ux * s * 0.65 - px * s * 0.7, y: cy - uy * s * 0.65 - py * s * 0.7 },
  ];
  g.fillStyle(col, a);
  g.fillPoints(pts, true);
  g.lineStyle(1, 0x141218, a);
  g.strokePoints(pts, true);
}

export function drawPointer(g: Phaser.GameObjects.Graphics, cam: Phaser.Cameras.Scene2D.Camera, now: number, p: Pt, to: Pt, o: PointerOpt = {}): void {
  const dx = to.x - p.x;
  const dy = to.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < (o.near ?? 70)) return;
  const col = o.color ?? 0xffe070;
  const r = 22 + Math.sin(now / 170) * 1.5;
  if (!o.edgeOnly) tri(g, col, p.x + (dx / d) * r, p.y - 6 + (dy / d) * r * 0.85, dx / d, dy / d, o.size ?? 6, 0.95);
  if (!o.edge) return;
  const v = cam.worldView;
  const z = cam.zoom || 1;
  // 화면 가장자리 여백 (화면 px → 월드): 위 HUD·아래 스킬 칸·오른쪽 계기·폰 단추 뒤로 숨지 않게
  //  (2차 캡처 1920×930: 오른쪽 아래를 가리키는 화살표가 [자동] 단추 밑에 깔렸다)
  const [mt, mr, mb, ml] = (cam.width <= 560 ? [120, 24, 270, 24] : cam.height <= 520 ? [64, 150, 120, 40] : [70, 110, 96, 40]).map((n) => n / z);
  const L = v.x + ml;
  const R = v.right - mr;
  const T = v.y + mt;
  const B = v.bottom - mb;
  if (to.x > L && to.x < R && to.y > T && to.y < B) return;
  const cx = (L + R) / 2;
  const cy = (T + B) / 2;
  const el = Math.hypot(to.x - cx, to.y - cy) || 1;
  const vx = (to.x - cx) / el;
  const vy = (to.y - cy) / el;
  const tx = vx > 0 ? (R - cx) / vx : vx < 0 ? (L - cx) / vx : Infinity;
  const ty = vy > 0 ? (B - cy) / vy : vy < 0 ? (T - cy) / vy : Infinity;
  const t = Math.min(tx, ty);
  tri(g, col, cx + vx * t, cy + vy * t, vx, vy, (10 / z) * 2.2 * (o.edgeSize ?? 1), 0.75 + 0.25 * Math.sin(now / 120));
}
