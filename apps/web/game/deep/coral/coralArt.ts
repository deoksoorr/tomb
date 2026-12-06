import type * as Phaser from "phaser";
import { CORAL_H, CORAL_W, NX, TILE, type CoralMaze } from "./coralMap";

// 12/5 산호 미로 그림 (코드로 그린 픽셀아트 — 판을 시작할 때 한 번 굽는다). 시안 maze.mp4:
//  연둣빛 모래 바닥(물결 고리·조약돌) · 빛줄기 · 보랏빛 산호초 벽(앞면에 알록달록 점, 위에 산호 무더기·부채 산호·말미잘) ·
//  벽 너머 청록 물(키 큰 가지 산호·작은 물고기 떼) · 광장 안 산호 바위 · 소라 등대(거점) · 무너진 산호 더미.

export const CORAL_TEX = {
  floor: (seed: number) => `deep-coral-floor-${seed}`,
  beam: "deep-coral-beam",
  mote: "deep-coral-mote",
  glow: "deep-coral-glow",
  conch: "deep-coral-conch",
  chevron: "deep-coral-chevron",
  rubble: "deep-coral-rubble",
  fish: "deep-coral-fish",
  ink: "deep-coral-ink",
} as const;

type Ctx = CanvasRenderingContext2D;
const hex = (c: number, a = 1) => (a >= 1 ? `#${c.toString(16).padStart(6, "0")}` : `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`);
const R = (c: Ctx, x: number, y: number, w: number, h: number, col: number, a = 1) => {
  c.fillStyle = hex(col, a);
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
/** 결정적 해시 0..1 */
const H = (x: number, y: number, s = 0) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const rngOf = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const blot = (x: number, y: number, k = 0) => (Math.sin(x * 0.031 + y * 0.017 + k) + Math.sin(x * 0.013 - y * 0.029 + 1.7 + k) + Math.sin((x + y) * 0.021 + 0.6 + k * 2)) / 3;
const mixc = (a: number, b: number, t: number) => {
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t) << sh;
  return ch(16) | ch(8) | ch(0);
};
const lift = (c: number, t: number) => mixc(c, 0xffffff, t);
const sink = (c: number, t: number) => mixc(c, 0x000000, t);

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

/** 산호 색 (시안: 분홍·주황·노랑·청록·보라·파랑·빨강·연두) */
const PAL = [0xff7aa8, 0xffa040, 0xffd84a, 0x48d0c0, 0xa46ae8, 0x5a9af0, 0xff5a6a, 0x86e070, 0xf0f0f0] as const;
const SAND = 0x8eaa8e;
const ROCK = 0x2e2148;
const FACE = 0x3c2a60;
const DEEP = 0x1a6e78;

/** 걸을 수 있는 곳 (굽는 동안의 미로 — floor()가 정한다) */
let cur: CoralMaze | null = null;
const inWalk = (x0: number, y0: number) => {
  const x = Math.floor(x0);
  const y = Math.floor(y0);
  if (x < 0 || y < 0 || x >= CORAL_W || y >= CORAL_H || !cur) return false;
  return cur.open[Math.floor(y / TILE) * NX + Math.floor(x / TILE)] === 1;
};

/** 벽 너머 깊은 물 (판 바깥 가장자리 쪽만 — 안쪽 막힌 곳은 산호초 바위) */
const deepAt = (x: number, y: number, d: number) => d >= 40 && Math.min(x, y, CORAL_W - x, CORAL_H - y) <= 4;

/** 4px 칸마다 걸을 수 있는 곳까지 거리 (px) */
function distField(): { at: (x: number, y: number) => number } {
  const S = 4;
  const C = Math.ceil(CORAL_W / S);
  const Rn = Math.ceil(CORAL_H / S);
  const d = new Float32Array(C * Rn).fill(1e9);
  const q: number[] = [];
  for (let r = 0; r < Rn; r++)
    for (let c = 0; c < C; c++)
      if (inWalk(c * S + 2, r * S + 2)) {
        d[r * C + c] = 0;
        q.push(r * C + c);
      }
  for (let h = 0; h < q.length; h++) {
    const k = q[h];
    const c = k % C;
    const r = (k / C) | 0;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const cc = c + dc;
      const rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= C || rr >= Rn) continue;
      const n = rr * C + cc;
      if (d[n] <= d[k] + S) continue;
      d[n] = d[k] + S;
      q.push(n);
    }
  }
  return { at: (x, y) => d[Math.min(Rn - 1, Math.max(0, (y / S) | 0)) * C + Math.min(C - 1, Math.max(0, (x / S) | 0))] };
}

/** 부채·가지 산호 (재귀 가지) */
function branch(c: Ctx, x: number, y: number, len: number, ang: number, col: number, depth: number, r: () => number) {
  const x1 = x + Math.cos(ang) * len;
  const y1 = y + Math.sin(ang) * len;
  const n = Math.max(1, Math.round(len));
  for (let i = 0; i <= n; i++) R(c, x + ((x1 - x) * i) / n, y + ((y1 - y) * i) / n, depth > 2 ? 2 : 1, 1, i > n * 0.6 ? lift(col, 0.12) : col);
  if (depth <= 0) {
    R(c, x1 - 1, y1 - 1, 2, 2, lift(col, 0.35));
    return;
  }
  const k = 2 + (r() < 0.4 ? 1 : 0);
  for (let i = 0; i < k; i++) branch(c, x1, y1, len * (0.62 + r() * 0.18), ang + (i - (k - 1) / 2) * (0.45 + r() * 0.25), col, depth - 1, r);
}

/** 둥근 산호 덩이 (뇌산호·거품 산호 — 밝은 꼭대기, 어두운 아래, 반짝 점) */
function blob(c: Ctx, x: number, y: number, rad: number, col: number) {
  disc(c, x, y, rad, Math.max(1, Math.round(rad * 0.85)), sink(col, 0.3));
  disc(c, x, y - 1, rad - 0.5, Math.max(1, Math.round(rad * 0.75)), col);
  if (rad >= 3) disc(c, x - 1, y - Math.round(rad * 0.45), Math.max(1, rad - 2), 1, lift(col, 0.35));
  R(c, x - 1, y - Math.round(rad * 0.6), 1, 1, 0xffffff, 0.9);
  if (rad >= 4) for (let i = -rad + 2; i < rad - 1; i += 2) R(c, x + i, y + 1, 1, 1, sink(col, 0.18));
}
/** 관 산호 (세로 관 몇 개) */
function tubes(c: Ctx, x: number, y: number, col: number, r: () => number) {
  for (let i = 0; i < 3; i++) {
    const h = 3 + Math.floor(r() * 4);
    R(c, x + i * 2, y - h, 2, h, i % 2 ? sink(col, 0.15) : col);
    R(c, x + i * 2, y - h, 2, 1, lift(col, 0.4));
  }
}
/** 말미잘 (뾰족 촉수) */
function anemone(c: Ctx, x: number, y: number, col: number) {
  disc(c, x, y, 3, 2, sink(col, 0.25));
  for (let i = -3; i <= 3; i++) {
    const h = 3 + ((i + 3) % 3);
    R(c, x + i, y - h, 1, h, i % 2 ? col : lift(col, 0.25));
    R(c, x + i, y - h, 1, 1, 0xffe8f4);
  }
}

/** 바닥 한 장 (모래·벽·벽 너머 물·산호·빛) */
function floor(maze: CoralMaze): HTMLCanvasElement {
  cur = maze;
  const [cv, c] = canvas(CORAL_W, CORAL_H);
  const df = distField();
  const img = c.createImageData(CORAL_W, CORAL_H);
  const px = img.data;
  const put = (x: number, y: number, col: number) => {
    const i = (y * CORAL_W + x) * 4;
    px[i] = (col >> 16) & 255;
    px[i + 1] = (col >> 8) & 255;
    px[i + 2] = col & 255;
    px[i + 3] = 255;
  };
  for (let y = 0; y < CORAL_H; y++)
    for (let x = 0; x < CORAL_W; x++) {
      const d = df.at(x, y);
      if (d === 0 && inWalk(x, y)) {
        // 모래: 큰 얼룩 + 일렁이는 물빛 + 가장자리 그늘
        const v = blot(x, y);
        let col = v > 0 ? mixc(SAND, 0xc8e0c0, v * 0.22) : mixc(SAND, 0x4a6a58, -v * 0.25);
        const ca = Math.sin(x * 0.19 + Math.sin(y * 0.11) * 2.4) + Math.sin(y * 0.17 + Math.sin(x * 0.09) * 2.1);
        if (ca > 1.55) col = mixc(col, 0xe8ffe8, 0.18);
        if (H(x, y, 3) < 0.035) col = mixc(col, H(x, y, 5) < 0.5 ? 0x6a8670 : 0xb4ccb0, 0.6);
        // 벽 가까이는 그늘 (위쪽 벽 그림자가 더 길다)
        let near = 99;
        for (let k = 1; k <= 10; k++)
          if (!inWalk(x, y - k)) {
            near = Math.min(near, k * 0.7);
            break;
          }
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
        ] as const)
          for (let k = 1; k <= 6; k++)
            if (!inWalk(x + dx * k, y + dy * k)) {
              near = Math.min(near, k);
              break;
            }
        if (near < 7) col = mixc(col, 0x2a3a40, (1 - near / 7) * 0.45);
        put(x, y, col);
      } else if (!deepAt(x, y, d)) {
        // 산호초 바위: 짙은 보라 + 얼룩 + 촘촘한 점
        const v = blot(x * 1.7, y * 1.7, 2);
        let col = v > 0 ? mixc(ROCK, 0x4a3a70, v * 0.5) : mixc(ROCK, 0x160e26, -v * 0.6);
        if (H(x, y, 7) < 0.08) col = mixc(col, 0x5a4a88, 0.5);
        put(x, y, col);
      } else {
        // 벽 너머 깊은 물 (아래로 갈수록 짙게 + 물빛 무늬)
        const v = blot(x * 0.8, y * 0.8, 4);
        let col = mixc(DEEP, 0x0c3a48, Math.min(1, (d - 40) / 140) * 0.6 + (v < 0 ? -v * 0.2 : 0));
        const ca = Math.sin(x * 0.12 + Math.sin(y * 0.08) * 2.6) + Math.sin(y * 0.11 + Math.sin(x * 0.07) * 2.2);
        if (ca > 1.5) col = mixc(col, 0x7ae8e8, 0.16);
        put(x, y, col);
      }
    }
  c.putImageData(img, 0, 0);

  // 바위 앞면 (걷는 곳 바로 위 벽 — 보랏빛 앞면에 알록달록 점: 시안의 산호초 벽)
  for (let y = 0; y < CORAL_H; y++)
    for (let x = 0; x < CORAL_W; x += 1) {
      if (inWalk(x, y)) continue;
      let below = 0;
      for (let k = 1; k <= 14; k++)
        if (inWalk(x, y + k)) {
          below = k;
          break;
        }
      if (!below) continue;
      const t = below / 14;
      R(c, x, y, 1, 1, mixc(FACE, 0x1e1432, t * 0.5));
      if (H(x, y, 11) < 0.11) R(c, x, y, 1, 1, PAL[Math.floor(H(x, y, 12) * PAL.length)]);
    }
  // 앞면 아래 끝 그늘 줄
  for (let y = 1; y < CORAL_H; y++)
    for (let x = 0; x < CORAL_W; x++) if (inWalk(x, y) && !inWalk(x, y - 1)) R(c, x, y, 1, 1, 0x1a1428, 0.55);

  const r = rngOf(0xc0a1);
  // 벽 너머 깊은 물: 키 큰 가지 산호 (시안 위쪽의 주황·보라·분홍·하늘 가지 산호)
  for (let i = 0; i < 70; i++) {
    const x = 6 + r() * (CORAL_W - 12);
    const y = 10 + r() * (CORAL_H - 14);
    const d = df.at(x, y);
    if (d < 48 || !deepAt(x, y, d)) continue;
    const col = [0xff9a3a, 0xa46ae8, 0xff7aa8, 0x6ad8f0, 0xffd84a][Math.floor(r() * 5)];
    branch(c, x, y, 7 + r() * 6, -Math.PI / 2 + (r() - 0.5) * 0.4, sink(col, 0.08), 3, r);
  }
  // 작은 물고기 떼 (벽 너머)
  for (let i = 0; i < 22; i++) {
    const x = 10 + r() * (CORAL_W - 20);
    const y = 10 + r() * (CORAL_H - 20);
    if (df.at(x, y) < 54 || !deepAt(x, y, df.at(x, y))) continue;
    const col = r() < 0.5 ? 0xd8c050 : 0x9ad8f0;
    for (let k = 0; k < 6; k++) {
      const fx = x + (k % 3) * 7 + r() * 3;
      const fy = y + Math.floor(k / 3) * 5 + r() * 2;
      R(c, fx, fy, 3, 1, col);
      R(c, fx - 1, fy, 1, 1, sink(col, 0.3));
    }
  }
  // 산호초 위: 산호 무더기 (덩어리로 모아서 — 사이사이 보랏빛 바위가 보이게, 걷는 곳 가까이일수록 자주)
  for (let y = 6; y < CORAL_H; y += 13)
    for (let x = 6; x < CORAL_W; x += 13) {
      const cx = x + Math.floor(H(x, y, 21) * 9) - 4;
      const cy = y + Math.floor(H(x, y, 22) * 9) - 4;
      if (inWalk(cx, cy) || inWalk(cx, cy + 12)) continue;
      const d = df.at(cx, cy);
      if (d === 0 || deepAt(cx, cy, d)) continue;
      const p = d < 22 ? 0.85 : d < 44 ? 0.5 : 0.22;
      if (H(cx, cy, 23) > p) continue;
      const n = 5 + Math.floor(H(cx, cy, 28) * 6);
      for (let k = 0; k < n; k++) {
        const jx = cx + Math.round((H(cx + k, cy, 31) - 0.5) * 16);
        const jy = cy + Math.round((H(cx, cy + k, 32) - 0.5) * 11);
        if (inWalk(jx, jy + 3)) continue;
        const col = PAL[Math.floor(H(jx, jy, 24) * PAL.length)];
        const kind = H(jx, jy, 25);
        if (kind < 0.58) blob(c, jx, jy, 2 + Math.floor(H(jx, jy, 26) * 3), col);
        else if (kind < 0.74) tubes(c, jx - 2, jy + 2, col, r);
        else if (kind < 0.88) anemone(c, jx, jy + 1, col === 0xf0f0f0 ? 0xff7aa8 : col);
        else branch(c, jx, jy + 3, 4 + H(jx, jy, 27) * 3, -Math.PI / 2, col, 2, r);
      }
    }
  // 벽 위 끝에 선 부채·가지 산호 (시안: 벽 위로 솟은 주황·보라·분홍·하늘 가지)
  for (let y = 2; y < CORAL_H - 16; y++)
    for (let x = 4; x < CORAL_W - 4; x += 3) {
      // 앞면 맨 위 (아래 14px 안에 걷는 곳이 있고, 바로 위는 앞면이 아닌 곳)
      if (inWalk(x, y) || !inWalk(x, y + 15) || inWalk(x, y + 13)) continue;
      if (H(x, y, 41) > 0.1) continue;
      const col = [0xff9a3a, 0xa46ae8, 0xff7aa8, 0x6ad8f0, 0xffd84a, 0xff6a5a][Math.floor(H(x, y, 42) * 6)];
      branch(c, x, y, 6 + H(x, y, 43) * 6, -Math.PI / 2 + (H(x, y, 44) - 0.5) * 0.5, col, 3, r);
    }
  // 모래 위: 물결 고리 · 조개 · 작은 해초
  for (let i = 0; i < 260; i++) {
    const x = r() * CORAL_W;
    const y = r() * CORAL_H;
    if (!inWalk(x, y) || !inWalk(x + 14, y + 6) || !inWalk(x - 14, y - 6)) continue;
    const rx = 6 + Math.floor(r() * 9);
    const ry = Math.max(2, Math.round(rx * 0.42));
    for (let a = 0; a < Math.PI * 2; a += 0.12) {
      const px2 = x + Math.cos(a) * rx;
      const py2 = y + Math.sin(a) * ry;
      R(c, px2, py2, 1, 1, Math.sin(a) > 0 ? 0x7a9680 : 0xa8c4a4, 0.55);
    }
  }
  for (let i = 0; i < 140; i++) {
    const x = r() * CORAL_W;
    const y = r() * CORAL_H;
    if (!inWalk(x, y)) continue;
    const k = r();
    if (k < 0.4) {
      R(c, x, y, 2, 1, 0xe8dcc8);
      R(c, x, y + 1, 2, 1, 0xb8a890);
    } else if (k < 0.7) {
      R(c, x, y, 1, 1, 0x6a7a6a);
      R(c, x + 1, y, 1, 1, 0x8a9a88);
    } else {
      // 작은 해초 한 포기
      const col = r() < 0.5 ? 0x4aa86a : 0x6ac08a;
      for (let k2 = 0; k2 < 3; k2++) R(c, x + k2 * 2, y - 2 - (k2 % 2) * 2, 1, 3 + (k2 % 2) * 2, col);
    }
  }
  // 벽 너머 깊은 물 가장자리 어둠
  const g = c.createRadialGradient(CORAL_W / 2, CORAL_H / 2, CORAL_H * 0.35, CORAL_W / 2, CORAL_H / 2, CORAL_W * 0.68);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(2,10,20,0.32)");
  c.fillStyle = g;
  c.fillRect(0, 0, CORAL_W, CORAL_H);
  return cv;
}

/** 무너진 산호 더미 (통로 한 칸을 막는 크기 — 바위 조각 + 깨진 산호) */
function rubble(): HTMLCanvasElement {
  const w = TILE;
  const h = TILE + 10;
  const [cv, c] = canvas(w, h);
  const r = rngOf(0xbad);
  for (let k = 0; k < 46; k++) {
    const x = 3 + r() * (w - 6);
    const y = 6 + r() * (h - 9);
    const rad = 2 + Math.floor(r() * 4);
    const col = r() < 0.7 ? mixc(ROCK, 0x6a5a98, r() * 0.7) : PAL[Math.floor(r() * PAL.length)];
    blob(c, x, y, rad, col);
  }
  for (let k = 0; k < 8; k++) branch(c, 2 + r() * (w - 4), 4 + r() * (h - 6), 3 + r() * 3, -Math.PI / 2 + (r() - 0.5) * 1.6, PAL[Math.floor(r() * 7)], 1, r);
  return cv;
}

/** 소라 등대 (거점 가운데 — 크림·분홍 소라 탑 + 꼭대기 등불) */
function conch(): HTMLCanvasElement {
  const [cv, c] = canvas(16, 26);
  // 등불
  disc(c, 8, 4, 3, 3, 0xfff2a0);
  R(c, 7, 3, 2, 2, 0xffffff);
  R(c, 6, 7, 4, 1, 0xb08a40);
  // 소라 몸 (아래로 넓어지는 나선)
  for (let y = 8; y < 24; y++) {
    const w = Math.round(2 + (y - 8) * 0.38);
    for (let x = -w; x <= w; x++) {
      const band = Math.floor((y + x * 0.6) / 3) % 2;
      R(c, 8 + x, y, 1, 1, band ? 0xf2d8c0 : 0xe8a8a0);
    }
    R(c, 8 - w, y, 1, 1, 0xa86a6a);
    R(c, 8 + w, y, 1, 1, 0xfff0e0);
  }
  // 입구 (분홍 안쪽)
  disc(c, 9, 20, 2, 2, 0xff8aa8);
  R(c, 9, 19, 1, 1, 0xffd0dc);
  R(c, 3, 24, 11, 1, 0x3a4a40, 0.6);
  return cv;
}

function beam(): HTMLCanvasElement {
  const [cv, c] = canvas(80, 64);
  for (let x = 0; x < 80; x++) {
    const t = 1 - Math.abs(x - 40) / 40;
    for (let y = 0; y < 64; y++) R(c, x, y, 1, 1, 0xd8fff0, Math.max(0, t * t * 0.55));
  }
  return cv;
}

function glow(): HTMLCanvasElement {
  const [cv, c] = canvas(48, 48);
  const g = c.createRadialGradient(24, 24, 0, 24, 24, 24);
  g.addColorStop(0, "rgba(255,248,200,0.95)");
  g.addColorStop(0.4, "rgba(255,230,140,0.45)");
  g.addColorStop(1, "rgba(255,220,120,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 48, 48);
  return cv;
}

/** 물살 화살표 (오른쪽을 가리킨다 — 돌려 쓴다) */
function chevron(): HTMLCanvasElement {
  const [cv, c] = canvas(10, 15);
  for (let i = 0; i < 7; i++) {
    R(c, 1 + i, i, 3, 1, 0x48e0f0);
    R(c, 1 + i, 14 - i, 3, 1, 0x48e0f0);
  }
  R(c, 8, 7, 2, 1, 0xa8f8ff);
  return cv;
}

function fish(): HTMLCanvasElement {
  const [cv, c] = canvas(6, 3);
  R(c, 1, 0, 4, 3, 0xd8e8f0);
  R(c, 0, 1, 1, 1, 0x9ab8c8);
  R(c, 4, 1, 1, 1, 0x141218);
  return cv;
}

/** 먹물 덩이 (부드러운 검보라) */
function ink(): HTMLCanvasElement {
  const [cv, c] = canvas(64, 64);
  const g = c.createRadialGradient(32, 32, 4, 32, 32, 32);
  g.addColorStop(0, "rgba(16,6,26,0.98)");
  g.addColorStop(0.7, "rgba(20,8,32,0.85)");
  g.addColorStop(1, "rgba(20,8,32,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return cv;
}

export function ensureCoralTextures(scene: Phaser.Scene, maze: CoralMaze): void {
  const add = (key: string, make: () => HTMLCanvasElement) => {
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, make());
  };
  // 바닥은 판(미로)마다 새로 — 지난 판 바닥은 지운다 (큰 그림이라 하나만 들고 있는다)
  for (const k of scene.textures.getTextureKeys()) if (k.startsWith("deep-coral-floor-") && k !== CORAL_TEX.floor(maze.seed)) scene.textures.remove(k);
  add(CORAL_TEX.floor(maze.seed), () => floor(maze));
  add(CORAL_TEX.beam, beam);
  add(CORAL_TEX.glow, glow);
  add(CORAL_TEX.conch, conch);
  add(CORAL_TEX.chevron, chevron);
  add(CORAL_TEX.fish, fish);
  add(CORAL_TEX.ink, ink);
  add(CORAL_TEX.rubble, rubble);
  add(CORAL_TEX.mote, () => {
    const [cv, c] = canvas(4, 4);
    R(c, 1, 0, 2, 1, 0xd8f8ff);
    R(c, 0, 1, 1, 2, 0xd8f8ff);
    R(c, 3, 1, 1, 2, 0xd8f8ff);
    R(c, 1, 3, 2, 1, 0xd8f8ff);
    R(c, 1, 1, 1, 1, 0xffffff);
    return cv;
  });
}
