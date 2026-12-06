import type { FxSpec } from "./cosmeticFx";
import { Grid, mix, type Color } from "./pixel";
import { MATE_COLORS, MATE_FISH, MATE_SPECIES, mateItemId, mateOfItem, type MateSpecies } from "@/lib/deep/mates";

// 12/5 달물결 심해 「동료 물고기」 5종 그림 (시안 ~/Desktop/목요일작업/심해시안/v3/work_fish/fish.js 그대로 옮김 — 오른쪽을 본다, 헤엄 6프레임).
// 색 1..3은 기본 그림의 색상을 돌린 것 (lib/deep/mates MATE_FISH.hues — 회색·흰색·검정은 그대로).
// 따라다니기(머리 옆에서 헤엄)는 cosmeticFx CosmeticFxSim.mate, 그림 규칙(MATE_FX_ART·MATE_FX)은 cosmeticFx FX_ART·COSMETIC_FX에 섞여 들어간다.
// 수족관 가구도 이 그림(mateFishFrame)을 미니어처로 쓴다.

export const MATE_NF = 6;

// ── 시안 그림 도구 (fish.js의 G — 원 · 타원 · 제 색 테두리) ──

const ell = (g: Grid, cx: number, cy: number, rx: number, ry: number, c: Color, a = 255) => {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
      if (d <= 1) g.set(x, y, c, a);
    }
};
const circ = (g: Grid, cx: number, cy: number, r: number, c: Color) => {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) g.set(x, y, c);
};
const hl = (g: Grid, x0: number, x1: number, y: number, c: Color) => {
  for (let x = x0; x <= x1; x++) g.set(x, y, c);
};
const lt = (c: Color, t: number) => mix(c, 0xffffff, t);
const dk = (c: Color, t: number) => mix(c, 0, t);
/** 제 색을 어둡게 한 테두리 (시안 G.outline — 둘레 가장 어두운 이웃 색 기준) */
function outline(g: Grid, k = 0.42): Grid {
  const W = g.w;
  const H = g.h;
  const src = g.px.slice();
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
      g.set(x, y, mix(mix(best, 0, k), 0x16121a, 0.3), 254);
    }
  return g;
}

const OUT = 0.42;
const wag = (f: number) => [0, 1, 1, 0, -1, -1][f % MATE_NF];

function sardine(f: number): Grid {
  const g = new Grid(17, 10);
  const back = 0x4a6c9e;
  const mid = 0x8eaccc;
  const belly = 0xe8eef4;
  ell(g, 9, 4.6, 6.4, 2.9, mid);
  for (let x = 3; x < 16; x++) {
    g.set(x, 2, back);
    if (g.get(x, 1)) g.set(x, 1, back);
  }
  hl(g, 5, 13, 3, lt(back, 0.15));
  hl(g, 4, 14, 6, belly);
  hl(g, 5, 13, 7, dk(belly, 0.12));
  // 결재 서류 (옆구리 흰 종이 + 글 줄 + 빨간 결재 도장)
  g.rect(5, 3, 6, 4, 0xf6f2e2);
  g.set(10, 3, 0xdcd4bc);
  hl(g, 6, 8, 4, 0x9a9282);
  hl(g, 6, 7, 5, 0x9a9282);
  g.set(9, 5, 0xd8343a);
  g.set(10, 5, 0xd8343a);
  g.set(9, 6, 0xa8202a);
  g.set(10, 6, 0xd8343a);
  g.set(14, 3, 0xf4f8ff);
  g.set(14, 4, 0x161218);
  g.set(15, 5, dk(mid, 0.2));
  const o = wag(f);
  g.set(3, 4 + (o > 0 ? 1 : 0), mid);
  g.set(2, 4 + o, mid);
  g.set(2, 5 + o, mid);
  g.set(1, 3 + o, back);
  g.set(1, 6 + o, mid);
  g.set(0, 2 + o, back);
  g.set(0, 7 + o, mid);
  g.set(8, 8, dk(mid, 0.1));
  g.set(7 + (f % 2), 8, mid);
  return outline(g, OUT);
}

const JELLY = { c: 0xdcf03a, hi: 0xfbffb0, lo: 0xa8c418, band: 0x2fbf6a, ten: 0xf2ff7a };
function jelly(f: number): Grid {
  const g = new Grid(15, 18);
  const k = [0, 0.4, 0.8, 1, 0.6, 0.2][f % MATE_NF];
  const rx = 5.6 - k * 0.9;
  const ry = 4.2 + k * 0.6;
  const cy = 5.2 - k * 0.3;
  ell(g, 7.5, cy, rx, ry, JELLY.c);
  for (let y = 0; y < 18; y++)
    for (let x = 0; x < 15; x++) {
      if (!g.get(x, y)) continue;
      if (x > 7.5 + rx * 0.35 && y > cy - 1) g.set(x, y, JELLY.lo);
    }
  ell(g, 5.6, cy - 1.6, 1.8, 1.2, JELLY.hi);
  // 형광펜 뚜껑 띠 (초록)
  const by = Math.round(cy + ry * 0.55);
  for (let x = 0; x < 15; x++) if (g.get(x, by)) g.set(x, by, JELLY.band);
  for (let x = 0; x < 15; x++) if (g.get(x, by + 1)) g.set(x, by + 1, dk(JELLY.band, 0.25));
  const bot = by + 2;
  (
    [
      [4, 0],
      [6, 1.3],
      [9, 2.4],
      [11, 3.6],
    ] as const
  ).forEach(([x0, ph], i) => {
    const len = 6 + (i % 2) + Math.round(k * -1);
    for (let j = 0; j < len; j++) {
      const x = Math.round(x0 + Math.sin(j * 0.9 + f * 1.05 + ph) * 0.9);
      g.set(x, bot + j, j < 2 ? JELLY.c : JELLY.ten, j > len - 2 ? 170 : 230);
    }
  });
  g.set(7, bot, JELLY.band);
  g.set(8, bot + 1, JELLY.band);
  return outline(g, 0.3);
}

const LAMP = 0xffd860;
const lampY = (f: number) => [0, 0, 1, 1, 1, 0][f % MATE_NF];
function angler(f: number): Grid {
  const g = new Grid(19, 16);
  const c = 0x3c3658;
  const top = 0x524a76;
  const bel = 0x6a6090;
  circ(g, 9, 9, 5.6, c);
  ell(g, 8, 6.5, 4, 2.2, top);
  ell(g, 9, 12.4, 3.6, 1.4, bel);
  const o = wag(f);
  g.rect(2, 7 + o, 2, 4, dk(c, 0.1));
  g.set(1, 6 + o, dk(c, 0.15));
  g.set(1, 11 + o, dk(c, 0.15));
  g.rect(12, 9, 3, 3, 0x1a1424);
  for (const x of [12, 14]) g.set(x, 9, 0xf2eee0);
  g.set(13, 11, 0xf2eee0);
  g.set(11, 6, 0xf4f0e8);
  g.set(12, 6, 0xf4f0e8);
  g.set(12, 7, 0x161218);
  g.set(11, 7, 0xd8d4cc);
  hl(g, 11, 12, 5, dk(c, 0.3));
  g.set(11, 8, 0x2a2240);
  g.set(12, 8, 0x2a2240);
  g.set(10, 13, 0xc83a4a);
  g.set(10, 14, 0xc83a4a);
  g.set(11, 14, 0x922232);
  g.set(10, 15, 0x922232);
  g.set(6, 3, top);
  g.set(7, 3, top);
  const ly = lampY(f);
  g.set(9, 3, 0x8a8478);
  g.set(10, 2, 0x8a8478);
  g.set(11, 1, 0x8a8478);
  g.set(12, 1, 0x8a8478);
  g.set(13, 1 + ly, 0x8a8478);
  g.set(13, 2 + ly, 0xb83a2a);
  g.set(14, 2 + ly, 0xb83a2a);
  g.rect(13, 3 + ly, 2, 2, LAMP);
  g.set(13, 3 + ly, 0xfff4b8);
  g.set(13, 5 + ly, 0xb83a2a);
  g.set(14, 5 + ly, 0xb83a2a);
  return outline(g, OUT);
}

function seahorse(f: number): Grid {
  const g = new Grid(13, 19);
  // 12/5 운영자: 주둥이가 새 부리처럼 보임 → 굵기 같은 대롱 + 끝 입은 네모로 뭉툭하게, 머리 위 뿔은 작은 가시 둘
  const P: Record<string, Color> = { c: 0xf0a040, h: 0xffd27a, l: 0xffd890, o: 0xc8782a, s: 0xe09038, m: 0xa85e20, e: 0x161218, b: 0x3a6ac8, W: 0xf6f6f0, w: 0x9ab8e8 };
  const A = [
    "....h.h.....",
    "...occch....",
    "..occccc....",
    "..occecccccm",
    "..ooccccsssm",
    "...occc.....",
    "...occcb....",
    "..occcclb...",
    "..occccWW...",
    "..occccww...",
    "...occccl...",
    "....occcl...",
    ".....occ....",
    "......oc....",
    ".......c.cc.",
    ".......c..c.",
    "........cc..",
  ];
  A.forEach((r, y) => [...r].forEach((ch, x) => P[ch] !== undefined && g.set(x, y + 1, P[ch])));
  const k = [0, 1, 2, 1, 0, 1][f % MATE_NF];
  g.set(1, 10, 0xffe8b0);
  if (k >= 1) g.set(1, 9, 0xffe8b0);
  if (k !== 1) g.set(1, 11, 0xffe8b0);
  if (k === 2) g.set(0, 10, 0xfff4d0);
  return outline(g, OUT);
}

function turtle(f: number): Grid {
  const g = new Grid(22, 14);
  const P: Record<string, Color> = { S: 0x4f8a4a, L: 0x7ab460, d: 0x356634, R: 0xd2b874, k: 0x9cc27e, e: 0x161218, w: 0xfafaf4, m: 0x6e9254, p: 0xf07090, P: 0xf8a8c8, Y: 0xf8d040, G: 0x5aa040, W: 0xf4f0e6, V: 0xd8d0c0 };
  const A = [
    "...............ww...",
    ".....SSSSSS...kkwwk.",
    "...SSLLLSSSS..kkekkk",
    "..SSLSdSSdSSS.kkkkm.",
    "..SSSSSSSSSSSSkkk...",
    ".SSdSSdSSdSSSS..pYP.",
    ".RRRRRRRRRRRRR..PpY.",
    "................GWG.",
    "................WWW.",
    ".................V..",
  ];
  const fl = 0x74985a;
  const p = [0, 1, 1, 0, 0, 0][f % MATE_NF];
  const q = [0, 0, 1, 1, 0, 0][f % MATE_NF];
  g.rect(12, 9 + p, 3, 1, fl);
  g.rect(13, 10 + p, 2, 1, fl);
  g.rect(2 - q, 9, 2, 1, fl);
  g.rect(2 - q, 10, 2, 1, fl);
  A.forEach((r, y) => [...r].forEach((ch, x) => P[ch] !== undefined && g.set(x + 1, y + 2, P[ch])));
  g.set(1, 8, fl);
  return outline(g, OUT);
}

const DRAW: Record<MateSpecies, (f: number) => Grid> = { sardine, jelly, angler, seahorse, turtle };
/** 종마다 한 프레임 크기 */
export const MATE_SIZE: Readonly<Record<MateSpecies, readonly [number, number]>> = { sardine: [17, 10], jelly: [15, 18], angler: [19, 16], seahorse: [13, 19], turtle: [22, 14] };
/** 밤에 빛나는 물고기의 빛 색 (해파리 = 형광, 초롱아귀 = 초롱). 색을 바꾸면 빛도 같이 돈다 */
export const MATE_GLOW: Readonly<Partial<Record<MateSpecies, Color>>> = { jelly: 0xd8ff48, angler: 0xffc860 };

// ── 색 바꾸기 (색상 돌리기 — 시안 hue-rotate) ──

function rgb2hsl(c: Color): [number, number, number] {
  const r = ((c >> 16) & 255) / 255;
  const g = ((c >> 8) & 255) / 255;
  const b = (c & 255) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h: number, s: number, l: number): Color {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}
/** 색상만 deg도 돌린다 (채도 낮은 색 — 흰 종이·회색 낚싯대·검은 눈 — 은 그대로) */
export function hueShift(c: Color, deg: number): Color {
  const [h, s, l] = rgb2hsl(c);
  if (s < 0.18) return c;
  return hsl2rgb((((h + deg) % 360) + 360) % 360, s, l);
}
export const mateHue = (species: MateSpecies, color: number): number => (color > 0 ? (MATE_FISH[species].hues[color - 1] ?? 0) : 0);
/** 빛 색 (색을 바꾸면 같이) */
export function mateGlowColor(species: MateSpecies, color: number): Color | null {
  const g = MATE_GLOW[species];
  return g === undefined ? null : hueShift(g, mateHue(species, color));
}

const frameMemo = new Map<string, Grid>();
/** 한 프레임 (오른쪽을 본다 — flip이면 왼쪽). 수족관 미니어처·아이콘·연출 그림이 같이 쓴다 */
export function mateFishFrame(species: MateSpecies, color: number, frame: number, flip = false): Grid {
  const f = ((frame % MATE_NF) + MATE_NF) % MATE_NF;
  const key = `${species}|${color}|${f}|${flip ? 1 : 0}`;
  const hit = frameMemo.get(key);
  if (hit) return hit;
  let g = DRAW[species](f);
  const deg = mateHue(species, color);
  if (deg) for (let i = 0; i < g.px.length; i++) {
    const v = g.px[i];
    const a = v & 255;
    if (a) g.px[i] = Grid.rgba(hueShift(v >>> 8, deg), a);
  }
  if (flip) g = g.mirrored();
  frameMemo.set(key, g);
  return g;
}

/** 빛 점 (프레임 안 좌표, 오른쪽을 볼 때). 빛나지 않는 물고기는 null */
export function mateLightAt(species: MateSpecies, frame: number): [number, number] | null {
  if (species === "angler") return [13.5, 4 + lampY(frame)];
  if (species === "jelly") return [7.5, 6];
  return null;
}

// ── cosmeticFx 그림·규칙 ──

type Cap<S extends string> = S extends `${infer A}${infer B}` ? `${Uppercase<A>}${B}` : S;
export type MateArtId = `mate${Cap<MateSpecies>}${0 | 1 | 2 | 3}`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const mateArtId = (species: MateSpecies, color: number) => `mate${cap(species)}${color}` as MateArtId;

function sheet(species: MateSpecies, color: number): () => Grid {
  return () => {
    const [w, h] = MATE_SIZE[species];
    const g = new Grid(w * MATE_NF, h);
    for (let f = 0; f < MATE_NF; f++) g.draw(mateFishFrame(species, color, f), f * w, 0);
    return g;
  };
}

/** 헤엄 6프레임 시트 (종 × 색). 빛 번짐 그림 mateGlow (흰 원 — 색은 tint로) */
export const MATE_FX_ART = {
  ...(Object.fromEntries(
    MATE_SPECIES.flatMap((s) => Array.from({ length: MATE_COLORS }, (_, c) => [mateArtId(s, c), { w: MATE_SIZE[s][0], h: MATE_SIZE[s][1], frames: MATE_NF, build: sheet(s, c) }])),
  ) as Record<MateArtId, { w: number; h: number; frames: number; build: () => Grid }>),
  mateGlow: {
    w: 24,
    h: 24,
    frames: 1,
    build: () => {
      const g = new Grid(24, 24);
      for (let y = 0; y < 24; y++)
        for (let x = 0; x < 24; x++) {
          const d = Math.hypot(x + 0.5 - 12, y + 0.5 - 12) / 12;
          if (d < 1) g.set(x, y, 0xffffff, Math.round(255 * (1 - d) ** 1.6 * 0.9));
        }
      return g;
    },
  },
};

/** 동료 물고기 연출 규칙 (아이템 id → 머리 옆에서 헤엄치는 그림) */
export const MATE_FX: Readonly<Record<string, FxSpec>> = Object.fromEntries(
  MATE_SPECIES.flatMap((s) => Array.from({ length: MATE_COLORS }, (_, c) => [mateItemId(s, c), { kind: "mate", art: mateArtId(s, c), species: s, color: c } satisfies FxSpec])),
);

/** 아이콘 (32×32 — protocol itemIconBase가 mf_*는 32): 둘째 프레임을 가운데에 */
export function mateIconGrid(id: string): Grid | null {
  const m = mateOfItem(id);
  if (!m) return null;
  const g = new Grid(32, 32);
  const fr = mateFishFrame(m.species, m.color, 1);
  g.draw(fr, Math.floor((32 - fr.w) / 2), Math.floor((32 - fr.h) / 2));
  return g;
}
