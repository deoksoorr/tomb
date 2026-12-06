import type * as Phaser from "phaser";

// 12/5 심해 잠수 그림 (코드로 그린 픽셀아트 — 처음 들어갈 때 한 번 굽고, 벽 조각만 보일 때 굽는다).
// 시안 dive.mp4·dive_realtime.mp4: 위아래로 긴 바닷속 굴 — 양옆 바위 벽, 0m 수면엔 노랑·검정 잠수 정류장 발판과 기중기.
//  얕은 바다(밝은 청록·빛줄기·물고기 떼·고래 그림자) → 해초 숲(짙은 청록·긴 해초·해류 화살표) → 난파선 무덤(남색·널판·부서진 선체)
//  → 열수 지대(검붉은 물·벽 틈 주황 불빛·불티) → 심연(칠흑·떠다니는 플랑크톤 빛·손전등 원뿔).
// 세계 좌표: 가로 DIVE_W, 1m = PX_M px, 수면 y = SURF_Y. 걷는(헤엄치는) 곳은 x WALL_L..WALL_R 사이.

export const DIVE_W = 384;
export const PX_M = 10;
export const SURF_Y = 96;
/** 끝없는 깊이 (실제로는 산소가 먼저 끝난다 — lib/deep/dive DIVE_MAX_M) */
export const DIVE_H = SURF_Y + 3000 * PX_M + 400;
/** 벽 안쪽 기준선 (벽 그림이 이 둘레로 들쭉날쭉) */
export const WALL_L = 52;
export const WALL_R = DIVE_W - 52;
/** 벽 조각 높이 (px) */
export const CHUNK_H = 128;
export const depthY = (m: number) => SURF_Y + m * PX_M;
export const yDepth = (y: number) => (y - SURF_Y) / PX_M;

export const DV_TEX = {
  wall: (side: "L" | "R", i: number) => `dive-wall-${side}-${i}`,
  sky: "dive-sky",
  dock: "dive-dock",
  beam: "dive-beam",
  mote: "dive-mote",
  pocket: "dive-pocket",
  column: "dive-column",
  colBase: "dive-col-base",
  chain: "dive-chain",
  chainGold: "dive-chain-gold",
  glow: "dive-glow",
  fish: "dive-fish",
  whale: "dive-whale",
  jelly: "dive-jelly",
  arrow: "dive-arrow",
  hull: "dive-hull",
  burn: "dive-burn",
  ember: "dive-ember",
  plankton: "dive-plankton",
  cone: "dive-cone",
  coneDim: "dive-cone-dim",
  halo: "dive-halo",
  shadow: "dive-shadow",
  noise: "dive-noise",
  spark: "dive-spark",
  beamCone: "dive-beam-cone",
  colShaft: "dive-col-shaft",
  bubble: "dive-bubble",
} as const;

type Ctx = CanvasRenderingContext2D;
const hex = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
const R = (c: Ctx, x: number, y: number, w: number, h: number, col: number, a = 1) => {
  c.fillStyle = hex(col, a);
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
/** 결정적 해시 0..1 */
export const H = (x: number, y: number, s = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  c.imageSmoothingEnabled = false;
  return [cv, c];
}
function disc(c: Ctx, cx: number, cy: number, rx: number, ry: number, col: number, a = 1) {
  for (let y = -ry; y <= ry; y++) {
    const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
    R(c, cx - w, cy + y, w * 2 + 1, 1, col, a);
  }
}
const mix = (a: number, b: number, t: number) => {
  const k = Math.max(0, Math.min(1, t));
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

// ── 깊이마다 색 ──

/** 물빛 (카메라 배경) — 깊이 m마다 */
const WATER: readonly [number, number][] = [
  [0, 0x48b8dc],
  [60, 0x2a90c0],
  [110, 0x1a6a8a],
  [240, 0x0f4258],
  [270, 0x0c2a44],
  [440, 0x0a1a2c],
  [470, 0x2a1210],
  [690, 0x1a0a08],
  [720, 0x050508],
  [3000, 0x020204],
];
export function waterColor(m: number): number {
  for (let i = 1; i < WATER.length; i++) {
    const [m1, c1] = WATER[i];
    const [m0, c0] = WATER[i - 1];
    if (m <= m1) return mix(c0, c1, (m - m0) / (m1 - m0));
  }
  return WATER[WATER.length - 1][1];
}
/** 벽 색 (바위 · 어두운 면 · 이끼/장식) 구간마다 */
const ROCK = [
  { main: 0x9a7a52, dark: 0x5e4630, hi: 0xc8a878, deco: 0xd86aa8 },
  { main: 0x4a5a4a, dark: 0x263428, hi: 0x6a8a62, deco: 0x3a9a48 },
  { main: 0x3a3a44, dark: 0x1c1c26, hi: 0x5a5a6a, deco: 0x7a5a3a },
  { main: 0x2a1a18, dark: 0x120a0a, hi: 0x4a2a20, deco: 0xff7a2a },
  { main: 0x14141c, dark: 0x08080c, hi: 0x24243a, deco: 0x6a4ad8 },
] as const;
const zoneAt = (m: number) => (m >= 700 ? 4 : m >= 450 ? 3 : m >= 250 ? 2 : m >= 100 ? 1 : 0);

/** 벽 안쪽 가장자리 x (왼쪽 벽 기준 — 오른쪽은 대칭으로 따로 굴린다). 이웃 조각과 맞물리게 세계 y로만 정한다 */
export function wallEdge(side: "L" | "R", y: number): number {
  const s = side === "L" ? 1 : 2;
  const k = Math.floor(y / 8);
  const a = H(k, s, 3) * 14 + Math.sin(y / 53 + s) * 7 + Math.sin(y / 17 + s * 2) * 3;
  // 갈림길 자리에서도 같은 선 (조금 좁아진다)
  return Math.round((side === "L" ? WALL_L : DIVE_W - WALL_R) - 6 + a);
}

/** 벽 조각 하나 (가로 = 판 밖까지 넉넉히 · 세로 CHUNK_H). 왼쪽은 오른쪽 끝이 안쪽 */
export const WALL_TEX_W = 140;
function wallChunk(side: "L" | "R", i: number): HTMLCanvasElement {
  const [cv, c] = canvas(WALL_TEX_W, CHUNK_H);
  const y0 = i * CHUNK_H;
  for (let yy = 0; yy < CHUNK_H; yy += 2) {
    const wy = y0 + yy;
    const m = yDepth(wy);
    const z = zoneAt(Math.max(0, m));
    const pal = ROCK[z];
    // 구간 경계는 섞어서 (10m)
    const nz = zoneAt(Math.max(0, m + 10));
    const t = nz !== z ? 1 - ((Math.floor(Math.max(0, m)) % 1000) % 10) / 10 : 0;
    const main = nz !== z ? mix(pal.main, ROCK[nz].main, 1 - t) : pal.main;
    const dark = nz !== z ? mix(pal.dark, ROCK[nz].dark, 1 - t) : pal.dark;
    const e = wallEdge(side, wy);
    // 왼쪽 벽: 0..(WALL_TEX_W - (WALL_L+?)) — 텍스처 오른쪽 끝(WALL_TEX_W)이 세계 x = 벽 조각 오른쪽 끝(edge 최대 + 여유)에 온다
    const ex = WALL_TEX_W - 40 + (e - (side === "L" ? WALL_L : DIVE_W - WALL_R));
    R(c, 0, yy, ex, 2, dark);
    // 바위 결 (블록)
    for (let x = 0; x < ex; x += 4) {
      const h = H(Math.floor(x / 4), Math.floor(wy / 6), side === "L" ? 7 : 9);
      if (h < 0.22) R(c, x, yy, 4, 2, main);
      else if (h > 0.93) R(c, x, yy, 4, 2, pal.hi, 0.6);
    }
    // 가장자리 띠 (밝은 바위 면 · 그늘)
    R(c, ex - 10, yy, 10, 2, main);
    R(c, ex - 3, yy, 3, 2, pal.hi, z >= 3 ? 0.5 : 0.85);
    R(c, ex, yy, 2, 2, dark, 0.7);
    // 구간 장식
    const hd = H(Math.floor(wy / 6), 11, side === "L" ? 1 : 2);
    if (z === 0 && hd > 0.9) R(c, ex - 2, yy, 4, 2, pal.deco); // 분홍 산호
    if (z === 3 && hd > 0.82) R(c, ex - 14 + Math.floor(H(wy, 3) * 10), yy, 3, 2, pal.deco, 0.9); // 불빛 틈
    if (z === 4 && hd > 0.95) R(c, ex - 8 - Math.floor(H(wy, 5) * 20), yy, 2, 2, pal.deco, 0.8); // 보라 발광
  }
  // 해초 (해초 숲·얕은 바다) — 벽에서 비스듬히 자란다
  for (let k = 0; k < 3; k++) {
    const wy = y0 + Math.floor(H(i, k, side === "L" ? 21 : 23) * CHUNK_H);
    const m = yDepth(wy);
    const z = zoneAt(Math.max(0, m));
    if (!(z === 1 || (z === 0 && m > 30)) || H(i, k, 5) < (z === 1 ? 0.15 : 0.6)) continue;
    const e = wallEdge(side, wy);
    const ex = WALL_TEX_W - 40 + (e - (side === "L" ? WALL_L : DIVE_W - WALL_R));
    const len = 18 + Math.floor(H(i, k, 8) * 30);
    for (let s = 0; s < len; s++) {
      const yy = wy - y0 - s;
      if (yy < 0) break;
      R(c, ex - 2 + Math.round(Math.sin(s / 5 + k) * 2), yy, 3, 1, s % 7 === 0 ? 0x6ac85a : z === 1 ? 0x2e7a34 : 0x3a8a3a);
    }
  }
  // 난파선 무덤: 벽에 박힌 널판
  for (let k = 0; k < 2; k++) {
    const wy = y0 + Math.floor(H(i, k, 31) * (CHUNK_H - 10));
    const m = yDepth(wy);
    if (zoneAt(Math.max(0, m)) !== 2 || H(i, k, 33) < 0.4) continue;
    const e = wallEdge(side, wy);
    const ex = WALL_TEX_W - 40 + (e - (side === "L" ? WALL_L : DIVE_W - WALL_R));
    R(c, ex - 30, wy - y0, 34, 5, 0x5a4030);
    R(c, ex - 30, wy - y0, 34, 1, 0x8a6a4a);
    R(c, ex - 24, wy - y0 + 1, 2, 2, 0x2a2a2a);
    R(c, ex - 6, wy - y0 + 1, 2, 2, 0x2a2a2a);
  }
  if (side === "R") {
    // 오른쪽 벽은 좌우를 뒤집어 그린다 (오른쪽 끝이 판 밖)
    const [fv, f] = canvas(WALL_TEX_W, CHUNK_H);
    f.translate(WALL_TEX_W, 0);
    f.scale(-1, 1);
    f.drawImage(cv, 0, 0);
    return fv;
  }
  return cv;
}
/** 벽 조각 텍스처가 세계에서 놓이는 x (왼쪽 끝) */
export const wallTexX = (side: "L" | "R") => (side === "L" ? WALL_L + 40 - WALL_TEX_W : WALL_R - 40);

export function ensureWallChunk(scene: Phaser.Scene, side: "L" | "R", i: number): string {
  const k = DV_TEX.wall(side, i);
  if (!scene.textures.exists(k)) scene.textures.addCanvas(k, wallChunk(side, i));
  return k;
}

// ── 한 번 굽는 것들 ──

function sky(): HTMLCanvasElement {
  // 수면 위 하늘 (밝은 하늘 + 해)
  const [cv, c] = canvas(DIVE_W + 400, SURF_Y + 40);
  const g = c.createLinearGradient(0, 0, 0, SURF_Y);
  g.addColorStop(0, "#d8f2ff");
  g.addColorStop(1, "#a8e0f4");
  c.fillStyle = g;
  c.fillRect(0, 0, cv.width, SURF_Y);
  const sx = 200 + DIVE_W * 0.62;
  const rg = c.createRadialGradient(sx, 20, 0, sx, 20, 70);
  rg.addColorStop(0, "rgba(255,255,240,1)");
  rg.addColorStop(0.25, "rgba(255,250,220,0.8)");
  rg.addColorStop(1, "rgba(255,250,220,0)");
  c.fillStyle = rg;
  c.fillRect(0, 0, cv.width, SURF_Y);
  // 수면 (밝은 물결 띠)
  R(c, 0, SURF_Y - 2, cv.width, 3, 0xe8fcff);
  for (let x = 0; x < cv.width; x += 6) R(c, x, SURF_Y + 1 + (x % 12 ? 0 : 1), 3, 1, 0xbff0ff, 0.9);
  return cv;
}
function dock(): HTMLCanvasElement {
  // 잠수 정류장 발판 (노랑·검정 띠) + 기중기
  const [cv, c] = canvas(140, 70);
  R(c, 10, 48, 120, 10, 0x2a2e36);
  for (let x = 10; x < 130; x += 10) R(c, x, 46, 5, 4, 0xf0c83c);
  for (let x = 15; x < 130; x += 10) R(c, x, 46, 5, 4, 0x1a1a1e);
  R(c, 10, 58, 120, 2, 0x14161c);
  // 기둥
  R(c, 18, 58, 4, 12, 0x3a3e46);
  R(c, 118, 58, 4, 12, 0x3a3e46);
  // 기중기 (노란 ㄱ자)
  R(c, 60, 4, 4, 42, 0xe0a82a);
  R(c, 60, 4, 50, 4, 0xe0a82a);
  R(c, 62, 6, 2, 38, 0xf0c84a);
  R(c, 106, 8, 2, 22, 0x2a2a2a);
  R(c, 103, 30, 8, 4, 0x8a8e96);
  return cv;
}
function beam(): HTMLCanvasElement {
  const [cv, c] = canvas(80, 320);
  const g = c.createLinearGradient(0, 0, 0, 320);
  g.addColorStop(0, "rgba(220,250,255,0.6)");
  g.addColorStop(1, "rgba(220,250,255,0)");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(24, 0);
  c.lineTo(42, 0);
  c.lineTo(76, 320);
  c.lineTo(30, 320);
  c.closePath();
  c.fill();
  return cv;
}
function glow(): HTMLCanvasElement {
  const [cv, c] = canvas(64, 64);
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.35, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return cv;
}
function pocket(): HTMLCanvasElement {
  // 공기 주머니: 반투명 큰 방울 + 빛 + 작은 방울
  const [cv, c] = canvas(26, 26);
  disc(c, 13, 13, 11, 11, 0xd8f4ff, 0.22);
  for (let a = 0; a < Math.PI * 2; a += 0.05) R(c, 13 + Math.cos(a) * 11, 13 + Math.sin(a) * 11, 1, 1, 0xeaffff, 0.95);
  R(c, 7, 6, 3, 2, 0xffffff);
  R(c, 6, 8, 1, 2, 0xffffff, 0.8);
  R(c, 17, 18, 2, 1, 0xffffff, 0.5);
  return cv;
}
function column(): HTMLCanvasElement {
  // 거품 기둥 (세로로 이어 붙는 무늬 — tileSprite가 위로 흘린다)
  const [cv, c] = canvas(30, 64);
  const g = c.createLinearGradient(0, 0, 30, 0);
  g.addColorStop(0, "rgba(180,240,255,0)");
  g.addColorStop(0.5, "rgba(200,248,255,0.28)");
  g.addColorStop(1, "rgba(180,240,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 30, 64);
  for (let i = 0; i < 14; i++) {
    const x = 4 + Math.floor(H(i, 1) * 22);
    const y = Math.floor(H(i, 2) * 64);
    const r = 1 + Math.floor(H(i, 3) * 2.5);
    for (let a = 0; a < Math.PI * 2; a += 0.4) R(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, 1, 0xeaffff, 0.9);
  }
  return cv;
}
/** 거품 기둥 빛 (세로로 긴 옅은 빛 — 위로 갈수록 흐려져 네모 끝이 안 보인다) */
function colShaft(): HTMLCanvasElement {
  const [cv, c] = canvas(30, 150);
  for (let y = 0; y < 150; y++) {
    const top = Math.min(1, y / 55);
    const fade = top * top * (3 - 2 * top);
    for (let x = 0; x < 30; x++) {
      const k = 1 - Math.abs(x - 14.5) / 15;
      const a = 0.32 * fade * k * k;
      if (a > 0.005) R(c, x, y, 1, 1, 0xc8f4ff, a);
    }
  }
  return cv;
}
/** 거품 하나 (테 + 반짝임 — 칸 안쪽에 1px 여백을 둬서 잘리지 않는다) */
function bubble(): HTMLCanvasElement {
  const [cv, c] = canvas(11, 11);
  disc(c, 5, 5, 4, 4, 0xbff0ff, 0.18);
  for (let a = 0; a < Math.PI * 2; a += 0.12) R(c, 5 + Math.round(Math.cos(a) * 4), 5 + Math.round(Math.sin(a) * 4), 1, 1, 0xeaffff, 0.95);
  R(c, 3, 3, 2, 1, 0xffffff);
  R(c, 3, 4, 1, 1, 0xffffff, 0.8);
  return cv;
}
function colBase(): HTMLCanvasElement {
  // 기둥 밑 바위 틈 (거품이 솟는 구멍)
  const [cv, c] = canvas(30, 10);
  disc(c, 15, 6, 13, 4, 0x2a3440);
  disc(c, 15, 5, 8, 2, 0x0a1420);
  R(c, 10, 2, 2, 2, 0xd8f8ff);
  R(c, 17, 1, 2, 2, 0xd8f8ff);
  return cv;
}
function chain(gold: boolean): HTMLCanvasElement {
  // 통로를 막는 줄 (점 박힌 띠 — 가로로 이어 붙는다)
  const [cv, c] = canvas(16, 10);
  const base = gold ? 0x8a6a1a : 0x6a2a3a;
  const lit = gold ? 0xffd860 : 0xff6a7a;
  R(c, 0, 2, 16, 6, base, 0.9);
  R(c, 0, 2, 16, 1, lit, 0.85);
  R(c, 0, 7, 16, 1, 0x1a0a10, 0.8);
  R(c, 6, 4, 3, 2, 0xffffff, 0.95);
  R(c, 5, 3, 5, 4, lit, 0.35);
  return cv;
}
function fish(): HTMLCanvasElement {
  // 작은 물고기 떼 (주황·노랑·하늘 — 시안의 얕은 바다)
  const [cv, c] = canvas(56, 30);
  const cols = [0xf0a040, 0xf0d050, 0x8ad0f0, 0xf07a5a];
  for (let i = 0; i < 9; i++) {
    const x = 2 + (i % 4) * 13 + (Math.floor(i / 4) % 2) * 5;
    const y = 2 + Math.floor(i / 4) * 9 + (i % 2);
    const col = cols[i % cols.length];
    R(c, x + 2, y, 6, 3, col);
    R(c, x, y - 1, 2, 5, col, 0.85);
    R(c, x + 7, y + 1, 1, 1, 0x141218);
    R(c, x + 3, y, 3, 1, 0xffffff, 0.4);
  }
  return cv;
}
function whale(): HTMLCanvasElement {
  // 멀리 지나가는 고래 그림자
  const [cv, c] = canvas(200, 70);
  disc(c, 92, 36, 78, 22, 0x0a3a5a);
  for (let i = 0; i < 26; i++) R(c, 168 + i, 34 - i * 1.2, 3, 4 + i * 2.2, 0x0a3a5a);
  R(c, 20, 52, 40, 6, 0x0a3a5a);
  R(c, 70, 54, 24, 10, 0x0a3a5a);
  return cv;
}
function jelly(): HTMLCanvasElement {
  // 독 해파리 떼 (피하는 장애물 — 몬스터가 아니다)
  const [cv, c] = canvas(14, 18);
  disc(c, 7, 4, 6, 4, 0xb07ae8, 0.85);
  R(c, 1, 4, 13, 2, 0xb07ae8, 0.85);
  R(c, 4, 2, 2, 1, 0xffffff, 0.8);
  for (let i = 0; i < 4; i++) for (let y = 6; y < 17; y++) R(c, 2 + i * 3 + (y % 4 < 2 ? 0 : 1), y, 1, 1, 0x7ae05a, y > 13 ? 0.6 : 0.9);
  return cv;
}
function arrow(): HTMLCanvasElement {
  // 해류 화살표 줄 (> > >)
  const [cv, c] = canvas(40, 7);
  R(c, 0, 3, 14, 1, 0xd8f8ff, 0.5);
  for (const x of [18, 26, 34]) {
    R(c, x, 1, 1, 1, 0xd8f8ff, 0.8);
    R(c, x + 1, 2, 1, 1, 0xd8f8ff, 0.8);
    R(c, x + 2, 3, 1, 1, 0xd8f8ff, 0.8);
    R(c, x + 1, 4, 1, 1, 0xd8f8ff, 0.8);
    R(c, x, 5, 1, 1, 0xd8f8ff, 0.8);
  }
  return cv;
}
function hull(): HTMLCanvasElement {
  // 갈림길 가운데 부서진 선체 (세로 20m = 200px)
  const [cv, c] = canvas(34, 200);
  for (let y = 0; y < 200; y += 2) {
    const w = 26 + Math.round(Math.sin(y / 23) * 3) - (y < 14 ? 14 - y : 0) - (y > 186 ? y - 186 : 0);
    const x0 = 17 - Math.floor(w / 2);
    R(c, x0, y, w, 2, 0x4a3a30);
    R(c, x0, y, 3, 2, 0x7a5a42);
    R(c, x0 + w - 3, y, 3, 2, 0x2a1e18);
    if (y % 24 === 0) R(c, x0, y, w, 1, 0x2a1e18);
  }
  // 둥근 창 둘 · 녹슨 못
  for (const y of [60, 130]) {
    disc(c, 17, y, 5, 5, 0x1a1a22);
    disc(c, 17, y, 3, 3, 0x2a4a5a);
    R(c, 15, y - 2, 2, 1, 0x8ac8e0);
  }
  for (let y = 20; y < 190; y += 30) R(c, 9, y, 2, 2, 0x8a5a2a);
  return cv;
}
function burn(): HTMLCanvasElement {
  // 화상 장판 (주황 불빛 원 — 가운데 밝게)
  const [cv, c] = canvas(64, 32);
  const g = c.createRadialGradient(32, 16, 0, 32, 16, 32);
  g.addColorStop(0, "rgba(255,220,120,0.85)");
  g.addColorStop(0.45, "rgba(255,120,40,0.55)");
  g.addColorStop(1, "rgba(200,40,10,0)");
  c.fillStyle = g;
  c.save();
  c.scale(1, 0.5);
  c.beginPath();
  c.arc(32, 32, 32, 0, Math.PI * 2);
  c.fill();
  c.restore();
  return cv;
}
function dot(col: number, a = 1): () => HTMLCanvasElement {
  return () => {
    const [cv, c] = canvas(3, 3);
    R(c, 1, 0, 1, 3, col, a * 0.7);
    R(c, 0, 1, 3, 1, col, a * 0.7);
    R(c, 1, 1, 1, 1, 0xffffff, a);
    return cv;
  };
}
/**
 * 손전등 빛 (심연): 가운데가 내 캐릭터 — 둘레 작은 원 + 아래로 퍼지는 원뿔만 뚫린 검은 판.
 * 텍스처 한 칸 = 세계 LIGHT_SCALE px (픽셀 계단이 그대로 보인다 — 시안 그대로)
 */
export const LIGHT_TEX = 160;
export const LIGHT_SCALE = 6;
function lightMask(cone: number, len: number, halo: number): HTMLCanvasElement {
  const N = LIGHT_TEX;
  const [cv, c] = canvas(N, N);
  const cx = N / 2;
  const cy = N / 2;
  const img = c.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = (x + 0.5 - cx) * LIGHT_SCALE;
      const dy = (y + 0.5 - cy) * LIGHT_SCALE;
      const d = Math.hypot(dx, dy);
      // 둘레 원
      let lit = Math.max(0, 1 - Math.max(0, d - halo * 0.55) / (halo * 0.45));
      // 아래로 원뿔
      if (cone > 0 && dy > 4) {
        const ang = Math.abs(Math.atan2(dx, dy));
        const inCone = Math.max(0, 1 - Math.max(0, ang - cone * 0.75) / (cone * 0.25));
        const fall = Math.max(0, 1 - dy / len);
        lit = Math.max(lit, inCone * Math.min(1, fall * 1.6) * 0.92);
      }
      // 계단 (4단계)
      const q = Math.round(lit * 4) / 4;
      const i = (y * N + x) * 4;
      img.data[i] = 2;
      img.data[i + 1] = 2;
      img.data[i + 2] = 6;
      img.data[i + 3] = Math.round(255 * (1 - q));
    }
  c.putImageData(img, 0, 0);
  return cv;
}
/** 손전등 빛줄기 (아래로 퍼지는 따뜻한 원뿔 — 칠흑 위에 ADD로 겹쳐 시안처럼 빛이 보이게) */
function beamCone(): HTMLCanvasElement {
  const [cv, c] = canvas(80, 130);
  for (let y = 0; y < 130; y += 2) {
    const half = 4 + (y / 130) * 36;
    const a = 0.42 * (1 - y / 130) ** 1.2;
    R(c, 40 - half, y, half * 2, 2, 0xfff0c8, a);
    R(c, 40 - half * 0.5, y, half, 2, 0xffffff, a * 0.35);
  }
  return cv;
}
function shadow(): HTMLCanvasElement {
  // 심연의 그림자: 거대한 뱀장어 실루엣 (보라 테 · 붉은 눈)
  const [cv, c] = canvas(220, 70);
  for (let x = 0; x < 200; x++) {
    const y = 35 + Math.sin(x / 22) * 8;
    const th = Math.min(22, 4 + x / 6) * (x > 170 ? 1 + (x - 170) / 40 : 1);
    R(c, x, y - th / 2, 1, th, 0x0a0612);
    R(c, x, y - th / 2, 1, 1, 0x5a3a8a, 0.8);
    R(c, x, y + th / 2 - 1, 1, 1, 0x3a2a5a, 0.8);
  }
  // 머리 · 입 · 이빨 · 눈
  disc(c, 202, 35 + Math.sin(200 / 22) * 8, 17, 15, 0x0a0612);
  const hy = Math.round(35 + Math.sin(200 / 22) * 8);
  R(c, 204, hy + 4, 16, 4, 0x3a0a14);
  for (let x = 205; x < 219; x += 3) R(c, x, hy + 4, 1, 2, 0xe8e0d0);
  R(c, 206, hy - 7, 5, 4, 0xff3a3a);
  R(c, 207, hy - 6, 2, 2, 0xffd0c0);
  // 등 발광 점
  for (let x = 30; x < 190; x += 16) R(c, x, 35 + Math.sin(x / 22) * 8 - 6, 2, 2, 0x8a5ae8, 0.9);
  return cv;
}
function noise(): HTMLCanvasElement {
  // 아지랑이 (화면 일렁임 변위 지도)
  const [cv, c] = canvas(64, 64);
  const img = c.createImageData(64, 64);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const i = (y * 64 + x) * 4;
      img.data[i] = 128 + Math.round(Math.sin((y / 64) * Math.PI * 4 + x / 20) * 90);
      img.data[i + 1] = 128 + Math.round(Math.cos((x / 64) * Math.PI * 2 + y / 13) * 60);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  return cv;
}

export function ensureDiveTextures(scene: Phaser.Scene): void {
  const add = (key: string, make: () => HTMLCanvasElement) => {
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, make());
  };
  add(DV_TEX.sky, sky);
  add(DV_TEX.dock, dock);
  add(DV_TEX.beam, beam);
  add(DV_TEX.glow, glow);
  add(DV_TEX.pocket, pocket);
  add(DV_TEX.column, column);
  add(DV_TEX.colBase, colBase);
  add(DV_TEX.colShaft, colShaft);
  add(DV_TEX.bubble, bubble);
  add(DV_TEX.chain, () => chain(false));
  add(DV_TEX.chainGold, () => chain(true));
  add(DV_TEX.fish, fish);
  add(DV_TEX.whale, whale);
  add(DV_TEX.jelly, jelly);
  add(DV_TEX.arrow, arrow);
  add(DV_TEX.hull, hull);
  add(DV_TEX.burn, burn);
  add(DV_TEX.mote, dot(0xd8f4ff, 0.8));
  add(DV_TEX.ember, dot(0xffa040));
  add(DV_TEX.plankton, dot(0x9ae0ff, 0.9));
  add(DV_TEX.spark, dot(0xffffff));
  add(DV_TEX.cone, () => lightMask(0.42, 380, 64));
  add(DV_TEX.coneDim, () => lightMask(0.3, 200, 48));
  add(DV_TEX.halo, () => lightMask(0, 0, 34));
  add(DV_TEX.shadow, shadow);
  add(DV_TEX.beamCone, beamCone);
  add(DV_TEX.noise, noise);
}

/** 그 깊이 바위 어두운 색 (판 밖 채우기) */
export const rockDark = (m: number) => ROCK[zoneAt(Math.max(0, m))].dark;
