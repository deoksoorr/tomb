// 12/5 달물결 심해 잠수 정류장 그림 (시안 station2 그대로 옮김 — ~/Desktop/목요일작업/심해시안/v4/work_sel/station2.js).
// 선착장 끝 데크 동쪽(오른쪽) 물 위 발판: 노랑·검정 안전 테 철판 · 놋쇠 잠수종과 노랑 문틀 기중기 · 깊은 물이 보이는 잠수 구멍 ·
// 투구 그림 둥근 표지판과 시간표 · 대기 벤치 · 산소통 · 등불 둘 · (크리스마스) 눈·선물 상자·트리·전구.
// 원점 = 그림 왼쪽 위 (월드 STATION_X0, STATION_Y0). 층을 나눠 굽는다: floor / gantry / sign / tree / rack / lampPosts / bell(닫힘·열림)

export const STATION_X0 = 900;
export const STATION_Y0 = 688;

type Rgb = number;
const rgb = (c: Rgb) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  const A = rgb(a);
  const B = rgb(b);
  return (Math.round(A[0] + (B[0] - A[0]) * t) << 16) | (Math.round(A[1] + (B[1] - A[1]) * t) << 8) | Math.round(A[2] + (B[2] - A[2]) * t);
};
const hash = (x: number, y: number, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** 0xRRGGBBAA 칸 (시안 도구와 같은 테두리 규칙) */
class G {
  readonly px: Uint32Array;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.px = new Uint32Array(w * h);
  }
  set(x: number, y: number, c: Rgb, a = 255): void {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = ((c << 8) | a) >>> 0;
  }
  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.px[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, c: Rgb): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  hl(x0: number, x1: number, y: number, c: Rgb): void {
    for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  vl(x: number, y0: number, y1: number, c: Rgb): void {
    for (let y = y0; y <= y1; y++) this.set(x, y, c);
  }
  circ(cx: number, cy: number, r: number, c: Rgb): void {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) this.set(x, y, c);
  }
  outline(k = 0.42): this {
    const W = this.w;
    const H = this.h;
    const src = this.px.slice();
    const lum = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if ((src[y * W + x] & 255) !== 0) continue;
        let best = -1;
        let bl = 1e9;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const v = src[ny * W + nx];
          if ((v & 255) < 200) continue;
          const c = v >>> 8;
          const l = lum(c);
          if (l < bl) {
            bl = l;
            best = c;
          }
        }
        if (best < 0) continue;
        this.px[y * W + x] = ((mix(mix(best, 0, k), 0x16121a, 0.3) << 8) | 254) >>> 0;
      }
    return this;
  }
  canvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.w;
    c.height = this.h;
    const x = c.getContext("2d")!;
    const id = x.createImageData(this.w, this.h);
    for (let i = 0; i < this.px.length; i++) {
      const v = this.px[i];
      id.data[i * 4] = v >>> 24;
      id.data[i * 4 + 1] = (v >>> 16) & 255;
      id.data[i * 4 + 2] = (v >>> 8) & 255;
      id.data[i * 4 + 3] = v & 255;
    }
    x.putImageData(id, 0, 0);
    return c;
  }
}

export type StationArt = {
  W: number;
  H: number;
  floor: HTMLCanvasElement;
  gantry: HTMLCanvasElement;
  sign: HTMLCanvasElement;
  tree: HTMLCanvasElement;
  rack: HTMLCanvasElement;
  lampPosts: HTMLCanvasElement;
  bellClosed: HTMLCanvasElement;
  bellOpen: HTMLCanvasElement;
  /** 크리스마스 전구 [x, y, 색] (그림 좌표) */
  bulbs: [number, number, number][];
  /** 등불 빛 자리 (그림 좌표) */
  lamps: [number, number][];
  /** 잠수 구멍 [cx, cy, rx, ry] · 기중기 도르래 · 표지판 가운데 · 발판 [l, t, r, b] */
  pool: [number, number, number, number];
  pulley: [number, number];
  signC: [number, number];
  deck: [number, number, number, number];
};

export function stationArt(xmas: boolean): StationArt {
  const W = 104;
  const H = 112;
  const DT = 44;
  const DB = 98;
  const DL = 20;
  const DR = 100;
  const MX = 72;
  const MY = 76;
  const MRX = 14;
  const MRY = 10;
  const WOOD = [0xf1d3a6, 0xe5c191, 0xd6ad7c, 0xc39869, 0xae845b];
  const snow = (g: G, pts: [number, number, number, number][]) => {
    for (const [sx, sy, rw, rh] of pts)
      for (let y = -rh; y <= rh; y++)
        for (let x = -rw; x <= rw; x++)
          if ((x / rw) ** 2 + (y / rh) ** 2 <= 1 - hash(sx + x, sy + y, 9) * 0.35) {
            const c = g.get(sx + x, sy + y);
            if ((c & 255) === 255) g.set(sx + x, sy + y, y < 0 ? 0xffffff : 0xe4eef8);
          }
  };
  const inDeck = (x: number, y: number) => {
    const r = 8;
    const cx = Math.min(Math.max(x, DL + r), DR - r);
    const cy = Math.min(Math.max(y, DT + r), DB - r);
    return Math.hypot(x - cx, y - cy) <= r;
  };
  const inPool = (x: number, y: number, pad = 0) => ((x - MX) / (MRX + pad)) ** 2 + ((y - MY) / (MRY + pad)) ** 2 <= 1;

  // ── floor ──
  const f = new G(W, H);
  for (let y = 52; y < 64; y++) for (let x = 0; x < DL + 4; x++) f.set(x, y, x % 4 === 3 ? WOOD[3] : y === 52 ? WOOD[0] : y === 63 ? WOOD[3] : WOOD[1]);
  f.rect(0, 64, DL + 4, 2, WOOD[4]);
  f.rect(0, 66, DL + 4, 1, 0x8a6a4a);
  for (const x of [5, 13]) {
    f.rect(x, 48, 2, 6, 0x8a6a4a);
    f.set(x, 48, 0xc8a070);
    f.rect(x, 62, 2, 6, 0x8a6a4a);
    f.set(x, 62, 0xc8a070);
  }
  f.hl(2, 20, 49, 0xe8e0d0);
  f.hl(2, 20, 63, 0xe8e0d0);
  for (let y = DT; y < DB; y++)
    for (let x = DL; x < DR; x++)
      if (inDeck(x + 0.5, y + 0.5)) {
        const edge = !inDeck(x + 0.5 - 3, y + 0.5) || !inDeck(x + 3.5, y + 0.5) || !inDeck(x + 0.5, y - 2.5) || !inDeck(x + 0.5, y + 3.5);
        let c: number;
        if (edge) c = (x + y) >> 2 & 1 ? 0xf2c84a : 0x34343f;
        else {
          const k = (y - DT) % 8;
          c = k === 7 ? 0x4a7a84 : k === 0 ? 0x8cc4c4 : hash(x, y, 5) < 0.06 ? 0x5f949a : 0x6eaaae;
          if ((x - DL) % 16 === 0) c = 0x4a7a84;
        }
        f.set(x, y, c);
      }
  for (let y = 52; y < 64; y++) for (let x = DL; x < DL + 4; x++) f.set(x, y, x % 4 === 3 ? WOOD[3] : WOOD[1]);
  for (let y = DT + 4; y < DB - 3; y += 8) for (let x = DL + 8; x < DR - 4; x += 16) f.set(x, y, 0xb8e0dc);
  for (let x = DL + 4; x < DR - 4; x++) {
    f.set(x, DB, 0x3e6a72);
    f.set(x, DB + 1, 0x3e6a72);
    f.set(x, DB + 2, 0x2c4e58);
  }
  for (let i = 0; i < 7; i++) {
    const x = DL + 4 + i * 11;
    f.rect(x, DB + 1, 8, 6, i % 2 ? 0xf6efe0 : 0xf07a4a);
    f.hl(x + 1, x + 6, DB + 1, i % 2 ? 0xffffff : 0xffa070);
    f.hl(x, x + 7, DB + 6, i % 2 ? 0xc8c0b0 : 0xc05838);
  }
  for (const ax of [28, 38, 48])
    for (let k = 0; k < 4; k++) {
      const xx = ax + 3 - k;
      f.set(xx, 58 - k, 0xf6d04a);
      f.set(xx, 58 + k, 0xf6d04a);
      f.set(xx + 1, 58 - k, 0xf6d04a);
      f.set(xx + 1, 58 + k, 0xf6d04a);
    }
  for (let y = MY - MRY - 4; y <= MY + MRY + 4; y++)
    for (let x = MX - MRX - 4; x <= MX + MRX + 4; x++) {
      const d = Math.hypot((x + 0.5 - MX) / MRX, (y + 0.5 - MY) / MRY);
      if (d <= 1) f.set(x, y, d < 0.45 ? 0x08142c : d < 0.72 ? 0x0f2a52 : d < 0.9 ? 0x184476 : 0x246496);
      else if (d <= 1.22) f.set(x, y, (((Math.atan2(y - MY, x - MX) * 6) / Math.PI + 12) | 0) % 2 ? 0xf2c84a : 0x26262e);
    }
  for (const [bx, by] of [
    [39, 83],
    [44, 83],
  ]) {
    f.rect(bx, by, 3, 4, 0xf6efe0);
    f.set(bx + 1, by + 4, 0xf6efe0);
  }
  f.rect(24, 88, 16, 3, WOOD[1]);
  f.hl(24, 39, 88, WOOD[0]);
  f.rect(25, 91, 2, 3, 0x5a4a3a);
  f.rect(37, 91, 2, 3, 0x5a4a3a);
  f.rect(24, 85, 16, 2, WOOD[2]);
  if (xmas) {
    for (const [gx, gy, c, rb] of [
      [42, 88, 0xd83838, 0xf6d04a],
      [47, 90, 0x3a8ad8, 0xf6efe0],
      [43, 93, 0x3aa858, 0xe83a3a],
    ]) {
      f.rect(gx, gy, 5, 4, c);
      f.vl(gx + 2, gy, gy + 3, rb);
      f.hl(gx, gx + 4, gy + 1, rb);
      f.set(gx + 1, gy - 1, rb);
      f.set(gx + 3, gy - 1, rb);
    }
    snow(f, [
      [28, 50, 6, 2],
      [60, 94, 8, 2],
      [92, 64, 5, 2],
      [40, 70, 4, 1],
      [86, 48, 5, 2],
      [24, 88, 4, 1],
    ]);
    for (let i = 0; i < 16; i++) {
      const x = DL + 6 + Math.floor(hash(i, 3, 1) * 72);
      const y = DT + 4 + Math.floor(hash(i, 4, 1) * 46);
      if (!inPool(x, y, 3) && inDeck(x, y)) f.rect(x, y, 2, 1, 0xf4fbff);
    }
    for (let x = 0; x < DL + 2; x += 3) f.set(x, 52, 0xffffff);
  }
  f.outline();

  // ── gantry (노랑 A형 문틀) ──
  const gt = new G(W, H);
  const Y = 0xf0b83a;
  const YD = 0xc0862a;
  const YL = 0xffd870;
  for (const lx of [53, 88]) {
    gt.rect(lx, 24, 3, 66, Y);
    gt.vl(lx + 2, 24, 89, YD);
    gt.vl(lx, 24, 89, YL);
    gt.rect(lx - 2, 88, 7, 3, 0x3e3e4a);
  }
  gt.rect(48, 20, 49, 5, Y);
  gt.hl(48, 96, 20, YL);
  gt.hl(48, 96, 24, YD);
  for (let x = 50; x < 96; x += 6) gt.set(x, 22, YD);
  for (let i = 0; i < 9; i++) {
    gt.set(56 + i, 33 - i, YD);
    gt.set(87 - i, 33 - i, YD);
  }
  gt.circ(72, 27, 3, 0x5a5a68);
  gt.set(72, 27, 0xd8d8e0);
  gt.rect(70, 24, 5, 2, 0x4a4a58);
  gt.rect(47, 17, 3, 3, 0xe84a3a);
  gt.rect(95, 17, 3, 3, 0xe84a3a);
  if (xmas) {
    gt.hl(48, 96, 19, 0xffffff);
    gt.hl(49, 95, 18, 0xeef6ff);
    gt.hl(52, 54, 23, 0xffffff);
  }
  gt.outline();
  const bulbs: [number, number, number][] = [];
  if (xmas) {
    const cols = [0xff5a5a, 0xffd84a, 0x5ad8ff, 0x7aff8a];
    for (let i = 0; i < 11; i++) {
      const x = (50 + i * 4.4) | 0;
      const y = 26 + Math.round(Math.sin(i * 0.95) * 1) + (i % 2);
      gt.set(x, y, cols[i % 4]);
      bulbs.push([x, y, cols[i % 4]]);
    }
  }

  // ── sign (둥근 판에 잠수 투구 + 시간표) ──
  const sg = new G(W, H);
  const PX = 30;
  sg.rect(PX, 20, 2, 35, 0x9aa4b0);
  sg.vl(PX, 20, 54, 0xd0d8e0);
  sg.rect(PX - 2, 53, 6, 2, 0x4a4a58);
  sg.circ(PX + 1, 13, 9, 0x2a74c8);
  sg.circ(PX + 1, 13, 7.6, 0x3a8ae0);
  sg.circ(PX + 1, 12, 4.2, 0xf6f6f6);
  sg.circ(PX + 1, 12, 2.2, 0x2a74c8);
  sg.rect(PX - 3, 16, 9, 2, 0xf6f6f6);
  sg.set(PX + 1, 10, 0xd8eeff);
  sg.rect(PX - 9, 26, 20, 13, 0xf6efe0);
  sg.rect(PX - 9, 26, 20, 3, 0x2a74c8);
  for (let i = 0; i < 4; i++) {
    sg.hl(PX - 7, PX + 2 + (i % 2) * 4, 31 + i * 2, 0x6a7a8a);
    sg.set(PX + 8, 31 + i * 2, i === 0 ? 0xe85a4a : 0x6a7a8a);
  }
  if (xmas) {
    for (let x = PX - 6; x <= PX + 8; x++) sg.set(x, 4 + (Math.abs(x - PX - 1) > 5 ? 1 : 0), 0xffffff);
    sg.hl(PX - 9, PX + 10, 25, 0xffffff);
    for (let y = 40; y <= 51; y++)
      for (let x = PX - 5; x <= PX + 7; x++) {
        const d = Math.hypot(x + 0.5 - (PX + 1), y + 0.5 - 46);
        if (d <= 4.6 && d >= 2.3) sg.set(x, y, (x + y) % 3 ? 0x2e7a46 : 0x3e9a5a);
      }
    sg.set(PX - 2, 43, 0xe83a3a);
    sg.set(PX + 4, 48, 0xe83a3a);
    sg.set(PX + 3, 42, 0xf2c84a);
    sg.rect(PX, 50, 3, 2, 0xd83038);
  }
  sg.outline();

  // ── tree (발판 뒤 오른쪽 모서리 — 크리스마스) ──
  const tr = new G(W, H);
  if (xmas) {
    const TX = 94;
    for (let y = 32; y < 54; y++) {
      const hw = Math.floor((y - 32) * 0.34) + 1 - ((y - 32) % 6 === 0 ? 1 : 0);
      for (let x = TX - hw; x <= TX + hw; x++) tr.set(x, y, x < TX - hw / 3 ? 0x3e9a5a : x > TX + hw / 3 ? 0x1e5a36 : 0x2e7a46);
    }
    tr.rect(TX - 1, 54, 3, 3, 0x6a4a32);
    for (let y = 34; y < 54; y += 5) for (let x = TX - 4; x <= TX + 4; x++) if ((tr.get(x, y) & 255) === 255 && (x + y) % 3 === 0) tr.set(x, y, 0xffffff);
    tr.set(TX, 31, 0xffe070);
    tr.set(TX - 1, 31, 0xffe070);
    tr.set(TX + 1, 31, 0xffe070);
    tr.set(TX, 30, 0xffe070);
    tr.outline();
    const cols = [0xff5a5a, 0xffd84a, 0x5ad8ff];
    for (let i = 0; i < 7; i++) {
      const y = 36 + i * 3;
      const x = TX + (i % 2 ? 2 : -2) + (i > 3 ? (i % 2 ? 1 : -1) : 0);
      tr.set(x, y, cols[i % 3]);
      bulbs.push([x, y, cols[i % 3]]);
    }
  }

  // ── rack (산소통 — 문틀 오른쪽) ──
  const rk = new G(W, H);
  for (const [tx, c] of [
    [91, 0xf0c040],
    [95, 0xe85a4a],
  ]) {
    rk.rect(tx, 84, 3, 11, c);
    rk.vl(tx + 2, 84, 94, mix(c, 0, 0.25));
    rk.vl(tx, 84, 94, mix(c, 0xffffff, 0.3));
    rk.rect(tx + 1, 82, 1, 2, 0x8a8a98);
  }
  if (xmas) rk.hl(91, 97, 83, 0xffffff);
  rk.outline();

  // ── lamp posts (다리 어귀 왼쪽 아래 + 오른쪽) ──
  const lp = new G(W, H);
  const lamps: [number, number][] = [
    [22, 84],
    [99, 74],
  ];
  for (const [lx, ly] of lamps) {
    lp.rect(lx, ly, 2, 10, 0x4a4a58);
    lp.rect(lx - 2, ly - 7, 6, 7, 0x3a3a48);
    lp.rect(lx - 1, ly - 6, 4, 5, 0xffe2a0);
    lp.hl(lx - 2, lx + 3, ly - 8, 0x2a2a34);
    if (xmas) lp.hl(lx - 2, lx + 3, ly - 9, 0xffffff);
  }
  lp.outline();

  // ── bell (놋쇠 잠수종) 30×34 — 문 닫힘/열림 ──
  const bell = (open: boolean) => {
    const b = new G(30, 34);
    const B = [0xf6d488, 0xe0b058, 0xc08a3a, 0x8a5a26];
    for (let y = 4; y < 30; y++) {
      const t = (y - 4) / 26;
      const hw = Math.round(5 + Math.sqrt(t) * 9);
      for (let x = 15 - hw; x <= 15 + hw; x++) {
        const s = (x - 15) / hw;
        b.set(x, y, s < -0.55 ? B[0] : s < 0.15 ? B[1] : s < 0.7 ? B[2] : B[3]);
      }
    }
    b.rect(0, 28, 30, 4, B[3]);
    b.hl(0, 29, 28, B[1]);
    for (let x = 2; x < 29; x += 4) b.set(x, 30, 0xf6e0a0);
    b.rect(12, 1, 7, 4, B[2]);
    b.set(13, 1, B[0]);
    b.set(15, 0, 0x8a8a98);
    for (const [wx, wy] of [
      [8, 15],
      [22, 15],
    ]) {
      b.circ(wx, wy, 3, 0x5a3a1a);
      b.circ(wx, wy, 2, 0x2a5a7a);
      b.set(wx - 1, wy - 1, 0x9adcf0);
    }
    if (open) {
      b.rect(11, 14, 9, 14, 0x3a2410);
      b.rect(12, 15, 7, 13, 0xffe6a0);
      b.rect(13, 16, 5, 6, 0xfff6d8);
    } else {
      b.rect(11, 14, 9, 14, 0x8a5a26);
      b.rect(12, 15, 7, 12, 0xd8a450);
      b.circ(15.5, 19, 2.2, 0x5a3a1a);
      b.set(15, 18, 0x9adcf0);
      b.set(18, 23, 0x5a3a1a);
    }
    if (xmas) {
      b.rect(12, 5, 7, 2, 0xd83038);
      b.set(11, 7, 0xd83038);
      b.set(19, 7, 0xd83038);
      for (let x = 9; x <= 21; x++) b.set(x, 4 + (Math.abs(x - 15) > 4 ? 1 : 0), 0xffffff);
    }
    return b.outline();
  };
  return {
    W,
    H,
    floor: f.canvas(),
    gantry: gt.canvas(),
    sign: sg.canvas(),
    tree: tr.canvas(),
    rack: rk.canvas(),
    lampPosts: lp.canvas(),
    bellClosed: bell(false).canvas(),
    bellOpen: bell(true).canvas(),
    bulbs,
    lamps: lamps.map(([x, y]) => [x + 1, y - 4] as [number, number]),
    pool: [MX, MY, MRX, MRY],
    pulley: [72, 27],
    signC: [PX + 1, 13],
    deck: [DL, DT, DR, DB],
  };
}

/**
 * 12/5 정류장 옆 레이스 게시판 (선착장 끝 데크 오른쪽 위 — 다리 어귀): 나무 기둥 둘 + 남색 판 + 금·파랑 명패 둘 + 작은 트로피.
 * 기획서 「포구 잠수 정류장 옆 게시판에 이번 주 1위 두 명의 이름이 걸린다」 — 이름 글은 DiveStop이 가까이 가면 판 위에 띄운다
 */
export const RACE_BOARD_W = 24;
export const RACE_BOARD_H = 28;
export function raceBoardArt(xmas: boolean): HTMLCanvasElement {
  const b = new G(RACE_BOARD_W, RACE_BOARD_H);
  const WOOD = 0x8a6a4a;
  b.rect(3, 12, 2, 16, WOOD);
  b.rect(19, 12, 2, 16, WOOD);
  b.vl(3, 12, 27, 0xb08a60);
  b.rect(1, 3, 22, 15, 0x5a4030);
  b.rect(2, 4, 20, 13, 0x1e3a5a);
  b.hl(2, 21, 4, 0x2e5a84);
  // 명패 둘 (금 · 파랑) + 이름 자리 줄
  b.rect(4, 6, 16, 4, 0xe8c050);
  b.hl(6, 15, 8, 0x6a4a10);
  b.rect(4, 11, 16, 4, 0x6ab0e8);
  b.hl(6, 13, 13, 0x1a3a6a);
  // 트로피
  b.rect(17, 7, 2, 2, 0xfff0a0);
  b.set(18, 9, 0xfff0a0);
  b.rect(17, 12, 2, 2, 0xffffff);
  b.set(18, 14, 0xffffff);
  if (xmas) {
    for (let x = 1; x <= 22; x++) b.set(x, 2 + (x % 5 === 0 ? 1 : 0), 0xffffff);
    b.hl(2, 21, 3, 0xeef6ff);
    b.set(4, 16, 0xe83a3a);
    b.set(5, 17, 0x2e7a46);
    b.set(20, 16, 0xf2c84a);
  }
  return b.outline().canvas();
}
