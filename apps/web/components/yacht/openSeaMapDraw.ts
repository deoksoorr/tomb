import { OPEN_SEA, type OpenSeaLand } from "@tomb/protocol";

// 12/10 먼바다 지도 그리기 (작은 지도 OpenSeaMini · 큰 지도 OpenSeaBig이 같이 쓴다 — 같은 색·같은 표시).
// 지도 칸 좌표로 그린다 (to = 월드 → 지도 칸). s = 표시 크기 배율 (작은 지도 1, 큰 지도는 화면 px에 맞춰 — 폰에서 작아지지 않게)

type To = (x: number, y: number) => { x: number; y: number };

/** 등대곶 큰 등대 (월드 — game/sea/yacht/openSeaLandArt 등대곶 feats light 자리, 테스트가 맞춰 본다) */
export const OPEN_SEA_BIG_LIGHT = { x: OPEN_SEA.x0 + 5400, y: OPEN_SEA.y0 + 1145 } as const;

/** 먼바다 바다 색 */
export const OPEN_SEA_WATER = "#1f4f82";

/** 잔물결 (월드 자리에 붙은 줄 — 배를 따라 흐르는 것처럼). step = 월드 간격 */
export function drawRipples(ctx: CanvasRenderingContext2D, win: { x: number; y: number; w: number; h: number }, to: To, step = 160): void {
  ctx.fillStyle = "rgba(160, 205, 240, 0.22)";
  const sx = Math.floor(win.x / step) * step;
  const sy = Math.floor(win.y / step) * step;
  for (let y = sy; y < win.y + win.h; y += step)
    for (let x = sx; x < win.x + win.w; x += step) {
      const p = to(x + ((y / step) % 2 ? step / 2 : 0), y);
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 1);
    }
}

/** 큰 땅 하나 (해안선 모양 — 절벽 면 색 위에 윗면 풀색을 솟은 높이만큼 올려 남쪽 절벽이 띠로 보이게 · 둘레 흰 물거품) */
export function drawLand(ctx: CanvasRenderingContext2D, l: OpenSeaLand, to: To, foam = 1.4): void {
  const path = (lift: number) => {
    ctx.beginPath();
    l.pts.forEach(([x, y], i) => {
      const p = to(x, y - lift);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
  };
  path(0);
  ctx.strokeStyle = "rgba(236, 248, 252, 0.75)";
  ctx.lineWidth = foam;
  ctx.stroke();
  ctx.fillStyle = l.id === "east" ? "#a8705c" : "#9c917e";
  ctx.fill();
  path(l.lift * 0.8);
  ctx.fillStyle = "#6f9e5e";
  ctx.fill();
}

/** 섬 하나 (갈래마다 작은 표시 — 등대섬은 빨강·하양 등대, 난파선은 갈색 돛대, 바위섬은 회갈색 기둥, 야자 무인도는 모래 + 야자). x·y = 지도 칸 */
export function drawIsland(ctx: CanvasRenderingContext2D, px: number, py: number, v: number, s = 1): void {
  const x = Math.round(px);
  const y = Math.round(py);
  const r = (dx: number, dy: number, w: number, h: number) => ctx.fillRect(x + dx * s, y + dy * s, w * s, h * s);
  if (v === 5) {
    ctx.fillStyle = "#9aa8b4";
    r(-4, -1, 8, 2);
    ctx.fillStyle = "#6fae5c";
    r(-3, -2, 6, 1);
    lighthouse(ctx, x, y, s);
  } else if (v === 6) {
    ctx.fillStyle = "#8f7856";
    r(-4, -2, 8, 2);
    r(-1, -6, 1, 4);
    ctx.fillStyle = "#e2d6bc";
    r(-3, -5, 2, 2);
  } else if (v === 4) {
    ctx.fillStyle = "#b5ab9a";
    r(-2, -5, 3, 5);
    r(1, -3, 2, 3);
    ctx.fillStyle = "#86ad6a";
    r(-2, -6, 3, 1);
  } else if (v === 3) {
    ctx.fillStyle = "#f1dcbc";
    r(-4, -2, 8, 3);
    ctx.fillStyle = "#8b6142";
    r(-1, -5, 1, 3);
    ctx.fillStyle = "#6cad69";
    r(-3, -6, 5, 1);
  } else {
    ctx.fillStyle = "#e6d9a8";
    r(-4, -2, 8, 3);
    ctx.fillStyle = "#6fae5c";
    r(-2, -3, 4, 2);
  }
}

/** 빨강·하양 등대 (등대섬 · 등대곶 큰 등대) — 밑동 x·y (지도 칸) */
export function lighthouse(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1, edge = false): void {
  const r = (dx: number, dy: number, w: number, h: number) => ctx.fillRect(x + dx * s, y + dy * s, w * s, h * s);
  if (edge) {
    ctx.fillStyle = "rgba(20, 34, 58, 0.85)";
    r(-1, -8, 4, 8);
  }
  ctx.fillStyle = "#f6f2ea";
  r(0, -6, 2, 5);
  ctx.fillStyle = "#e0685a";
  r(0, -4, 2, 1);
  ctx.fillStyle = "#ffe9a0";
  r(0, -7, 2, 1);
}

/** 다른 배 = 산호색 배 모양 점 (내 배 흰 화살과 다른 색). out = 칸 밖 (가장자리에 흐리게, 방향 없이) */
export function drawShip(ctx: CanvasRenderingContext2D, px: number, py: number, f: number, out: boolean, s = 1, dg = false): void {
  if (dg) return drawDinghy(ctx, px, py, out, s);
  const x = Math.round(px);
  const y = Math.round(py);
  const r = (dx: number, dy: number, w: number, h: number) => ctx.fillRect(x + dx * s, y + dy * s, w * s, h * s);
  ctx.fillStyle = "#14223a";
  r(-4, -2, 9, 5);
  ctx.fillStyle = out ? "rgba(255, 138, 101, 0.75)" : "#ff8a65";
  r(-3, -1, 7, 3);
  if (!out) r(f > 0 ? 4 : -5, 0, 1, 1);
}

/** 12/17 다른 쪽배 = 작은 둥근 점 (요트 산호색 길쭉한 점보다 작고, 연한 하늘색 — 한눈에 구분) */
export function drawDinghy(ctx: CanvasRenderingContext2D, x: number, y: number, out: boolean, s = 1): void {
  ctx.beginPath();
  ctx.arc(x, y, 2.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = "#14223a";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 1.7 * s, 0, Math.PI * 2);
  ctx.fillStyle = out ? "rgba(140, 220, 255, 0.7)" : "#8cdcff";
  ctx.fill();
}

/** 어군 = 금빛 점 (큰 어군은 크게 + 밝은 테) */
export function drawSchool(ctx: CanvasRenderingContext2D, x: number, y: number, big: boolean, out: boolean, s = 1): void {
  const r = (big ? 3.2 : 2.2) * s;
  ctx.beginPath();
  ctx.arc(x, y, r + s, 0, Math.PI * 2);
  ctx.fillStyle = big ? "rgba(255, 236, 150, 0.9)" : "rgba(20, 30, 40, 0.6)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = big ? "#ffc83a" : out ? "rgba(255, 214, 110, 0.7)" : "#ffd66e";
  ctx.fill();
}

/** 내 배 = 흰 화살 (가는 쪽 f) */
export function drawMyBoat(ctx: CanvasRenderingContext2D, x: number, y: number, f: number, s = 1): void {
  ctx.beginPath();
  ctx.moveTo(x + 4 * f * s, y);
  ctx.lineTo(x - 3 * f * s, y - 3 * s);
  ctx.lineTo(x - 3 * f * s, y + 3 * s);
  ctx.closePath();
  ctx.lineWidth = 2 * s;
  ctx.strokeStyle = "#14223a";
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}

/** 큰 땅 이름표 자리 (월드): 먼바다 안으로 자른 해안선 다각형의 무게중심 — 가장자리에 붙은 벼랑도 보이는 땅 가운데에 */
export function landLabelSpot(l: OpenSeaLand): { x: number; y: number } {
  const x0 = OPEN_SEA.x0;
  const y0 = OPEN_SEA.y0;
  const x1 = x0 + OPEN_SEA.w;
  const y1 = y0 + OPEN_SEA.h;
  const pts = l.pts.map(([x, y]) => [Math.min(x1, Math.max(x0, x)), Math.min(y1, Math.max(y0, y - l.lift * 0.8))] as const);
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const c = ax * by - bx * ay;
    a += c;
    cx += (ax + bx) * c;
    cy += (ay + by) * c;
  }
  if (Math.abs(a) < 1e-6) return { x: pts[0][0], y: pts[0][1] };
  return { x: cx / (3 * a), y: cy / (3 * a) };
}
