import { DIG_ZONE, GARDEN_ZONE, QUARRY_ZONE, SEA_QUARRY_DECK, WORK_DX, type WorkZone, type WorkZoneId } from "@tomb/protocol";
import { RAMP, fbm, pick, toneOutline } from "../sea/seaArt";
import { darken, Grid, lighten, mix, rng, type Color } from "./pixel";
import { SNOW } from "./winterArt";

// 11/30 자동 채집 일터 그림 (운영자 승인 시안 그대로 — ~/Desktop/목요일작업/자동채집_일터시안). 순수 Grid 함수 (Phaser 없음 → workArt.test가 잘림을 본다).
//  ① 발굴 현장: 밟아 다진 모래 + 층층이 판 구덩이(유물이 반쯤) + 흰 측량 줄 + 흙더미 · 빨강·흰 측량 밧줄 · 팻말 · 체 거치대 · 작업등
//  ② 해안 바위 채석장: 사암 판석 턱(물 위) · 바위 덩어리 벼랑(광맥) · 광석 바위(결정·번호 판) · 레일·광석 수레·통·돌 더미 · 작업등
//  ③ 약초 텃밭: 고른 흙 + 이랑(위: 도라지·인삼·쑥 / 아래: 표고 원목) · 통나무 울타리 · 팻말 · 등불
// 일하는 동작은 아바타 시트와 따로 (주민 호미처럼): 도구 + 손 + 먼지·부스러기·반짝을 6장으로 그려 아바타 위에 얹는다 (발바닥 기준 WORK_FX·WORK_FY).

export type WorkPiece = { key: string; g: Grid; x: number; y: number; ox: number; oy: number; depth: number | "ground" };
export type WorkLight = { x: number; y: number; r: number; a: number };
export type WorkArtOut = { pieces: WorkPiece[]; free: WorkPiece[]; lights: WorkLight[]; glows: { x: number; y: number; s: number; a: number }[] };

// ── 공용 ──
function dot(g: Grid, x: number, y: number, c: Color, a = 255): void {
  x = Math.round(x);
  y = Math.round(y);
  if (x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  const d = g.px[y * g.w + x];
  const da = (d & 255) / 255;
  const sa = a / 255;
  const oa = sa + da * (1 - sa);
  if (oa <= 0) return;
  const col = da <= 0 ? c : mix(d >>> 8, c, sa / oa);
  g.px[y * g.w + x] = Grid.rgba(col, Math.round(oa * 255));
}
function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: Color, a = 255): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) dot(g, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c, a);
}
function puff(g: Grid, cx: number, cy: number, r: number, c: Color, a: number): void {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / (r * r);
      if (d <= 1) dot(g, x, y, d < 0.35 ? lighten(c, 0.25) : c, Math.round(a * (d < 0.6 ? 1 : 0.65)));
    }
}
function star(g: Grid, x: number, y: number, size: number, c: Color = 0xfff6c8): void {
  dot(g, x, y, 0xffffff);
  for (let i = 1; i <= size; i++) {
    const a = i === size ? 150 : 230;
    dot(g, x + i, y, c, a);
    dot(g, x - i, y, c, a);
    dot(g, x, y + i, c, a);
    dot(g, x, y - i, c, a);
  }
  if (size >= 2) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) dot(g, x + dx, y + dy, c, 110);
}
function shadowEllipse(g: Grid, cx: number, cy: number, rx: number, ry: number, a = 60, c: Color = 0x4a3428): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
      if (d <= 1 && !(g.get(x, y) & 255)) dot(g, x, y, c, a);
    }
}
const DIG3: Record<string, readonly string[]> = {
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["##.", "..#", ".#.", "#..", "###"],
  "3": ["##.", "..#", ".#.", "..#", "##."],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "##.", "..#", "##."],
  "6": [".##", "#..", "###", "#.#", "###"],
};
function num(g: Grid, n: number, x: number, y: number, c: Color): void {
  DIG3[String(n)].forEach((r, yy) => [...r].forEach((ch, xx) => ch === "#" && g.set(x + xx, y + yy, c)));
}
/** 번호 패 (7×8 흰 판 + 테, 위 가운데가 (cx, y)) */
function tag(g: Grid, cx: number, y: number, n: number, plate: Color, rim: Color, ink: Color, out?: Color): void {
  const x0 = Math.round(cx - 3);
  for (let yy = y; yy < y + 8; yy++)
    for (let xx = x0 - 1; xx <= x0 + 5; xx++) {
      const edge = yy === y || yy === y + 7 || xx === x0 - 1 || xx === x0 + 5;
      g.set(xx, yy, edge ? (out ?? darken(rim, 0.2)) : plate);
    }
  g.hline(x0, x0 + 4, y + 1, lighten(plate, 0.5));
  num(g, n, x0 + 1, y + 2, ink);
  for (let xx = x0; xx <= x0 + 4; xx++) dot(g, xx, y + 8, 0x3a2a24, 70);
}
const SEA_OUT = (g: Grid, k = 0.36) => toneOutline(g, k);
const CAMP_OUT = 0x2c2018;

function seaLantern(): { g: Grid; lamp: [number, number] } {
  const g = new Grid(14, 28);
  const W = RAMP.wood;
  g.rect(4, 4, 2, 21, W[3]);
  g.vline(4, 4, 24, W[1]);
  g.hline(4, 9, 4, W[3]);
  g.set(9, 5, 0x6e7684);
  g.rect(7, 7, 5, 6, 0xfff2c4);
  g.hline(7, 11, 7, 0x8a90b0);
  g.hline(7, 11, 12, 0x8a90b0);
  g.vline(7, 7, 12, 0x8a90b0);
  g.vline(11, 7, 12, 0x8a90b0);
  g.set(9, 9, 0xffffff);
  g.set(9, 10, 0xffd870);
  g.set(9, 6, 0x6e74a0);
  SEA_OUT(g, 0.4);
  shadowEllipse(g, 5, 25.5, 4, 1.2, 55);
  return { g, lamp: [9, 10] };
}
function campLantern(): { g: Grid; lamp: [number, number] } {
  const g = new Grid(14, 30);
  g.rect(6, 6, 2, 21, 0x845e38);
  g.vline(6, 6, 26, 0xb08250);
  g.hline(6, 11, 6, 0x845e38);
  g.set(10, 7, 0x4a321e);
  g.rect(8, 9, 5, 6, 0xffe6a0);
  g.hline(8, 12, 8, 0x5a4a3a);
  g.hline(8, 12, 15, 0x5a4a3a);
  g.set(10, 11, 0xffffff);
  g.set(10, 12, 0xffc860);
  g.outline(CAMP_OUT);
  shadowEllipse(g, 7, 27.5, 4, 1.2, 60);
  return { g, lamp: [10, 12] };
}
const LAMP_PAD = { sea: { ox: 5, oy: 25 }, camp: { ox: 7, oy: 27 } } as const;

// ═════════════ ① 발굴 현장 ═════════════
function digGround(z: WorkZone): { g: Grid; x: number; y: number } {
  const A = z.area;
  const ox = A.x - 4;
  const oy = A.y - 4;
  const W = A.w + 8;
  const H = A.h + 8;
  const g = new Grid(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const e = Math.min(x, y, W - 1 - x, H - 1 - y);
      const a = e < 4 ? 70 + e * 40 : 230;
      const v = 0.25 + fbm((x + ox) / 9, (y + oy) / 7) * 0.4;
      dot(g, x, y, pick(RAMP.sand, v, x + ox, y + oy), a);
    }
  for (let x = 10; x < W - 6; x += 21) for (let y = 6; y < H - 6; y++) if (y % 2 === 0) dot(g, x, y, 0xfffaf0, 60);
  for (const s of z.spots) pit(g, s.x + WORK_DX.dig - ox, s.y + 1 - oy, s.n);
  return { g, x: ox, y: oy };
}
/** 발굴 구덩이 하나 (22×13): 층층이 판 네모 구덩이 + 젖은 바닥의 유물 + 흰 측량 줄 + 오른쪽 흙더미 + 번호 패 */
function pit(g: Grid, cx: number, cy: number, n: number): void {
  const x0 = Math.round(cx - 10);
  const x1 = Math.round(cx + 10);
  const y0 = Math.round(cy - 6);
  const y1 = Math.round(cy + 5);
  const WALL = [0xc8a47a, 0xa8845c, 0x8a6a48];
  const FLOOR = [0xd8bc94, 0xccae86, 0xbfa07a];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const t = y - y0;
      let c: Color;
      if (t < 2) c = WALL[2];
      else if (t < 3) c = WALL[1];
      else if (t < 4 && (x < x0 + 6 || x > x1 - 5)) c = WALL[0];
      else c = FLOOR[(x * 3 + y * 5) % 7 === 0 ? 2 : (x + y) % 5 === 0 ? 0 : 1];
      if (x === x0 || x === x1) c = t < 3 ? WALL[2] : WALL[1];
      g.set(x, y, c);
    }
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    g.set(x, y0 - 1, 0x7a5a3e);
    g.set(x, y1 + 1, 0xfbf0dc);
  }
  for (let y = y0 - 1; y <= y1 + 1; y++) {
    g.set(x0 - 1, y, 0x8a6a48);
    g.set(x1 + 1, y, 0xf4e2c4);
  }
  const k = n % 3;
  const fx = cx - 1;
  const fy = cy + 2;
  if (k === 0) {
    for (const [dx, dy, c] of [[-3, 0, 0xc8704a], [-2, -1, 0xd8845a], [-1, -1, 0xe8a070], [0, -1, 0xe8a070], [1, -1, 0xd8845a], [2, 0, 0xc8704a], [-2, 0, 0xb05e3c], [-1, 0, 0xf0b890], [0, 0, 0xb05e3c], [1, 0, 0xb05e3c], [-1, 1, 0x8a4a30], [0, 1, 0x8a4a30]] as const) g.set(fx + dx, fy + dy, c);
  } else if (k === 1) {
    for (const [dx, dy, c] of [[-1, -2, 0x8ac8a8], [0, -2, 0xa8e0c0], [1, -2, 0x8ac8a8], [-2, -1, 0x6aa890], [2, -1, 0x6aa890], [-2, 0, 0x5a9880], [2, 0, 0x4a8070], [-1, 1, 0x4a8070], [0, 1, 0x4a8070], [1, 1, 0x4a8070], [-1, -1, 0x6aa890], [1, -1, 0x6aa890], [-1, 0, 0x5a9880], [1, 0, 0x5a9880]] as const) g.set(fx + 1 + dx, fy + dy, c);
    g.set(fx + 1, fy - 1, 0x6a4a30);
    g.set(fx + 1, fy, 0x6a4a30);
  } else {
    g.hline(fx - 3, fx + 3, fy, 0xf8f0e0);
    g.hline(fx - 3, fx + 3, fy + 1, 0xd8c8a8);
    for (const ex of [fx - 4, fx + 4]) {
      g.set(ex, fy - 1, 0xf8f0e0);
      g.set(ex, fy, 0xf8f0e0);
      g.set(ex, fy + 1, 0xd8c8a8);
      g.set(ex, fy + 2, 0xc8b898);
    }
  }
  g.set(x0 + 2, y1 - 1, 0x9aa8b4);
  g.set(x1 - 3, y0 + 5, 0xfff6ea);
  for (let x = x0; x <= x1; x++) dot(g, x, y0 + 4, 0xffffff, 150);
  for (let y = y0; y <= y1; y++) dot(g, cx, y, 0xffffff, 120);
  for (const [x, y] of [[x0 - 1, y0 + 4], [x1 + 1, y0 + 4], [cx, y0 - 1], [cx, y1 + 1]] as const) g.set(x, y, 0xe8604c);
  const hx = x1 + 5;
  const hy = cy + 2;
  for (let y = hy - 5; y <= hy + 2; y++)
    for (let x = hx - 5; x <= hx + 5; x++) {
      const d = ((x - hx) / 4.4) ** 2 + ((y - hy) / 4.2) ** 2;
      if (d <= 1 && y <= hy + 1) g.set(x, y, d < 0.2 ? 0xfffaf0 : y < hy - 2 ? 0xf6e6c8 : y < hy ? 0xead2aa : 0xd2b088);
    }
  for (let x = hx - 5; x <= hx + 5; x++) dot(g, x, hy + 2, 0x8a6a4a, 70);
  tag(g, cx, y0 - 10, n, 0xfff8ee, 0xc39869, 0x8a5a3a);
}
function shovelStuck(): Grid {
  const g = new Grid(14, 18);
  line(g, 9, 2, 5, 11, 0xa8783e);
  line(g, 10, 2, 6, 11, 0x6e4a26);
  g.hline(8, 12, 1, 0xa8783e);
  g.hline(8, 12, 2, 0x6e4a26);
  for (const [x, y, c] of [[3, 11, 0xb8c0cc], [4, 11, 0xeef2f6], [5, 11, 0xeef2f6], [6, 11, 0xb8c0cc], [7, 12, 0x6e7684], [3, 12, 0xb8c0cc], [4, 12, 0xd8e0e8], [5, 12, 0xb8c0cc], [6, 12, 0x8a94a4], [4, 13, 0xb8c0cc], [5, 13, 0x8a94a4]] as const) g.set(x, y, c);
  SEA_OUT(g, 0.4);
  for (let x = 1; x <= 9; x++) dot(g, x, 14, 0xead2aa);
  for (let x = 2; x <= 8; x++) dot(g, x, 13, 0xf6e6c8);
  return g;
}
/** 빨강·흰 측량 밧줄 (가로, 말뚝 30px마다). 발 = 아래 가운데 */
function ropeH(len: number): Grid {
  const g = new Grid(len + 4, 12);
  const stakes: number[] = [];
  const step = Math.round(len / Math.max(1, Math.round(len / 30)));
  for (let x = 2; x <= len + 1; x += step) stakes.push(x);
  if (stakes[stakes.length - 1] !== len + 1) stakes.push(len + 1);
  for (let x = 2; x <= len + 1; x++) {
    const seg = stakes.findIndex((s) => s >= x);
    const a = stakes[Math.max(0, seg - 1)];
    const b = stakes[Math.max(0, seg)];
    const t = b === a ? 0 : (x - a) / (b - a);
    g.set(x, 4 + Math.round(Math.sin(t * Math.PI) * 1.5), Math.floor(x / 3) % 2 ? 0xe8604c : 0xfff6ea);
  }
  for (const x of stakes) {
    g.rect(x - 1, 2, 2, 8, 0xc39869);
    g.vline(x - 1, 2, 9, 0xe5c191);
    g.set(x - 1, 2, 0xf1d3a6);
  }
  SEA_OUT(g, 0.36);
  for (const x of stakes) shadowEllipse(g, x, 10, 2, 1, 50);
  return g;
}
function ropeV(len: number): Grid {
  const g = new Grid(6, len + 12);
  for (let y = 4; y <= len + 4; y++) g.set(2, y, Math.floor(y / 3) % 2 ? 0xe8604c : 0xfff6ea);
  g.rect(2, len + 2, 2, 7, 0xc39869);
  g.rect(2, 1, 2, 5, 0xc39869);
  SEA_OUT(g, 0.36);
  return g;
}
function signBoard(kind: "dig" | "quarry"): Grid {
  const g = new Grid(34, 28);
  const W = RAMP.wood;
  g.rect(6, 12, 2, 13, W[3]);
  g.rect(26, 12, 2, 13, W[3]);
  g.rect(2, 2, 30, 13, kind === "dig" ? 0xfff8ee : 0xf4f2ee);
  g.hline(2, 31, 2, 0xffffff);
  g.hline(2, 31, 14, kind === "dig" ? 0xeee0cc : 0xe0dcd4);
  const rim = kind === "dig" ? [W[3], W[4]] : [0x86909c, 0x6c7684];
  for (let x = 1; x <= 32; x++) {
    g.set(x, 1, rim[0]);
    g.set(x, 15, rim[1]);
  }
  for (let y = 1; y <= 15; y++) {
    g.set(1, y, rim[0]);
    g.set(32, y, rim[1]);
  }
  if (kind === "dig") {
    line(g, 7, 12, 11, 4, 0xa8783e);
    g.rect(5, 11, 3, 3, 0xb8c0cc);
    g.rect(15, 7, 5, 3, 0xe8a070);
    for (const [x, y, c] of [[15, 6, 0xd8845a], [16, 5, 0xd8845a], [17, 5, 0xe8a070], [18, 5, 0xd8845a], [19, 6, 0xd8845a], [14, 7, 0xd8845a], [20, 7, 0xc8704a], [14, 8, 0xc8704a], [20, 8, 0xa85a3a], [15, 9, 0xc8704a], [16, 10, 0xa85a3a], [17, 10, 0xa85a3a], [18, 10, 0xa85a3a], [19, 9, 0xa85a3a]] as const) g.set(x, y, c);
    g.hline(15, 19, 7, 0xf8c898);
    g.hline(16, 18, 4, 0xa85a3a);
    line(g, 25, 12, 28, 5, 0x8a5a3a);
    g.rect(28, 4, 2, 2, 0xf1dcbc);
  } else {
    line(g, 10, 12, 22, 4, 0xa8783e);
    line(g, 24, 12, 12, 4, 0xa8783e);
    for (const [x, y] of [[19, 3], [20, 3], [21, 3], [22, 4], [23, 5], [24, 6], [15, 3], [14, 3], [13, 3], [12, 4], [11, 5], [10, 6]] as const) g.set(x, y, 0x8a94a4);
    for (const [x, y, c] of [[17, 9, ORES[0]], [16, 10, ORES[0]], [17, 10, lighten(ORES[0], 0.3)], [18, 10, darken(ORES[0], 0.2)], [17, 11, darken(ORES[0], 0.25)], [17, 8, 0xffffff]] as const) g.set(x, y, c);
  }
  SEA_OUT(g, 0.42);
  shadowEllipse(g, 17, 25.5, 13, 1.3, 50);
  return g;
}
function sieveStand(): Grid {
  const g = new Grid(24, 22);
  const W = RAMP.wood;
  line(g, 4, 18, 7, 8, W[3]);
  line(g, 19, 18, 16, 8, W[3]);
  g.rect(4, 6, 16, 4, 0xd6ad7c);
  for (let x = 6; x < 18; x++) for (let y = 7; y < 9; y++) if ((x + y) % 2 === 0) g.set(x, y, 0x8a90a0);
  g.hline(4, 19, 6, 0xf1d3a6);
  g.hline(4, 19, 9, 0xae845b);
  for (let y = 13; y <= 18; y++) for (let x = 6; x <= 17; x++) if (((x - 11.5) / 6) ** 2 + ((y - 18) / 5) ** 2 <= 1) g.set(x, y, y < 15 ? 0xfbf0dc : y < 17 ? 0xf1dcbc : 0xe2c79e);
  g.set(10, 11, 0xf1dcbc);
  g.set(13, 12, 0xe2c79e);
  g.rect(18, 13, 5, 6, 0x5a9ac8);
  g.hline(18, 22, 13, 0x8ac0e8);
  g.vline(22, 13, 18, 0x3e7aa8);
  SEA_OUT(g, 0.36);
  shadowEllipse(g, 12, 19.5, 10, 1.4, 55);
  return g;
}

/** 물 빠진 뒤 남는 작은 웅덩이 (물 아래 깊이 — 물이 차면 물에 덮이고, 빠지면 드러난다) */
function puddle(w: number, h: number, seed: number): Grid {
  const g = new Grid(w + 2, h + 2);
  const r = rng(seed);
  const cx = (w + 2) / 2;
  const cy = (h + 2) / 2;
  for (let y = 0; y < h + 2; y++)
    for (let x = 0; x < w + 2; x++) {
      const d = ((x + 0.5 - cx) / (w / 2)) ** 2 + ((y + 0.5 - cy) / (h / 2)) ** 2;
      if (d > 1) continue;
      g.set(x, y, d > 0.7 ? RAMP.wet[3] : y < cy - 0.5 ? RAMP.water[2] : RAMP.water[3]);
    }
  for (let k = 0; k < 2; k++) g.set(Math.round(cx - 2 + r() * 3), Math.round(cy - 1), 0xe9f8f4);
  return g;
}
/** 웅덩이 깊이 (젖은 갯벌 −47000 위, 물 몸통 −46700 아래) */
const PUDDLE_DEPTH = -46_900;

function digArt(): WorkArtOut {
  const z = DIG_ZONE;
  const A = z.area;
  const pieces: WorkPiece[] = [];
  const free: WorkPiece[] = [];
  const lights: WorkLight[] = [];
  const glows: WorkArtOut["glows"] = [];
  const gr = digGround(z);
  pieces.push({ key: "dig-ground", g: gr.g, x: gr.x, y: gr.y, ox: 0, oy: 0, depth: "ground" });
  const L = ropeV(A.h - 6);
  pieces.push({ key: "dig-ropeV", g: L, x: A.x, y: A.y, ox: 2, oy: 0, depth: A.y + 2 });
  pieces.push({ key: "dig-ropeV", g: L, x: A.x + A.w, y: A.y, ox: 2, oy: 0, depth: A.y + 2 });
  const B = ropeH(A.w);
  pieces.push({ key: "dig-ropeH", g: B, x: A.x + A.w / 2, y: A.y + A.h + 1, ox: B.w / 2, oy: 10, depth: A.y + A.h + 1 });
  pieces.push({ key: "dig-sign", g: signBoard("dig"), x: z.sign.x, y: z.sign.y, ox: 17, oy: 26, depth: z.sign.y });
  pieces.push({ key: "dig-sieve", g: sieveStand(), x: A.x + A.w - 16, y: A.y + 16, ox: 12, oy: 20, depth: A.y + 16 });
  const lan = seaLantern();
  for (const [x, y] of [[A.x + 2, A.y + 2], [A.x + A.w - 2, A.y + 2]] as const) {
    pieces.push({ key: "sea-worklamp", g: lan.g, x, y, ox: LAMP_PAD.sea.ox, oy: LAMP_PAD.sea.oy, depth: y });
    const lx = x - LAMP_PAD.sea.ox + lan.lamp[0];
    const ly = y - LAMP_PAD.sea.oy + lan.lamp[1];
    glows.push({ x: lx, y: ly, s: 0.55, a: 1 });
    lights.push({ x: lx, y: ly + 6, r: 58, a: 0.95 });
  }
  lights.push({ x: A.x + A.w / 2, y: A.y + A.h / 2, r: 96, a: 0.6 });
  for (const [x, y, w, h, i] of [[1166, 556, 16, 5, 1], [1264, 566, 12, 4, 2], [1300, 552, 9, 3, 3]] as const)
    pieces.push({ key: `dig-puddle${i}`, g: puddle(w, h, 70 + i), x, y, ox: (w + 2) / 2, oy: (h + 2) / 2, depth: PUDDLE_DEPTH });
  const sh = shovelStuck();
  for (const s of z.spots) free.push({ key: "dig-free", g: sh, x: s.x + WORK_DX.dig + 16, y: s.y + 3, ox: 5, oy: 14, depth: s.y + 3 });
  return { pieces, free, lights, glows };
}

// ═════════════ ② 해안 바위 채석장 ═════════════
const ORES: readonly Color[] = [0xb78ce0, 0xf0c850, 0x7ad0c8, 0xe88a6a, 0xd8e4f0, 0x9ad070];
const STONE = [0xeef0ec, 0xd6dad8, 0xbcc4c8, 0xa0aab2, 0x86909c, 0x6c7684];
const SLAB = [0xf4ead8, 0xe8dcc4, 0xdacbb0, 0xc8b89a, 0xb0a084];
const MOSS = [0x8ab878, 0x6a9a62];
/** 판석 바닥은 벼랑 앞까지 (벼랑은 따로 — CL) */
const Q = { x0: SEA_QUARRY_DECK.x, y0: SEA_QUARRY_DECK.y, x1: 1726, y1: SEA_QUARRY_DECK.y + SEA_QUARRY_DECK.h };
/** 11/30 바닥은 왼쪽 난간 자리까지 (난간이 판석 왼쪽 테 위에 서도록 — 난간 충돌 x 1596~1608) */
const QG_X0 = SEA_QUARRY_DECK.x - 10;
function quarryGround(): Grid {
  const W = Q.x1 - QG_X0 + 4;
  const floorBot = Q.y1 - Q.y0;
  const H = floorBot + 9;
  const g = new Grid(W, H);
  const r = rng(91);
  for (let y = 0; y < floorBot; y++)
    for (let x = 0; x < W; x++) {
      // 위(백사장 쪽)만 흐리게 이어 붙이고, 왼쪽은 난간이 선 테 (돌 옆면 3줄)
      const e = y;
      const wx = x + QG_X0;
      const wy = y + Q.y0;
      const v = 0.2 + fbm(wx / 13, wy / 9) * 0.4 + (y / floorBot) * 0.15;
      let c = pick(SLAB, v, wx, wy);
      const row = Math.floor((y + 4) / 12);
      const off = row % 2 ? 11 : 0;
      if ((y + 4) % 12 === 0 || ((x + off) % 22 === 0 && (y + 4) % 12 > 0)) c = darken(c, 0.14);
      else if ((y + 4) % 12 === 1 || (x + off) % 22 === 1) c = lighten(c, 0.1);
      if (x < 3) c = x === 0 ? STONE[5] : x === 1 ? STONE[4] : STONE[3];
      dot(g, x, y, c, e < 6 ? 50 + e * 34 : 255);
    }
  for (let x = 0; x < W; x++) {
    for (let k = 0; k < 8; k++) {
      const y = floorBot + k;
      const c = k === 0 ? SLAB[0] : k < 3 ? STONE[3] : k < 6 ? STONE[4] : STONE[5];
      g.set(x, y, (x + Math.floor(k / 4) * 7) % 16 === 0 ? darken(c, 0.18) : c);
    }
    if (r() < 0.4) g.set(x, floorBot + 6, MOSS[1]);
    if (r() < 0.25) g.set(x, floorBot + 7, MOSS[0]);
  }
  const ry = floorBot - 6;
  for (let x = 2; x < W - 6; x++) {
    if (x % 5 === 0) g.rect(x, ry - 1, 2, 5, 0x8a6a4a);
    g.set(x, ry, 0x6e7684);
    g.set(x, ry + 2, 0x6e7684);
  }
  for (let k = 0; k < 46; k++) {
    const x = Math.floor(r() * (W - 10)) + 4;
    const y = Math.floor(r() * (floorBot - 14)) + 6;
    g.set(x, y, r() < 0.18 ? ORES[k % ORES.length] : STONE[r() < 0.5 ? 3 : 4]);
  }
  return g;
}
/**
 * 11/30 운영자 「채석장 왼쪽이 보이지 않는 벽」: 판석 턱 왼쪽 가장자리 난간 (protocol 데크 난간 충돌 x 1596~1608, y 488~616과 같은 자리).
 * 굵은 나무 말뚝 + 꼰 밧줄 (광산 밧줄 난간). 들어가는 곳은 위쪽 백사장 줄(판석 윗변)뿐이라 난간은 판석 윗변에서 앞 테까지 끊김 없이
 */
export const QUARRY_RAIL = { x: SEA_QUARRY_DECK.x - 6, y0: SEA_QUARRY_DECK.y, y1: SEA_QUARRY_DECK.y + SEA_QUARRY_DECK.h + 2 } as const;
function quarryRail(): Grid {
  const len = QUARRY_RAIL.y1 - QUARRY_RAIL.y0;
  const g = new Grid(9, len + 6);
  const HEMP = [0xe8d0a0, 0xc8a870, 0x9a7a48];
  // 밧줄: 위에서 본 세로 줄 (꼰 결 — 두 칸씩 밝고 어둡게)
  for (let y = 2; y <= len + 1; y++) {
    g.set(4, y, (y >> 1) % 2 ? HEMP[0] : HEMP[1]);
    g.set(5, y, HEMP[2]);
  }
  // 말뚝 16px마다 (윗면 밝게 · 밧줄 감은 자리 어둡게)
  for (let y = 0; y <= len; y += 16) {
    const py = Math.min(y, len - 4);
    g.rect(3, py, 4, 6, 0x8a6a4a);
    g.hline(3, 6, py, 0xc8a070);
    g.set(3, py + 1, 0xa8845a);
    g.hline(3, 6, py + 3, HEMP[2]);
  }
  SEA_OUT(g, 0.4);
  return g;
}
/** 오른쪽 해안 벼랑 (바위 덩어리를 겹겹이 — 백사장 위에서 물속까지). 원점 = 왼쪽 위 */
export const QUARRY_CLIFF = { x: 1712, y: 452, w: 48, h: 206 } as const;
function cliffArt(): Grid {
  const W = QUARRY_CLIFF.w;
  const H = QUARRY_CLIFF.h;
  const g = new Grid(W, H);
  const RK = [0xe8ecee, 0xd0d8de, 0xb8c2ca, 0x9eaab6, 0x8692a0, 0x6c7888, 0x56606e];
  const rr = rng(57);
  const blobs: [number, number, number][] = [];
  for (let y = 10; y < H - 8; y += 9) {
    const t = y < 30 ? (y - 10) / 20 : y > H - 30 ? (H - 8 - y) / 22 : 1;
    blobs.push([14 + rr() * 6 + (1 - t) * 8, y + rr() * 5, (8 + rr() * 4) * (0.6 + 0.4 * t)]);
    blobs.push([30 + rr() * 8, y + 4 + rr() * 5, (9 + rr() * 5) * (0.7 + 0.3 * t)]);
  }
  const own = new Int16Array(W * H).fill(-1);
  const val = new Float32Array(W * H);
  blobs.forEach(([bx, by, br], i) => {
    for (let y = Math.floor(by - br); y <= by + br; y++)
      for (let x = Math.floor(bx - br); x <= bx + br; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const dx = (x + 0.5 - bx) / br;
        const dy = (y + 0.5 - by) / br;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        own[y * W + x] = i;
        val[y * W + x] = 0.42 + dx * 0.28 + dy * 0.42 + d * 0.12;
      }
  });
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = own[y * W + x];
      if (i < 0) continue;
      const edgeL = x > 0 && own[y * W + x - 1] !== i;
      const edgeU = y > 0 && own[(y - 1) * W + x] !== i && own[(y - 1) * W + x] >= 0;
      let c = pick(RK.slice(0, 6), Math.max(0, Math.min(1, val[y * W + x])), x + QUARRY_CLIFF.x, y + QUARRY_CLIFF.y);
      if (edgeU) c = RK[6];
      else if (edgeL) c = own[y * W + x - 1] < 0 ? RK[6] : RK[5];
      // 이끼: 덩어리 윗면 밝은 곳에 드문드문 (줄무늬처럼 보이지 않게 해시를 두 번 섞는다)
      let h = Math.imul(x + 31, 374761393) ^ Math.imul(y + 17, 668265263);
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      if (val[y * W + x] < 0.22 && h % 9 === 0) c = MOSS[(h >>> 4) & 1];
      g.set(x, y, c);
    }
  for (const [x, y, c] of [[22, 40, ORES[0]], [30, 66, ORES[1]], [18, 96, ORES[2]], [32, 118, ORES[0]], [22, 140, ORES[3]], [34, 158, ORES[1]]] as const) {
    for (let k = 0; k < 6; k++) if (g.get(x + k, y + Math.round(k * 0.5)) & 255) g.set(x + k, y + Math.round(k * 0.5), k % 2 ? lighten(c, 0.4) : c);
    g.set(x + 2, y - 1, 0xffffff);
  }
  toneOutline(g, 0.3);
  const out = new Grid(W + 6, H);
  for (let y = 0; y < H; y++) {
    let ex = -1;
    for (let x = 0; x < W; x++)
      if (g.get(x, y) & 255) {
        ex = x;
        break;
      }
    for (let k = 1; k <= 5 && ex >= 0; k++) dot(out, ex - k + 6, y, 0x3a3428, 64 - k * 11);
  }
  out.draw(g, 6, 0);
  return out;
}
function oreRock(n: number, ore: Color): Grid {
  const g = new Grid(26, 26);
  const cx = 12;
  const base = 22;
  const blobs: [number, number, number][] = [
    [cx - 1, base - 8, 8],
    [cx + 5, base - 5, 6],
    [cx - 6, base - 4, 5],
  ];
  const RR = [0xccd4da, 0xb3bec7, 0x9aa8b4, 0x84929f, 0x6c7a88];
  for (let y = 0; y < 26; y++)
    for (let x = 0; x < 26; x++) {
      let best = -1;
      for (const [bx, by, br] of blobs) {
        const d = ((x + 0.5 - bx) ** 2 + (y + 0.5 - by) ** 2) / (br * br);
        if (d <= 1) best = Math.max(best, 1 - d);
      }
      if (best < 0 || y > base) continue;
      const v = 0.3 + ((x - cx) / 10) * 0.35 + ((y - (base - 9)) / 10) * 0.45 - best * 0.15;
      g.set(x, y, pick(RR, Math.max(0, Math.min(1, v)), x, y));
    }
  line(g, cx - 2, base - 12, cx + 1, base - 7, 0x5c6878);
  line(g, cx + 1, base - 7, cx, base - 3, 0x5c6878);
  for (let k = 0; k < 9; k++) {
    const x = cx - 6 + k;
    const y = base - 6 - Math.round(k * 0.45);
    for (const dy of [0, 1]) if (g.get(x, y + dy) & 255) g.set(x, y + dy, dy ? darken(ore, 0.2) : k % 2 ? ore : lighten(ore, 0.35));
  }
  const crystal = (x: number, y: number, h: number) => {
    for (let k = 0; k < h; k++) {
      g.set(x, y - k, k === h - 1 ? lighten(ore, 0.55) : lighten(ore, 0.15));
      g.set(x + 1, y - k, k === h - 1 ? lighten(ore, 0.3) : darken(ore, 0.15));
    }
    g.set(x, y - h, 0xffffff);
  };
  crystal(cx - 4, base - 13, 5);
  crystal(cx - 1, base - 14, 6);
  crystal(cx + 3, base - 11, 4);
  toneOutline(g, 0.4);
  const px = 17;
  const py = base - 7;
  g.rect(px, py, 7, 7, 0xfff8ee);
  num(g, n, px + 2, py + 1, 0x6e4a26);
  for (let x = px - 1; x <= px + 7; x++) {
    g.set(x, py - 1, 0xae845b);
    g.set(x, py + 7, 0x8a6440);
  }
  g.vline(px - 1, py - 1, py + 7, 0xae845b);
  g.vline(px + 7, py - 1, py + 7, 0x8a6440);
  shadowEllipse(g, cx + 1, base + 1, 11, 1.8, 70);
  return g;
}
function pickLeaning(): Grid {
  const g = new Grid(12, 16);
  line(g, 3, 14, 7, 3, 0xa8783e);
  line(g, 4, 14, 8, 3, 0x6e4a26);
  for (const [x, y] of [[3, 2], [4, 1], [5, 1], [6, 1], [7, 2], [8, 2], [9, 3], [10, 4]] as const) g.set(x, y, 0xb8c0cc);
  g.set(5, 0, 0xeef2f6);
  g.set(10, 5, 0x6e7684);
  SEA_OUT(g, 0.4);
  return g;
}
function oreCart(): Grid {
  const g = new Grid(24, 18);
  g.rect(3, 5, 18, 8, 0x8a6a4a);
  g.hline(3, 20, 5, 0xb08a60);
  g.hline(3, 20, 9, 0x6e5034);
  for (const x of [3, 20]) g.vline(x, 5, 12, 0x5a6470);
  g.hline(3, 20, 12, 0x5a6470);
  for (const [x, y, c] of [[6, 3, 0xb3bec7], [7, 3, 0x9aa8b4], [8, 2, 0xb3bec7], [9, 3, ORES[0]], [10, 2, lighten(ORES[0], 0.3)], [11, 3, 0x9aa8b4], [12, 2, 0xccd4da], [13, 3, ORES[1]], [14, 2, lighten(ORES[1], 0.3)], [15, 3, 0xb3bec7], [16, 2, ORES[2]], [17, 3, 0x9aa8b4], [6, 4, 0x84929f], [17, 4, 0x84929f]] as const) g.set(x, y, c);
  for (let x = 6; x <= 17; x++) if (!(g.get(x, 4) & 255)) g.set(x, 4, 0x9aa8b4);
  for (const x of [6, 17]) {
    g.rect(x - 1, 13, 3, 3, 0x3a3f48);
    g.set(x, 14, 0x9aa0ac);
  }
  SEA_OUT(g, 0.4);
  shadowEllipse(g, 12, 16.5, 10, 1.2, 55);
  return g;
}
function oreBarrel(): Grid {
  const g = new Grid(32, 26);
  g.rect(3, 9, 11, 13, 0xb08250);
  for (let y = 9; y < 22; y++) {
    g.set(3, y, 0x845e38);
    g.set(4, y, 0xc89a64);
    g.set(13, y, 0x6e4a26);
  }
  g.hline(3, 13, 11, 0x5a6470);
  g.hline(3, 13, 19, 0x5a6470);
  g.ellipse(8.5, 9, 5.5, 2, 0x6e4a26);
  for (const [x, y, c] of [[5, 8, ORES[1]], [6, 7, lighten(ORES[1], 0.3)], [8, 8, 0xb3bec7], [9, 7, ORES[0]], [10, 8, ORES[2]], [11, 8, 0x9aa8b4], [7, 9, 0x84929f]] as const) g.set(x, y, c);
  line(g, 15, 22, 12, 4, 0xa8783e);
  for (const [x, y] of [[8, 4], [9, 3], [10, 3], [11, 3], [12, 3], [13, 3], [14, 4], [15, 5]] as const) g.set(x, y, 0xb8c0cc);
  g.set(11, 2, 0xeef2f6);
  for (const [x, c] of [[21, ORES[0]], [27, ORES[2]]] as const) {
    g.ellipse(x, 18, 3.5, 4.5, 0xd8c09a);
    g.vline(x + 3, 15, 21, 0xb89a74);
    g.hline(x - 1, x + 1, 13, 0xa8885c);
    g.set(x, 12, c);
    g.set(x - 1, 12, lighten(c, 0.3));
    g.set(x - 2, 17, 0xe8d4b0);
  }
  SEA_OUT(g, 0.42);
  shadowEllipse(g, 15, 23, 13, 1.3, 55);
  return g;
}
function stonePile(): Grid {
  const g = new Grid(22, 14);
  for (const [x, y, w, h, c] of [[2, 6, 7, 5, STONE[2]], [9, 6, 8, 5, STONE[3]], [5, 2, 7, 5, STONE[1]], [12, 3, 6, 4, STONE[2]]] as const) {
    g.rect(x, y, w, h, c);
    g.hline(x, x + w - 1, y, lighten(c, 0.25));
    g.vline(x + w - 1, y, y + h - 1, darken(c, 0.2));
  }
  SEA_OUT(g, 0.36);
  shadowEllipse(g, 11, 11.5, 10, 1.2, 55);
  return g;
}
/** 채석장 자리마다 광석 빛깔 (번호 1~6) */
export const quarryOre = (n: number): Color => ORES[(n - 1) % ORES.length];

function quarryArt(): WorkArtOut {
  const z = QUARRY_ZONE;
  const pieces: WorkPiece[] = [];
  const free: WorkPiece[] = [];
  const lights: WorkLight[] = [];
  const glows: WorkArtOut["glows"] = [];
  pieces.push({ key: "q-ground", g: quarryGround(), x: QG_X0, y: Q.y0, ox: 0, oy: 0, depth: "ground" });
  pieces.push({ key: "q-cliff", g: cliffArt(), x: QUARRY_CLIFF.x - 6, y: QUARRY_CLIFF.y, ox: 0, oy: 0, depth: "ground" });
  // 왼쪽 난간 (데크 난간 충돌과 같은 자리 — 보이는 곳 = 막는 곳). 앞에 선 사람이 난간을 가리도록 윗변 깊이
  pieces.push({ key: "q-railL", g: quarryRail(), x: QUARRY_RAIL.x, y: QUARRY_RAIL.y0, ox: 4.5, oy: 2, depth: QUARRY_RAIL.y0 + 1 });
  for (const s of z.spots) pieces.push({ key: `q-rock${s.n}`, g: oreRock(s.n, quarryOre(s.n)), x: s.x + WORK_DX.quarry, y: s.y + 1, ox: 12, oy: 22, depth: s.y + 1 });
  pieces.push({ key: "q-sign", g: signBoard("quarry"), x: z.sign.x, y: z.sign.y, ox: 17, oy: 26, depth: z.sign.y });
  const bot = Q.y1 - 5;
  pieces.push({ key: "q-cart", g: oreCart(), x: Q.x0 + 16, y: bot, ox: 12, oy: 16, depth: bot });
  pieces.push({ key: "q-barrel", g: oreBarrel(), x: Q.x0 + 56, y: bot, ox: 15, oy: 23, depth: bot });
  pieces.push({ key: "q-pile", g: stonePile(), x: Q.x0 + 96, y: bot, ox: 11, oy: 12, depth: bot });
  const lan = seaLantern();
  for (const [x, y] of [[Q.x0 + 2, Q.y0 + 2], [Q.x0 + 54, Q.y0 + 2], [Q.x1 - 8, bot]] as const) {
    pieces.push({ key: "sea-worklamp", g: lan.g, x, y, ox: LAMP_PAD.sea.ox, oy: LAMP_PAD.sea.oy, depth: y });
    const lx = x - LAMP_PAD.sea.ox + lan.lamp[0];
    const ly = y - LAMP_PAD.sea.oy + lan.lamp[1];
    glows.push({ x: lx, y: ly, s: 0.55, a: 1 });
    lights.push({ x: lx, y: ly + 6, r: 58, a: 0.95 });
  }
  for (const [x, y] of [[1736, 494], [1744, 520], [1732, 550], [1746, 572]] as const) glows.push({ x, y, s: 0.18, a: 0.7 });
  lights.push({ x: (Q.x0 + Q.x1) / 2, y: (Q.y0 + Q.y1) / 2, r: 96, a: 0.6 });
  const pk = pickLeaning();
  for (const s of z.spots) free.push({ key: "q-free", g: pk, x: s.x + WORK_DX.quarry - 13, y: s.y + 1, ox: 6, oy: 15, depth: s.y + 1.5 });
  return { pieces, free, lights, glows };
}

// ═════════════ ③ 약초 텃밭 ═════════════
const SOILC = { hi: 0x9a7650, mid: 0x86643e, lo: 0x5e4430 };
const WOODC = { hi: 0xd2a66c, mid: 0xb08250, lo: 0x845e38 };
function gardenGround(z: WorkZone): { g: Grid; x: number; y: number } {
  const A = z.area;
  const ox = A.x - 10;
  const oy = A.y - 12;
  const W = A.w + 20;
  const H = 820 - oy;
  const g = new Grid(W, H);
  const r = rng(33);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const e = Math.min(x, y, W - 1 - x);
      const a = e < 6 ? 40 + e * 36 : 255;
      const v = fbm((x + ox) / 8, (y + oy) / 6);
      dot(g, x, y, v < 0.38 ? 0x8f8541 : v < 0.5 ? 0x9d8158 : v < 0.62 ? 0xa08359 : 0x8c7049, a);
      if (r() < 0.03 && e > 4) dot(g, x, y, [0xc1873c, 0xd8a040, 0xb86a30][Math.floor(r() * 3)], a);
    }
  for (let y = A.y - oy + 2; y < A.y + A.h - oy; y++)
    for (let x = A.x - ox + 2; x < A.x + A.w - ox - 1; x++) {
      const v = fbm((x + ox) / 5, (y + oy) / 4);
      g.set(x, y, v < 0.45 ? 0x8a6c48 : v < 0.6 ? 0x7e623e : 0x94744c);
    }
  for (let y = A.y - oy + 4; y < A.y + A.h - oy - 2; y += 6) {
    const x = A.x - ox + 3;
    g.rect(x, y, 5, 3, 0xc8a070);
    g.hline(x, x + 4, y, 0xe0c090);
    g.hline(x, x + 4, y + 2, 0x9a7650);
  }
  for (const s of z.spots) bed(g, s.x + WORK_DX.garden - ox, s.y - oy, s.n, s.n > 3);
  return { g, x: ox, y: oy };
}
function bed(g: Grid, cx: number, cy: number, n: number, logs: boolean): void {
  const x0 = Math.round(cx - 10);
  const x1 = Math.round(cx + 9);
  const y0 = Math.round(cy - 6);
  const y1 = Math.round(cy + 4);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || y === y0 || y === y1;
      g.set(x, y, edge ? (y === y0 ? WOODC.hi : y === y1 ? WOODC.lo : WOODC.mid) : (y - y0) % 3 === 1 ? SOILC.hi : (y - y0) % 3 === 2 ? SOILC.mid : SOILC.lo);
    }
  for (let x = x0; x <= x1; x++) dot(g, x, y1 + 1, 0x2c2018, 90);
  if (!logs) {
    [n % 3, (n + 1) % 3, (n + 2) % 3].forEach((k, i) => {
      const px = x0 + 4 + i * 6;
      const py = y0 + 5;
      if (k === 0) {
        g.vline(px, py - 3, py, 0x4a8a3a);
        g.set(px - 1, py - 1, 0x6aa848);
        g.set(px + 1, py - 2, 0x6aa848);
        g.set(px, py - 4, 0x9a7ad8);
        g.set(px - 1, py - 4, 0x8a6ac8);
        g.set(px + 1, py - 4, 0x8a6ac8);
        g.set(px, py - 5, 0xc8b0f0);
      } else if (k === 1) {
        for (const [dx, dy] of [[-1, -2], [1, -2], [0, -3], [-2, -1], [2, -1]] as const) g.set(px + dx, py + dy, 0x5aa040);
        g.set(px, py - 1, 0x3a7a2a);
        g.set(px, py - 4, 0xe83a3a);
        g.set(px + 1, py - 4, 0xc82a2a);
      } else for (const [dx, dy] of [[0, -1], [0, -2], [-1, -2], [1, -3], [-1, -3], [0, -4]] as const) g.set(px + dx, py + dy, dy < -2 ? 0xa8d080 : 0x7aa858);
      g.set(px, py, 0x3a2a1a);
    });
  } else {
    for (const [ly, sh] of [[y0 + 2, 0], [y0 + 6, 2]] as const) {
      for (let x = x0 + 1; x <= x1 - 1; x++) {
        g.set(x, ly, (x + sh) % 5 === 0 ? 0x9a7048 : 0x8a6440);
        g.set(x, ly + 1, (x + sh) % 3 === 0 ? 0x6e4e30 : 0x7a5836);
        g.set(x, ly + 2, 0x4a3420);
      }
      g.set(x0 + 1, ly, 0xe8c890);
      g.set(x0 + 1, ly + 1, 0xd0a870);
      g.set(x0 + 1, ly + 2, 0xa88050);
      for (const mx of [x0 + 5 + sh, x0 + 10 + sh, x1 - 4]) {
        g.set(mx - 1, ly - 1, 0x8a4a26);
        g.set(mx + 1, ly - 1, 0x8a4a26);
        g.set(mx, ly - 2, 0xc8844c);
        g.set(mx - 1, ly - 2, 0xa85e30);
        g.set(mx + 1, ly - 2, 0xa85e30);
        g.set(mx, ly - 1, 0xf4e2c8);
        g.set(mx, ly, 0xe8d8b8);
      }
    }
  }
  tag(g, cx + 6, y0 - 3, n, 0xfff0d8, 0x845e38, 0x6e4a26, 0x2c2018);
}
function hoeLeaning(): Grid {
  const g = new Grid(16, 17);
  line(g, 3, 15, 8, 2, 0xa8783e);
  for (const [x, y] of [[8, 2], [9, 2], [10, 3], [10, 4], [9, 4]] as const) g.set(x, y, 0xb8c0cc);
  g.set(9, 3, 0xeef2f6);
  g.rect(8, 11, 7, 4, 0xc8a064);
  g.hline(8, 14, 11, 0xe0c088);
  g.hline(8, 14, 13, 0xa8803e);
  g.set(10, 10, 0x6aa848);
  g.set(12, 10, 0x9a7ad8);
  g.outline(CAMP_OUT);
  return g;
}
function fenceH(len: number, gapFrom = -1, gapTo = -1): Grid {
  const g = new Grid(len + 4, 13);
  for (let x = 1; x <= len + 1; x++) {
    if (x >= gapFrom && x <= gapTo) continue;
    g.set(x, 4, WOODC.hi);
    g.set(x, 5, WOODC.mid);
    g.set(x, 8, WOODC.hi);
    g.set(x, 9, WOODC.mid);
  }
  for (let x = 1; x <= len + 1; x += 8) {
    if (x > gapFrom && x < gapTo) continue;
    g.rect(x, 2, 2, 9, WOODC.lo);
    g.set(x, 2, WOODC.hi);
  }
  if (gapFrom > 0) {
    g.rect(gapFrom - 2, 1, 2, 10, WOODC.lo);
    g.rect(gapTo + 1, 1, 2, 10, WOODC.lo);
  }
  g.outline(CAMP_OUT);
  return g;
}
function fenceV(len: number): Grid {
  const g = new Grid(7, len + 10);
  g.vline(2, 3, len + 4, WOODC.hi);
  g.vline(4, 6, len + 7, WOODC.lo);
  for (let y = 0; y <= len; y += 10) {
    g.rect(2, y + 1, 3, 7, WOODC.lo);
    g.rect(2, y + 1, 3, 2, WOODC.hi);
  }
  g.outline(CAMP_OUT);
  return g;
}
function gardenSign(): Grid {
  const g = new Grid(32, 28);
  g.rect(6, 12, 3, 13, 0x845e38);
  g.rect(23, 12, 3, 13, 0x845e38);
  g.rect(2, 2, 28, 12, 0xd2a66c);
  g.hline(2, 29, 2, 0xe8c890);
  g.hline(2, 29, 13, 0x9a7048);
  for (let x = 4; x < 28; x += 6) g.vline(x, 3, 12, 0xc0945c);
  g.vline(10, 6, 11, 0x4a8a3a);
  g.set(9, 6, 0x7ac848);
  g.set(8, 5, 0x7ac848);
  g.set(11, 6, 0x9ad070);
  g.set(12, 5, 0x9ad070);
  for (const [x, y, c] of [[16, 7, 0xd65632], [17, 6, 0xd65632], [18, 6, 0xe87a52], [19, 7, 0xd65632], [15, 8, 0xb84420], [20, 8, 0xb84420], [17, 9, 0xf0e4c8], [18, 9, 0xf0e4c8], [17, 10, 0xf0e4c8], [18, 10, 0xe0d0b0], [17, 7, 0xfff0e0]] as const) g.set(x, y, c);
  for (let x = 16; x <= 19; x++) g.set(x, 8, x === 17 ? 0xfff0e0 : 0xd65632);
  g.set(24, 6, 0x9a7ad8);
  g.set(25, 7, 0x9a7ad8);
  g.set(23, 7, 0x9a7ad8);
  g.set(24, 7, 0xc8b0f0);
  g.vline(24, 8, 11, 0x4a8a3a);
  g.outline(CAMP_OUT);
  shadowEllipse(g, 16, 25.5, 12, 1.3, 55);
  return g;
}

function gardenArt(): WorkArtOut {
  const z = GARDEN_ZONE;
  const A = z.area;
  const pieces: WorkPiece[] = [];
  const free: WorkPiece[] = [];
  const lights: WorkLight[] = [];
  const glows: WorkArtOut["glows"] = [];
  const gr = gardenGround(z);
  pieces.push({ key: "g-ground", g: gr.g, x: gr.x, y: gr.y, ox: 0, oy: 0, depth: "ground" });
  // 위 울타리: 문(왼쪽 22px) 비움
  pieces.push({ key: "g-fenceT", g: fenceH(A.w, 2, 22), x: A.x - 1, y: A.y, ox: 0, oy: 10, depth: A.y });
  pieces.push({ key: "g-fenceB", g: fenceH(A.w), x: A.x - 1, y: A.y + A.h, ox: 0, oy: 10, depth: A.y + A.h });
  const side = fenceV(A.h - 8);
  pieces.push({ key: "g-fenceV", g: side, x: A.x, y: A.y + 2, ox: 3, oy: 0, depth: A.y + 2 });
  pieces.push({ key: "g-fenceV", g: side, x: A.x + A.w + 1, y: A.y + 2, ox: 3, oy: 0, depth: A.y + 2 });
  pieces.push({ key: "g-sign", g: gardenSign(), x: z.sign.x, y: z.sign.y, ox: 16, oy: 26, depth: z.sign.y });
  const lan = campLantern();
  for (const [x, y] of [[A.x + 30, A.y], [A.x + A.w + 1, A.y + 2]] as const) {
    pieces.push({ key: "camp-worklamp", g: lan.g, x, y, ox: LAMP_PAD.camp.ox, oy: LAMP_PAD.camp.oy, depth: y });
    const lx = x - LAMP_PAD.camp.ox + lan.lamp[0];
    const ly = y - LAMP_PAD.camp.oy + lan.lamp[1];
    glows.push({ x: lx, y: ly, s: 0.55, a: 1 });
    lights.push({ x: lx, y: ly + 8, r: 60, a: 0.95 });
  }
  lights.push({ x: A.x + A.w / 2, y: A.y + A.h / 2, r: 84, a: 0.6 });
  const hl = hoeLeaning();
  for (const s of z.spots) free.push({ key: "g-free", g: hl, x: s.x + 2, y: s.y + 1, ox: 6, oy: 15, depth: s.y + 0.5 });
  return { pieces, free, lights, glows };
}

const ARTS: Record<WorkZoneId, () => WorkArtOut> = { dig: digArt, quarry: quarryArt, garden: gardenArt };
const artCache = new Map<WorkZoneId, WorkArtOut>();
/** 일터 그림 묶음 (한 번만 그린다) */
export function workZoneArt(id: WorkZoneId): WorkArtOut {
  let a = artCache.get(id);
  if (!a) {
    a = ARTS[id]();
    artCache.set(id, a);
  }
  return a;
}

// ═════════════ 일하는 동작 (도구 + 손 + 효과, 아바타 위에 얹는다) ═════════════
/** 동작 한 장 크기 · 그 안의 발바닥 자리 (일감은 오른쪽 WORK_DX) */
export const WORK_FW = 64;
export const WORK_FH = 66;
export const WORK_FX = 22;
export const WORK_FY = 57;
/** 기준 몸(두건)의 손 자리 — 다른 몸은 손 자리 차이만큼 그림을 옮겨 얹는다 (avatarCore handAnchor) */
export const WORK_HAND_REF = { dx: 4.5, up: 6 } as const;

type ToolKind = "pick" | "shovel" | "hoe";
const ZONE_TOOL: Record<WorkZoneId, ToolKind> = { dig: "shovel", quarry: "pick", garden: "hoe" };
const TOOL_LEN: Record<ToolKind, number> = { pick: 9, shovel: 8, hoe: 10 };
const WOOD_T = { mid: 0xa8783e, lo: 0x6e4a26 };
const IRON = { hi: 0xeef2f6, mid: 0xb8c0cc, lo: 0x6e7684 };
type Pose = { dx: number; dy: number; gx: number; gy: number; deg: number; load?: boolean; swoosh?: number };
export const WORK_POSES: Record<WorkZoneId, readonly Pose[]> = {
  quarry: [
    { dx: 0, dy: 0, gx: 1, gy: 0, deg: -62 },
    { dx: -1, dy: -1, gx: 0, gy: -2, deg: -98 },
    { dx: 0, dy: -1, gx: 2, gy: -1, deg: -42, swoosh: -98 },
    { dx: 1, dy: 0, gx: 3, gy: -2, deg: -10, swoosh: -42 },
    { dx: 1, dy: 0, gx: 3, gy: -2, deg: -24 },
    { dx: 0, dy: 0, gx: 2, gy: 0, deg: -40 },
  ],
  dig: [
    { dx: 1, dy: 0, gx: 2, gy: 0, deg: 62 },
    { dx: 1, dy: -1, gx: 2, gy: 0, deg: 70 },
    { dx: 0, dy: 0, gx: 1, gy: 0, deg: 24, load: true },
    { dx: 0, dy: -1, gx: 1, gy: -1, deg: -34, load: true, swoosh: 24 },
    { dx: 0, dy: 0, gx: 1, gy: -1, deg: -18 },
    { dx: 0, dy: 0, gx: 2, gy: 0, deg: 34 },
  ],
  garden: [
    { dx: -1, dy: -1, gx: 0, gy: -2, deg: -96 },
    { dx: 0, dy: -1, gx: 1, gy: -1, deg: -50, swoosh: -96 },
    { dx: 1, dy: 0, gx: 3, gy: -1, deg: 26, swoosh: -50 },
    { dx: 1, dy: 0, gx: 3, gy: 0, deg: 30 },
    { dx: 0, dy: 0, gx: 2, gy: 0, deg: 40 },
    { dx: 0, dy: 0, gx: 1, gy: 0, deg: -24 },
  ],
};
/** 프레임마다 ms (한 바퀴 약 0.8초 — 「우당탕」) */
export const WORK_FRAME_MS: Record<WorkZoneId, readonly number[]> = {
  quarry: [130, 170, 80, 180, 130, 130],
  dig: [150, 130, 140, 100, 160, 140],
  garden: [160, 90, 150, 150, 140, 120],
};
const SAND0 = [0xf6e6c8, 0xe2c79e, 0xc4a27a];
const SOIL0 = [0xa07a50, 0x6e5034, 0x4e3824];
// 11/30 겨울·크리스마스판: 발굴 현장·텃밭은 눈을 퍼 올린다 (흰 눈 + 모래·흙 조금). 채석장은 돌가루·부스러기 그대로 (먼지만 눈빛)
const SAND_SNOW = [SNOW.hi, SNOW.mid, 0xe2c79e];
const SOIL_SNOW = [SNOW.hi, SNOW.lo, 0x6e5034];
let SAND = SAND0;
let SOIL = SOIL0;
let DUST_G: Color = 0xd8c098;
const ROCK = [0xeef2f4, 0xb3bec7, 0x7c8a98];
const PAW = 0xf6eedc;

function handle(g: Grid, x0: number, y0: number, x1: number, y1: number): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  const dx = (x1 - x0) / n;
  const dy = (y1 - y0) / n;
  const ox = Math.abs(dx) > Math.abs(dy) ? 0 : 1;
  const oy = Math.abs(dx) > Math.abs(dy) ? 1 : 0;
  for (let i = 0; i <= n; i++) {
    dot(g, x0 + dx * i, y0 + dy * i, WOOD_T.mid);
    dot(g, x0 + dx * i + ox, y0 + dy * i + oy, WOOD_T.lo);
  }
}
/** 도구를 그리고 끝(곡괭이는 아래 뾰족 끝, 삽·괭이는 날 끝) 자리를 돌려준다. g가 null이면 자리만 */
function tool(g: Grid | null, kind: ToolKind, hx: number, hy: number, deg: number, load?: Color): [number, number] {
  const len = TOOL_LEN[kind];
  const r = (deg * Math.PI) / 180;
  const ux = Math.cos(r);
  const uy = Math.sin(r);
  const ex = hx + ux * len;
  const ey = hy + uy * len;
  const px = -uy;
  const py = ux;
  const tip: [number, number] = kind === "pick" ? [ex + px * 5 - ux, ey + py * 5 - uy] : kind === "shovel" ? [ex + ux * 4, ey + uy * 4] : [ex + px * 4, ey + py * 4];
  if (!g) return tip;
  handle(g, hx - ux * 2, hy - uy * 2, ex, ey);
  if (kind === "pick") {
    for (let t = -4; t <= 5; t++) {
      const bend = Math.abs(t) > 3 ? (t > 0 ? -1 : -0.6) : 0;
      const cx = ex + px * t + ux * bend;
      const cy = ey + py * t + uy * bend;
      dot(g, cx, cy, Math.abs(t) <= 1 ? IRON.lo : IRON.mid);
      if (Math.abs(t) <= 3) dot(g, cx + ux, cy + uy, IRON.hi);
    }
  } else if (kind === "shovel") {
    for (let s = 0; s <= 4; s++)
      for (let t = -2; t <= 2; t++) {
        if (Math.abs(t) > (s === 4 ? 1 : 2)) continue;
        dot(g, ex + ux * s + px * t, ey + uy * s + py * t, t === -2 || s === 0 ? IRON.lo : t <= 0 ? IRON.mid : IRON.hi);
      }
    if (load !== undefined)
      for (let t = -2; t <= 2; t++) {
        dot(g, ex + ux * 2 + px * t - py, ey + uy * 2 + py * t + px, load);
        if (Math.abs(t) < 2) dot(g, ex + ux * 2 + px * t - py * 2, ey + uy * 2 + py * t + px * 2, lighten(load, 0.15));
      }
  } else {
    for (let t = 0; t <= 4; t++)
      for (let w = -1; w <= 1; w++) dot(g, ex + px * t + ux * w, ey + py * t + uy * w, w === -1 ? IRON.hi : w === 0 ? IRON.mid : IRON.lo);
  }
  return tip;
}
function paw(g: Grid, x: number, y: number, c: Color): void {
  for (const [dx, dy] of [[-1, 0], [2, 0], [-1, 1], [2, 1], [0, -1], [1, -1], [0, 2], [1, 2]] as const) dot(g, x + dx, y + dy, darken(c, 0.55));
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) dot(g, x + dx, y + dy, dx === 0 && dy === 0 ? lighten(c, 0.5) : c);
}
function chip(g: Grid, x: number, y: number, c: Color, big = false): void {
  dot(g, x, y, c);
  if (big) {
    dot(g, x + 1, y, darken(c, 0.25));
    dot(g, x, y - 1, lighten(c, 0.3));
    dot(g, x + 1, y - 1, c);
  }
}
function grip(z: WorkZoneId, i: number): [number, number] {
  const p = WORK_POSES[z][i];
  return [WORK_FX + WORK_HAND_REF.dx + p.gx + p.dx, WORK_FY - WORK_HAND_REF.up + p.gy + p.dy];
}
function tipOf(z: WorkZoneId, i: number): [number, number] {
  const [hx, hy] = grip(z, i);
  return tool(null, ZONE_TOOL[z], hx, hy, WORK_POSES[z][i].deg);
}
/** 일하는 동작 i번째 (0~5). ore = 채석장 그 자리 광석 빛깔 (부스러기). snow = 겨울·크리스마스판 (튀는 게 눈) */
export function workToolFrame(z: WorkZoneId, i: number, ore: Color = ORES[0], snow = false): Grid {
  SAND = snow ? SAND_SNOW : SAND0;
  SOIL = snow ? SOIL_SNOW : SOIL0;
  DUST_G = snow ? SNOW.mid : 0xd8c098;
  try {
    return toolFrame(z, i, ore, snow);
  } finally {
    SAND = SAND0;
    SOIL = SOIL0;
    DUST_G = 0xd8c098;
  }
}
function toolFrame(z: WorkZoneId, i: number, ore: Color, snow: boolean): Grid {
  const g = new Grid(WORK_FW, WORK_FH);
  const p = WORK_POSES[z][i];
  const [hx, hy] = grip(z, i);
  // 뒤쪽 먼지 (사람 뒤에 깔린다 — 화면은 이 그림을 사람 앞에 얹으니 흐리게)
  if (z === "dig") {
    const [x, y] = tipOf(z, 0);
    if (i === 0) puff(g, x, y - 2, 3, SAND[0], 150);
    if (i === 1) {
      puff(g, x - 2, y - 2, 3.5, SAND[0], 120);
      puff(g, x + 3, y - 3, 2.5, SAND[1], 110);
    }
  } else if (z === "garden" && i >= 3) {
    const [x, y] = tipOf(z, 2);
    puff(g, x + 1, y - 2, 2.5 + (i - 3) * 1.3, DUST_G, (snow ? 170 : 140) - (i - 3) * 40);
  } else if (z === "quarry" && i >= 4) {
    const [x, y] = tipOf(z, 3);
    puff(g, x + 2, y + 2, 3 + (i - 4) * 1.6, snow ? SNOW.hi : 0xe4e8ee, 140 - (i - 4) * 50);
  }
  if (p.swoosh !== undefined) {
    const R = 12;
    for (let k = 0; k <= 10; k++) {
      const rr = ((p.swoosh + ((p.deg - p.swoosh) * k) / 10) * Math.PI) / 180;
      const a = 40 + (k / 10) * 130;
      dot(g, hx + Math.cos(rr) * R, hy + Math.sin(rr) * R, 0xffffff, a);
      if (k > 5) dot(g, hx + Math.cos(rr) * (R - 1), hy + Math.sin(rr) * (R - 1), 0xffffff, a * 0.5);
    }
  }
  tool(g, ZONE_TOOL[z], hx, hy, p.deg, p.load ? (z === "dig" ? SAND[1] : SOIL[1]) : undefined);
  const r = (p.deg * Math.PI) / 180;
  paw(g, hx - Math.cos(r) * 3 - 0.5, hy - Math.sin(r) * 3 - 0.5, darken(PAW, 0.14));
  paw(g, hx - 0.5, hy - 0.5, PAW);
  frontFx(g, z, i, ore);
  return g;
}
function frontFx(g: Grid, z: WorkZoneId, i: number, ore: Color): void {
  if (z === "quarry") {
    const [x, y] = tipOf(z, 3);
    if (i === 3) {
      star(g, x + 1, y - 2, 4, 0xfff0a0);
      chip(g, x - 3, y - 5, ROCK[1], true);
      chip(g, x + 4, y - 6, ore, true);
      chip(g, x - 4, y - 1, ROCK[2]);
      chip(g, x + 5, y - 2, ROCK[0]);
      dot(g, x + 3, y - 8, 0xffe080, 230);
      dot(g, x - 1, y - 8, 0xffffff, 230);
    } else if (i === 4) {
      chip(g, x - 7, y - 8, ROCK[1], true);
      chip(g, x + 7, y - 10, ore, true);
      chip(g, x - 9, y - 3, ROCK[2], true);
      chip(g, x + 10, y - 4, ROCK[0]);
      chip(g, x + 2, y - 12, lighten(ore, 0.35));
      dot(g, x + 5, y - 13, 0xffe080, 160);
      dot(g, x - 4, y - 12, 0xfff6d0, 140);
    } else if (i === 5) {
      chip(g, x - 10, y + 1, ROCK[1], true);
      chip(g, x + 12, y, ore, true);
      chip(g, x - 12, y + 5, ROCK[2]);
      chip(g, x + 14, y + 4, ROCK[0]);
    }
  } else if (z === "dig") {
    const [x, y] = tipOf(z, 3);
    if (i === 3) for (let k = 0; k < 6; k++) chip(g, x + 1 + k, y + (k % 2), SAND[k % 3], k % 2 === 0);
    else if (i === 4)
      for (let k = 0; k < 12; k++) {
        const t = k / 11;
        chip(g, x + 2 + t * 13, y - 1 - Math.sin(t * Math.PI) * 5 + t * 10, SAND[k % 3], k % 3 === 0);
      }
    else if (i === 5) {
      const hx = WORK_FX + WORK_DX.dig + 10;
      puff(g, hx, WORK_FY - 3, 3.5, SAND[0], 150);
      chip(g, hx - 4, WORK_FY - 7, SAND[1], true);
      chip(g, hx + 4, WORK_FY - 6, SAND[2]);
      chip(g, hx + 1, WORK_FY - 9, SAND[0]);
    }
  } else {
    const [x, y] = tipOf(z, 2);
    if (i === 2) {
      chip(g, x - 2, y - 3, SOIL[0], true);
      chip(g, x + 3, y - 4, SOIL[1]);
      chip(g, x + 5, y - 2, 0x7ab848);
    } else if (i === 3) {
      chip(g, x - 4, y - 7, SOIL[0], true);
      chip(g, x + 4, y - 8, SOIL[1], true);
      chip(g, x + 7, y - 4, 0x7ab848, true);
      chip(g, x - 6, y - 3, SOIL[2]);
      chip(g, x + 1, y - 10, 0x9ad070);
    } else if (i === 4) {
      chip(g, x - 8, y - 2, SOIL[0], true);
      chip(g, x + 8, y - 3, SOIL[1], true);
      chip(g, x + 11, y, 0x7ab848);
      chip(g, x - 9, y + 1, SOIL[2]);
    }
  }
}
