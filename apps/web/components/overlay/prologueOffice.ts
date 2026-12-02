import { PRO_THEME_COLORS, type ProTheme } from "@/lib/prologue";

// 12/2 프롤로그 장면 1: 새벽 3시 야근 사무실 (논리 해상도 W×H 픽셀 그림, 화면에서 S배로 키운다).
// 시안 page.js drawOffice 그대로 (창밖은 테마를 따른다: 눈 / 맑은 밤 먼지).

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

const P = {
  wall: "#1d2138",
  wall2: "#22273f",
  wallLn: "#171a2d",
  base: "#101120",
  floor: "#141526",
  floorLn: "#1a1c31",
  frame: "#2d3352",
  frameHi: "#3b4266",
  glass: "#0d1730",
  city: "#0a1124",
  cityWin: "#2d3b66",
  deskTop: "#4b3a31",
  deskEdge: "#3a2c25",
  deskFront: "#2c211d",
  deskLeg: "#1f1714",
  bez: "#191a22",
  ol: "#0b0b11",
  scr: "#c9dcff",
  scrLn: "#8ea4c8",
  stand: "#2a2b34",
  mug: "#c9c1ae",
  mugD: "#8f887a",
  cof: "#3a2418",
  ch: "#2a2c39",
  chHi: "#3a3d4f",
  chD: "#1d1e29",
  chPost: "#4f5462",
  chBase: "#1b1c25",
  paper: "#d7d2c5",
  paperD: "#a9a496",
  note: "#e6cf62",
  hair: "#121218",
  shirt: "#2c3348",
  clk: "#0f0f17",
  clkD: "#07070b",
  led: "#ff6650",
};
const DIG: Record<number, string> = { 0: "111101101101111", 1: "010110010010111", 3: "111001111001111" };
const flakes = Array.from({ length: 34 }, (_, i) => ({ x: (i * 53) % 97, y: (i * 37) % 89, sp: 4 + (i % 5) * 1.6, ph: i * 1.7 }));

/** 화면 배율·논리 크기 (PC 6배, 폰 4배) */
export function officeSize(vw: number, vh: number, pc: boolean): { S: number; W: number; H: number } {
  const S = pc ? 6 : 4;
  return { S, W: Math.ceil(vw / S), H: Math.ceil(vh / S) };
}

export function drawOffice(ox: CanvasRenderingContext2D, W: number, H: number, t: number, pc: boolean, theme: ProTheme, reduced: boolean): void {
  const R = (x: number, y: number, w: number, h: number, c: string) => {
    ox.fillStyle = c;
    ox.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const digit = (d: number, x: number, y: number, c: string) => {
    const m = DIG[d];
    for (let i = 0; i < 15; i++) if (m[i] === "1") R(x + (i % 3), y + Math.floor(i / 3), 1, 1, c);
  };
  const L = pc
    ? { floorY: Math.round(H * 0.68), win: [Math.round(W / 2 - 92), 12, 44, 40], clk: [Math.round(W / 2 + 46), 18], deskX: Math.round(W / 2 - 38), deskW: 76 }
    : { floorY: Math.round(H * 0.62), win: [Math.round(W / 2 - 42), 30, 40, 54], clk: [Math.round(W / 2 + 8), 36], deskX: Math.round(W / 2 - 33), deskW: 66 };
  const deskTopY = L.floorY - 20;
  const cx = Math.round(W / 2);
  const fall = PRO_THEME_COLORS[theme].fall;
  const tm = reduced ? 0 : t; // 움직임 줄이기: 창밖·김은 멈춘 그림

  ox.clearRect(0, 0, W, H);
  R(0, 0, W, L.floorY, P.wall);
  for (let x = 4; x < W; x += 24) {
    R(x, 0, 1, L.floorY - 6, P.wallLn);
    R(x + 1, 0, 11, L.floorY - 6, P.wall2);
  }
  R(0, L.floorY - 5, W, 5, P.base);
  R(0, L.floorY - 5, W, 1, "#26294a");
  R(0, L.floorY, W, H - L.floorY, P.floor);
  for (let y = L.floorY + 6, k = 0; y < H; y += 8 + k * 2, k++) R(0, y, W, 1, P.floorLn);
  // 창 (밖: 빌딩 · 눈 또는 맑은 밤)
  const [wx, wy, ww, wh] = L.win;
  R(wx - 2, wy - 2, ww + 4, wh + 4, P.ol);
  R(wx - 1, wy - 1, ww + 2, wh + 2, P.frame);
  R(wx, wy, ww, wh, P.glass);
  for (let i = 0; i < 6; i++) {
    const bx = (wx + i * (ww / 6)) | 0,
      bh = 10 + ((i * 7) % 13);
    R(bx, wy + wh - bh, ((ww / 6) | 0) - 1, bh, P.city);
    for (let j = 0; j < 3; j++) if ((i + j) % 2) R(bx + 2, wy + wh - bh + 3 + j * 4, 1, 1, P.cityWin);
  }
  for (const f of flakes) {
    if (theme === "clear") {
      if (Math.sin(tm * 2 + f.ph) > 0.2 && f.y < wh * 0.55) R(wx + (f.x % ww), wy + (f.y % wh), 1, 1, fall[f.sp > 8 ? 0 : 1]);
      continue;
    }
    const fx = wx + ((((f.x + Math.sin(tm * 1.3 + f.ph) * 2) % ww) + ww) % ww);
    const fy = wy + ((f.y + tm * f.sp) % wh);
    R(fx, fy, 1, 1, fall[f.sp > 8 ? 0 : 1]);
  }
  R((wx + ww / 2 - 1) | 0, wy, 2, wh, P.frame);
  R(wx, (wy + wh / 2) | 0, ww, 2, P.frame);
  R(wx, wy, ww, 1, P.frameHi);
  R(wx - 3, wy + wh + 2, ww + 6, 3, P.frame);
  R(wx - 3, wy + wh + 2, ww + 6, 1, P.frameHi);
  // 창턱 위 시든 화분
  R(wx + 4, wy + wh - 2, 4, 4, "#5a3a2a");
  R(wx + 5, wy + wh - 5, 1, 3, "#4c5a34");
  R(wx + 6, wy + wh - 6, 2, 1, "#6a5a30");
  // 벽시계 03:00 → 03:01
  const [kx, ky] = L.clk;
  R(kx - 1, ky - 1, 22, 11, P.ol);
  R(kx, ky, 20, 9, P.clk);
  R(kx + 1, ky + 1, 18, 7, P.clkD);
  digit(0, kx + 2, ky + 2, P.led);
  digit(3, kx + 6, ky + 2, P.led);
  if (Math.floor(t * 2) % 2 === 0) {
    R(kx + 10, ky + 3, 1, 1, P.led);
    R(kx + 10, ky + 5, 1, 1, P.led);
  }
  digit(0, kx + 12, ky + 2, P.led);
  digit(t < 5.2 ? 0 : 1, kx + 16, ky + 2, P.led);
  if (t > 5.2 && t < 5.6) {
    ox.globalAlpha = 0.35;
    R(kx - 2, ky - 2, 24, 13, P.led);
    ox.globalAlpha = 1;
  }
  // 책상
  const dx = L.deskX,
    dw = L.deskW;
  R(dx - 1, deskTopY - 1, dw + 2, 5, P.ol);
  R(dx, deskTopY, dw, 3, P.deskTop);
  R(dx, deskTopY, dw, 1, "#5d4a3f");
  R(dx, deskTopY + 3, dw, 2, P.deskEdge);
  R(dx + 2, deskTopY + 5, dw - 4, 15, P.deskFront);
  R(dx + 3, deskTopY + 8, dw - 6, 1, P.deskLeg);
  R(dx + dw - 16, deskTopY + 6, 12, 5, P.deskEdge);
  R(dx + dw - 11, deskTopY + 8, 2, 1, "#6a5546");
  R(dx + 2, deskTopY + 5, 3, 15, P.deskLeg);
  R(dx + dw - 5, deskTopY + 5, 3, 15, P.deskLeg);
  for (let i = 0; i < 5; i++) R(dx + 4 + (i % 2), deskTopY - 2 - i * 2, 13, 2, i % 2 ? P.paperD : P.paper);
  R(dx + 6, deskTopY - 12, 9, 1, "#c95a4a");
  // 모니터
  const mw = pc ? 30 : 28,
    mh = pc ? 20 : 19,
    mx = cx - (mw >> 1),
    my = deskTopY - mh - 6;
  R(cx - 5, deskTopY - 2, 10, 2, P.stand);
  R(cx - 1, deskTopY - 7, 3, 5, P.stand);
  R(mx - 2, my - 2, mw + 4, mh + 4, P.ol);
  R(mx - 1, my - 1, mw + 2, mh + 2, P.bez);
  R(mx, my, mw, mh, P.scr);
  for (let i = 0; i < 6; i++) R(mx + 3, my + 3 + i * 2.6, i === 5 ? 10 : mw - 6 - ((i * 5) % 7), 1, P.scrLn);
  if (Math.floor(t * 2.2) % 2 === 0) R(mx + 14, my + 3 + 5 * 2.6 - 1, 1, 3, "#24314f");
  R(mx + mw - 5, my - 1, 5, 5, P.note);
  R(mx + mw - 4, my + 1, 3, 1, "#9b8430");
  // 식은 커피 + 가는 김
  const cxm = dx + dw - 14,
    cy = deskTopY - 6;
  R(cxm - 1, cy - 1, 7, 8, P.ol);
  R(cxm, cy, 5, 6, P.mug);
  R(cxm, cy, 5, 1, P.cof);
  R(cxm + 4, cy + 1, 1, 4, P.mugD);
  R(cxm + 5, cy + 1, 2, 3, P.ol);
  R(cxm + 5, cy + 2, 1, 1, P.mug);
  for (let i = 0; i < 6; i++) {
    const yy = cy - 2 - i * 2 - ((tm * 3) % 2);
    const xx = cxm + 2 + Math.round(Math.sin(tm * 1.6 + i * 0.9) * 1.2);
    ox.globalAlpha = 0.5 * (1 - i / 6) * (0.6 + 0.4 * Math.sin(tm * 2 + i));
    R(xx, yy, 1, 2, "#c8d0e6");
  }
  ox.globalAlpha = 1;
  // 모니터 빛 (8초부터 번진다)
  const glowK = t < 8 ? 1 : 1 + ease((t - 8) / 4.5) * 5;
  const gr = ox.createRadialGradient(cx, my + mh / 2, 2, cx, my + mh / 2, 46 * glowK);
  gr.addColorStop(0, "rgba(180,205,255,0.38)");
  gr.addColorStop(0.5, "rgba(120,150,230,0.13)");
  gr.addColorStop(1, "rgba(90,110,200,0)");
  ox.globalCompositeOperation = "lighter";
  ox.fillStyle = gr;
  ox.fillRect(0, 0, W, H);
  ox.globalCompositeOperation = "source-over";
  // 의자 (사람 → 사라짐 → 천천히 돈다)
  const chY = L.floorY + (pc ? 14 : 18);
  const f = Math.round(ease(clamp((t - 10.3) / 2.3)) * 6);
  const pA = t < 9.2 ? 1 : clamp(1 - (t - 9.2) / 1.0);
  const bob = t < 8 && Math.floor(t * 3) % 4 === 0 ? 1 : 0;
  drawChair(ox, R, f, cx + 2, chY, f === 0, pA);
  if (f === 0 && pA > 0 && bob) {
    ox.globalAlpha = pA;
    R(cx - 2, chY - 33, 8, 1, P.wall);
    ox.globalAlpha = 1;
  }
  // 어둠 비네트
  const vg = ox.createRadialGradient(cx, H * 0.45, Math.min(W, H) * 0.3, cx, H * 0.45, Math.max(W, H) * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,6,0.55)");
  ox.fillStyle = vg;
  ox.fillRect(0, 0, W, H);
}

/** 의자: k 0 뒤 … 3 옆 … 6 앞 (7단계로 돈다). x = 의자 가운데, yS = 좌판 높이 */
function drawChair(
  ox: CanvasRenderingContext2D,
  R: (x: number, y: number, w: number, h: number, c: string) => void,
  k: number,
  x: number,
  yS: number,
  person: boolean,
  pAlpha: number,
): void {
  const a = (k / 6) * Math.PI,
    sa = Math.sin(a),
    ca = Math.cos(a);
  R(x - 9, yS + 9, 18, 2, P.chBase);
  R(x - 10, yS + 10, 3, 2, P.ol);
  R(x + 7, yS + 10, 3, 2, P.ol);
  R(x - 1, yS + 10, 3, 2, P.ol);
  R(x - 1, yS + 3, 2, 7, P.chPost);
  const bw = Math.max(4, Math.round(14 * Math.abs(ca) + 4 * sa));
  const bcx = x + Math.round(7 * sa);
  const bl = Math.round(bcx - bw / 2);
  const seat = () => {
    if (k === 0) {
      R(x - 9, yS, 18, 4, P.chD);
      return;
    }
    R(x - 10, yS - 1, 20, 5, P.ol);
    R(x - 9, yS, 18, 3, P.chHi);
    R(x - 9, yS + 2, 18, 1, P.chD);
  };
  const back = () => {
    R(bl - 1, yS - 21, bw + 2, 21, P.ol);
    if (ca > 0.2) {
      R(bl, yS - 20, bw, 19, P.ch);
      R(bl + 1, yS - 20, bw - 2, 1, P.chHi);
      if (k === 0) R(bl, yS - 4, bw, 3, P.chD);
      if (sa > 0.3) R(bl, yS - 20, 1, 19, P.chHi);
    } else if (ca >= -0.2) {
      R(bl, yS - 20, bw, 19, P.ch);
      R(bl, yS - 20, 1, 19, P.chHi);
    } else {
      R(bl, yS - 20, bw, 19, P.chHi);
      R(bl + 1, yS - 19, bw - 2, 16, P.ch);
      R(bl + 2, yS - 12, bw - 4, 1, P.chD);
    }
  };
  const arms = () => {
    for (const sg of [-1, 1]) {
      const acx = x + sg * 8.5 * ca - 1.5 * sa;
      const w = 2 + Math.round(9 * sa);
      R(Math.round(acx - w / 2), yS - 9, w, 2, P.chD);
      R(Math.round(acx - 0.5), yS - 8, 1, 7, P.chD);
    }
  };
  if (k === 0 && person) {
    ox.globalAlpha = pAlpha;
    R(x - 7, yS - 24, 14, 6, P.shirt);
    R(x - 4, yS - 32, 8, 8, P.hair);
    R(x - 3, yS - 33, 6, 1, P.hair);
    R(x - 4, yS - 30, 1, 5, "#3a4870");
    R(x + 3, yS - 30, 1, 5, "#3a4870");
    ox.globalAlpha = 1;
  }
  if (ca > 0) {
    seat();
    arms();
    back();
  } else {
    back();
    arms();
    seat();
  }
}
