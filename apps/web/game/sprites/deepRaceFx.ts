import type { FxArtId, FxCmd, FxInput, FxSpec } from "./cosmeticFx";
import { Grid, mix, type Color } from "./pixel";
import { auraCoreW, auraFloorY } from "./auraFit";

// 12/5 「달물결 심해」 심해 레이스 주간 1위 오라 (레이스 오라 칸 — protocol RACE_AURA.deep, 1위가 한 주 빌려 입는다).
// 시안 ~/Desktop/목요일작업/심해시안/레이스/work/auras.js (aura_glow·aura_ink·aura_duo.mp4) 그대로 옮겼다 — 움직임·색·주기 같다.
// 그림(DEEP_FX_ART)은 cosmeticFx FX_ART에, 규칙(DEEP_FX)은 COSMETIC_FX에 섞이고, 움직임(deepRaceAura)은 cosmeticFx aura()가 그리기 도우미를 넘겨 그린다
// (이 파일은 cosmeticFx를 타입으로만 읽는다 — chairFx와 같은 짜임). 모두 미리 구운 그림, 한 사람에 오라 22~36장 (회장님 독대 오라 상한 40 안).
//  dp_aura_glow 심해 생물발광 오라 (심해 깊이 1위): 발밑 청록 빛 + 퍼지는 소나 물결 고리 셋, 몸 뒤 심해 빛,
//    분홍 해파리 둘이 몸 둘레를 둥실 돌고, 거품 여섯이 흔들리며 솟고, 청록·연두 플랑크톤 여덟이 반짝인다
//  dp_aura_ink 반려 도장 잉크 오라 (결재권자 피해량 1위): 발밑 붉은 인주 점선 고리가 돌고, 3.2초마다 큰 도장이 옆(번갈아)에 쾅 —
//    「반려」 붉은 자국이 남았다 바래고 잉크가 튄다. 잉크 방울 여섯이 몸 둘레를 돌며 오르고, 반려 서류 셋이 팔랑 떠오른다
//  dp_aura_duo 심해 전결 해류 오라 (2관왕): 위에서 비치는 청록·금 빛줄기 다섯, 진주를 태운 해류 두 갈래가 몸을 감아 오르고,
//    4초마다 금 「전결」 도장이 발 옆에 꾹 — 금 인장 고리와 청록·금 물결이 퍼지고 「전결」 금 글자가 남는다. 머리 위 뒤로 금빛 해파리 하나

export type DeepMotion = "dpGlow" | "dpInk" | "dpDuo";

/** cosmeticFx가 넘겨주는 그리기 도우미 (chairFx ChairDraw와 같은 모양) */
export type DeepDraw = {
  push: (art: FxArtId, frame: number, x: number, y: number, o?: Partial<FxCmd>) => void;
  around: (z: number, o: Partial<FxCmd>, light?: boolean) => Partial<FxCmd>;
  night: boolean;
  /** 몸 그림 depth */
  depth: number;
};

// ── 굽기 도우미 ──

/** 반투명 겹쳐 칠하기 (캔버스 source-over와 같다 — 시안이 캔버스에 겹쳐 그린 모습 그대로) */
function put(g: Grid, x: number, y: number, c: Color, a = 1): void {
  x = Math.round(x);
  y = Math.round(y);
  if (a <= 0 || x < 0 || y < 0 || x >= g.w || y >= g.h) return;
  a = Math.min(1, a);
  const v = g.get(x, y);
  const ea = (v & 255) / 255;
  if (ea <= 0 || a >= 1) return g.set(x, y, c, Math.round(a * 255));
  const oa = a + ea * (1 - a);
  g.set(x, y, mix(v >>> 8, c, a / oa), Math.round(oa * 255));
}

function art(g: Grid, rows: readonly string[], pal: Record<string, Color>, X: number, Y: number, a = 1, flip = false): void {
  rows.forEach((r, j) => [...r].forEach((ch, i) => ch !== "." && pal[ch] !== undefined && put(g, X + (flip ? r.length - 1 - i : i), Y + j, pal[ch], a)));
}

/** 가운데 진하고 가장자리로 사라지는 타원 빛 (시안 glowEll) */
function glowEll(g: Grid, cx: number, cy: number, rx: number, ry: number, c: Color, a: number): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry);
      if (d <= 1) put(g, x, y, c, a * (1 - d) ** 0.8);
    }
}

/** 점으로 찍은 타원 고리 (시안 ring — dash가 있으면 점선) */
function ringPts(g: Grid, cx: number, cy: number, rx: number, ry: number, c: Color, a: number, dash?: (t: number) => boolean): void {
  const n = Math.ceil((rx + ry) * 3.2);
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    if (dash && !dash(t)) continue;
    put(g, Math.floor(cx + Math.cos(t) * rx), Math.floor(cy + Math.sin(t) * ry), c, a);
  }
}

function frames(w: number, h: number, n: number, draw: (g: Grid, f: number) => void): () => Grid {
  return () => {
    const g = new Grid(w * n, h);
    for (let f = 0; f < n; f++) {
      const one = new Grid(w, h);
      draw(one, f);
      g.draw(one, f * w, 0);
    }
    return g;
  };
}

function h01(i: number, salt = 0): number {
  let h = Math.imul((i + 1) * 374761393 + salt * 668265263, 2246822519);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ── 시안 그림 그대로 ──

const JELLY = [
  ["..aaa..", ".aAAAa.", "aAWAAAa", "aaaaaaa", ".t.t.t."],
  [".t.t.t.", "t..t..t", ".t...t."],
  ["t.t..t.", ".t.t.t.", "..t...t"],
] as const;
const JP: Record<string, Color> = { a: 0xff8ad0, A: 0xffc8ec, W: 0xffffff, t: 0x7ff0e0 };
const JP_GOLD: Record<string, Color> = { ...JP, a: 0xf6c83a, A: 0xfff4b0 };
const BUB = [".b.", "bWb", ".b."];
const GL = {
  ban: ["#..#..#..", "#..#..#..", "####..###", "#..#..#..", "####..#..", ".........", ".#.......", ".#.......", ".#.......", ".#######."],
  ryeo: ["####...#.", "...#...#.", "####.###.", "#......#.", "####.###.", ".......#.", ".......#.", ".......#.", ".......#.", ".......#."],
  jeon: ["#####..#.", "..#....#.", ".#.#.###.", "#...#..#.", ".......#.", ".........", ".#.......", ".#.......", ".#.......", ".#######."],
  gyeol: ["#####..#.", "....#.##.", "....#..#.", "...#..##.", "..#....#.", ".#######.", ".......#.", ".#######.", ".#.......", ".#######."],
};
const joinG = (a: readonly string[], b: readonly string[]) => a.map((r, i) => r + "." + b[i]);
const BANRYEO = joinG(GL.ban, GL.ryeo);
const JEONGYEOL = joinG(GL.jeon, GL.gyeol);
/** 도장 11×11: 상아 손잡이 · 몸통 · 인주 면 */
const STAMP = ["....hil....", "...hiiil...", "...hiiil...", "....hil....", "...hiiil...", "..hiiiiil..", ".hiiiiiiil.", "crrRRRRRrrc", "hgggggggggl", "mgggggggggl", "dIIIIIIIIId"];
const STAMP_INK: Record<string, Color> = { h: 0xfff8e8, i: 0xf0e4c8, l: 0xc8b48c, c: 0xa81c2a, r: 0xe8343c, R: 0xff6a6a, g: 0x5a4a6a, m: 0x7a6a8a, d: 0x3a2a3a, I: 0xe8343c };
const STAMP_GOLD: Record<string, Color> = { h: 0xfff4b0, i: 0xf6c83a, l: 0xb8841a, c: 0x1d6e7a, r: 0x2a9a9c, R: 0x6fd8cc, g: 0xe0a828, m: 0xfff4b0, d: 0x84540e, I: 0xe8343c };
const DOC = ["PPPPq", "PkkPq", "PPPPq", "PkPPq", "PRRPq", "PRrPq", "qqqqq"];
const DOCP: Record<string, Color> = { P: 0xf8f4ea, q: 0xc8c0b0, k: 0x8a8478, R: 0xe8343c, r: 0xa81c2a };
const DROP = [".r.", "rRr", "rrr", ".d."];
const DROPP: Record<string, Color> = { r: 0xd8283a, R: 0xff8a8a, d: 0x8a1428 };
const PEARL = ["pP", "Pq"];
const PEP: Record<string, Color> = { P: 0xfff8f4, p: 0xffffff, q: 0xe0b8d0 };

const TEAL = 0x2ad8d0;
const TEAL_HI = 0x9afff0;
const INK = 0xe8343c;
const GOLD = 0xf6c83a;
const GOLD_HI = 0xfff4b0;

/** 발밑 빛 36×12 (0 청록 · 1 붉은 인주) — 시안 반지름 = 17.5 × sx */
const FLOOR_RX = 17.5;
const FLOOR_RY = 5.5;
/** 몸 뒤 빛 28×40 (0 심해 남청 · 1 청록 · 2 진홍 · 3 심연 청록 · 4 금) — 시안 반지름 = 14 × sx, 20 × sy */
const BACK_COLS: readonly Color[] = [0x0a6a8a, 0x1fc0c0, 0xc8203a, 0x1d6e7a, GOLD];
/** 퍼지는 물결 고리 52×18: 묶음(0 흰 · 1 청록 · 2 금) × 6단계 [반지름 x 처음→끝, 반지름 y 처음→끝] */
const WAVE_SETS: readonly (readonly [Color, number, number, number, number])[] = [
  [0xfff0f0, 10, 18, 4, 7],
  [TEAL_HI, 13, 25, 4, 8],
  [GOLD_HI, 10, 18, 3, 6],
];
const WAVE_STEPS = 6;

export const DEEP_FX_ART = {
  dpFloor: { w: 36, h: 12, frames: 2, build: frames(36, 12, 2, (g, f) => glowEll(g, 18, 6, FLOOR_RX, FLOOR_RY, f ? INK : TEAL, 1)) },
  dpBack: { w: 28, h: 40, frames: BACK_COLS.length, build: frames(28, 40, BACK_COLS.length, (g, f) => glowEll(g, 14, 20, 14, 20, BACK_COLS[f], 1)) },
  /** 소나 물결 고리 44×14 (8단계 — 반지름 6 → 20, 앞 반은 밝은 청록) */
  dpSonar: {
    w: 44,
    h: 14,
    frames: 8,
    build: frames(44, 14, 8, (g, f) => {
      const u = (f + 0.5) / 8;
      ringPts(g, 22, 7, 6 + u * 14, 2 + u * 4, u < 0.5 ? TEAL_HI : TEAL, 1);
    }),
  },
  /** 붉은 인주 점선 고리 26×9 (8단계 회전) */
  dpInkRing: { w: 26, h: 9, frames: 8, build: frames(26, 9, 8, (g, f) => ringPts(g, 13, 4.5, 11, 3.4, INK, 0.9, (a) => ((a / (Math.PI * 2)) * 8 + f / 8) % 1 < 0.6)) },
  /** 금 전결 인장 고리 30×10 (8단계 회전 — 바깥 금 점선 + 안쪽 흰 금 고리) */
  dpDuoRing: {
    w: 30,
    h: 10,
    frames: 8,
    build: frames(30, 10, 8, (g, f) => {
      ringPts(g, 15, 5, 13, 4, GOLD, 1, (a) => ((a / (Math.PI * 2)) * 10 + f / 8) % 1 < 0.65);
      ringPts(g, 15, 5, 9, 2.8, GOLD_HI, 0.7);
    }),
  },
  /** 퍼지는 물결 고리 (도장이 찍힐 때) */
  dpWave: {
    w: 52,
    h: 18,
    frames: WAVE_SETS.length * WAVE_STEPS,
    build: frames(52, 18, WAVE_SETS.length * WAVE_STEPS, (g, f) => {
      const [c, rx0, rx1, ry0, ry1] = WAVE_SETS[Math.floor(f / WAVE_STEPS)];
      const v = ((f % WAVE_STEPS) + 0.5) / WAVE_STEPS;
      ringPts(g, 26, 9, rx0 + (rx1 - rx0) * v, ry0 + (ry1 - ry0) * v, c, 1);
    }),
  },
  /** 해파리 7×8: 0~5 분홍 (움찔 0·1 × 다리 3장), 6~8 금빛 (2관왕 — 다리 3장) */
  dpJelly: {
    w: 7,
    h: 8,
    frames: 9,
    build: frames(7, 8, 9, (g, f) => {
      if (f >= 6) {
        const k = f - 6;
        art(g, JELLY[0].slice(0, 4), JP_GOLD, 0, 0, 0.9);
        art(g, k ? JELLY[k] : JELLY[1], JP, 0, 4, 0.8);
        return;
      }
      const sq = Math.floor(f / 3);
      const k = f % 3;
      art(g, JELLY[0].slice(sq, 5), JP, 0, sq, 0.95);
      art(g, k === 0 ? JELLY[0].slice(4) : JELLY[k], JP, 0, 5, 0.85);
    }),
  },
  /** 거품 3×3 (0 큰 거품 · 1 작은 거품) */
  dpBub: {
    w: 3,
    h: 3,
    frames: 2,
    build: frames(3, 3, 2, (g, f) => {
      if (f === 0) art(g, BUB, { b: 0x9ae8ff, W: 0xffffff }, 0, 0);
      else {
        put(g, 1, 1, 0xc8f8ff);
        put(g, 1, 0, 0xffffff, 0.6);
      }
    }),
  },
  /** 플랑크톤 반짝 3×3 (0 청록 점 · 1 청록 십자 · 2 연두 점 · 3 연두 십자) */
  dpPlank: {
    w: 3,
    h: 3,
    frames: 4,
    build: frames(3, 3, 4, (g, f) => {
      put(g, 1, 1, f < 2 ? 0x7fffd8 : 0xb8ff7a);
      if (f % 2) for (const [x, y] of [[0, 1], [2, 1], [1, 0], [1, 2]] as const) put(g, x, y, 0x7fffd8, 0.5);
    }),
  },
  /** 찍힌 「반려」 자국 21×13 (붉은 네모 테 + 글자) */
  dpBanryeo: {
    w: 21,
    h: 13,
    frames: 1,
    build: () => {
      const g = new Grid(21, 13);
      for (let i = 0; i < 21; i++) {
        put(g, i, 0, INK, 0.9);
        put(g, i, 12, INK, 0.9);
      }
      for (let j = 0; j < 13; j++) {
        put(g, 0, j, INK, 0.9);
        put(g, 20, j, INK, 0.9);
      }
      art(g, BANRYEO, { "#": INK }, 1, 2);
      return g;
    },
  },
  /** 「전결」 금 글자 19×10 */
  dpJeongyeol: { w: 19, h: 10, frames: 1, build: () => { const g = new Grid(19, 10); art(g, JEONGYEOL, { "#": GOLD }, 0, 0); return g; } },
  /** 큰 도장 11×11 (0 붉은 인주 · 1 금 전결) */
  dpStamp: { w: 11, h: 11, frames: 2, build: frames(11, 11, 2, (g, f) => art(g, STAMP, f ? STAMP_GOLD : STAMP_INK, 0, 0)) },
  dpDrop: { w: 3, h: 4, frames: 1, build: () => { const g = new Grid(3, 4); art(g, DROP, DROPP, 0, 0); return g; } },
  /** 반려 서류 5×7 (팔랑이는 세 장: 앞 · 좁게 · 날) */
  dpDoc: {
    w: 5,
    h: 7,
    frames: 3,
    build: frames(5, 7, 3, (g, f) => art(g, f === 1 ? DOC.map((r) => "." + r.slice(1, 4) + ".") : f === 2 ? DOC.map((r) => ".." + r[1] + "..") : DOC, DOCP, 0, 0)),
  },
  dpPearl: { w: 2, h: 2, frames: 1, build: () => { const g = new Grid(2, 2); art(g, PEARL, PEP, 0, 0); return g; } },
  /** 튄 잉크 한 점 */
  dpSpat: { w: 1, h: 1, frames: 1, build: () => { const g = new Grid(1, 1); put(g, 0, 0, 0xd8283a); return g; } },
  /** 해류 점 1×2 (0 금 · 1 청록 · 2 흰) — 위 점 + 흐린 꼬리 */
  dpCur: {
    w: 1,
    h: 2,
    frames: 3,
    build: frames(1, 2, 3, (g, f) => {
      const c = [GOLD, 0x6fd8cc, 0xffffff][f];
      put(g, 0, 0, c);
      put(g, 0, 1, c, 0.45);
    }),
  },
  /** 위에서 비치는 빛줄기 다섯 32×64 (4장 — 줄마다 흔들리고 숨 쉰다, 아래로 갈수록 밝게) */
  dpShafts: {
    w: 32,
    h: 64,
    frames: 4,
    build: frames(32, 64, 4, (g, f) => {
      const p = (f / 4) * Math.PI * 2;
      for (let i = 0; i < 5; i++) {
        const X = 4 + i * 6 + Math.round(Math.sin(p + i) * 1.5);
        const c = i % 2 ? GOLD : TEAL;
        const br = 0.25 + 0.2 * Math.sin(p * 1.3 + i * 1.7);
        for (let y = 0; y < 64; y++) {
          const k = y / 64;
          put(g, X, y, c, br * k);
          put(g, X + 1, y, c, br * k * 0.6);
        }
      }
    }),
  },
} as const;

/** 착용 규칙 — 오라 (cosmeticFx COSMETIC_FX에 섞인다) */
export const DEEP_FX = {
  dp_aura_glow: { kind: "aura", motion: "dpGlow" },
  dp_aura_ink: { kind: "aura", motion: "dpInk" },
  dp_aura_duo: { kind: "aura", motion: "dpDuo" },
} satisfies Record<string, FxSpec>;

// ── 움직임 ──

const INK_SLAM_MS = 3200;
const INK_HIT = 0.18;
const DUO_SLAM_MS = 4000;
const DUO_HIT = 0.16;

/** core = 12/12 오라 본체 가로 (몸 폭 + 양쪽 3.5px — auraFit): 발밑 빛·고리·몸 뒤 빛을 이 폭에 맞춘다 (퍼지는 물결·입자는 그대로) */
type Base = { calm: boolean; T: number; bx: number; fy: number; top: number; midY: number; back: number; k: number; W: number; floor: "ground" | "body"; floorDepth: number; core: number };
function base(f: FxInput, t: number, d: DeepDraw, still: number): Base {
  const calm = f.reduced || !!f.still;
  const back = d.depth - 0.3;
  // 12/12 타는 펫이면 발밑 고리·바닥 빛은 탈것 발(땅)에 (auraFloorY)
  const fy = Math.round(auraFloorY(f));
  const lifted = f.y - fy > 3;
  return {
    calm,
    // 멈춘 그림은 가장 보기 좋은 한 장면 (시각과 무관)
    T: calm ? still : t,
    bx: f.x,
    fy,
    top: f.artTop,
    midY: Math.round(f.headY - f.artTop * 0.5),
    back,
    k: d.night ? 1 : 0.8,
    W: f.aura?.wide ?? 1,
    floor: lifted ? "body" : "ground",
    floorDepth: lifted ? back - 0.04 : 0,
    core: auraCoreW(f.bodyW, f.scale ?? 1),
  };
}

export function deepRaceAura(motion: DeepMotion, f: FxInput, t: number, d: DeepDraw): void {
  // 화면 밖이면 그리지 않는다 (다른 레이스 오라와 같은 규칙)
  if (f.offscreen || f.hidden) return;
  if (motion === "dpGlow") return glowAura(f, t, d);
  if (motion === "dpInk") return inkAura(f, t, d);
  return duoAura(f, t, d);
}

/** ① 심해 생물발광 오라 (그림 22장) */
function glowAura(f: FxInput, t: number, d: DeepDraw): void {
  const { calm, T, bx, fy, top, midY, back, k, W, floor, floorDepth, core } = base(f, t, d, 900);
  const pulse = 0.8 + 0.2 * Math.sin(T / 520);
  // 발밑 청록 빛 + 소나 물결 고리 셋 (발밑에서 퍼진다)
  d.push("dpFloor", 0, bx, fy, { sx: (core / 2 / FLOOR_RX) * W, sy: 4.5 / FLOOR_RY, alpha: 0.55 * pulse * k, layer: floor, add: true, depth: floorDepth });
  for (let i = 0; i < 3; i++) {
    const u = (T / 2100 + i / 3) % 1;
    d.push("dpSonar", Math.min(7, Math.floor(u * 8)), bx, fy, { sx: W, alpha: (1 - u) * 0.9, layer: floor, add: true, depth: floorDepth + 0.001 });
  }
  // 몸 뒤 심해 빛
  d.push("dpBack", 0, bx, midY, { sx: (core / 28) * W, sy: (top * 0.62) / 20, alpha: 0.55 * pulse * k, layer: "body", add: true, depth: back });
  d.push("dpBack", 1, bx, midY + 2, { sx: (9 / 14) * W, sy: (top * 0.45) / 20, alpha: 0.45 * pulse * k, layer: "body", add: true, depth: back + 0.01 });
  // 해파리 둘: 몸 둘레를 천천히 돌며 둥실 (뒤쪽 반은 몸 뒤)
  for (let i = 0; i < 2; i++) {
    const a = T / 1700 + i * Math.PI;
    const z = Math.sin(a);
    const x = bx + Math.cos(a) * 13 * W + 0.5;
    const y = midY - 8 + Math.sin(T / 400 + i * 2) * 2 + i * 6 + 4;
    const fr = (Math.floor(T / 360 + i) % 2) * 3 + (Math.floor(T / 180 + i) % 3);
    d.push("dpJelly", fr, Math.round(x), Math.round(y), d.around(z, {}));
    // 밤: 앞쪽 해파리는 빛 층에 살짝 한 번 더 (하얗게 날아가지 않게)
    if (d.night && z >= 0) d.push("dpJelly", fr, Math.round(x), Math.round(y), { alpha: 0.22, layer: "light", depth: 0 });
  }
  // 거품 여섯: 발치에서 흔들리며 솟는다
  for (let i = 0; i < 6; i++) {
    const u = (T / 2600 + i / 6 + h01(i, 3) * 0.1) % 1;
    const a = i * 2.1 + u * 3;
    const z = Math.sin(a);
    const x = bx + Math.cos(a) * (9 + 3 * h01(i, 1)) * W + (calm ? 0 : Math.sin(T / 300 + i) * 1.2);
    const y = fy - 3 - u * (top + 10);
    d.push("dpBub", i % 3 === 0 ? 0 : 1, Math.round(x), Math.round(y), d.around(z, { alpha: Math.sin(Math.PI * u) ** 0.6 }, true));
  }
  // 플랑크톤 반짝 여덟 (청록·연두 — 몸 둘레 여기저기서 켜졌다 꺼진다)
  for (let i = 0; i < 8; i++) {
    const per = 1100 + i * 140;
    const n = Math.floor(T / per + i * 0.31);
    const u = (T / per + i * 0.31) % 1;
    const a = h01(n, 20 + i) * Math.PI * 2;
    const r = 10 + h01(n, 40 + i) * 7;
    const tw = Math.sin(Math.PI * u);
    if (tw < 0.05) continue;
    d.push("dpPlank", (i % 2 ? 0 : 2) + (tw > 0.7 ? 1 : 0), Math.round(bx + Math.cos(a) * r * W), Math.round(midY + Math.sin(a) * top * 0.55), { alpha: tw, layer: "light", depth: 0 });
  }
}

/** ② 반려 도장 잉크 오라 (그림 21장 안팎) */
function inkAura(f: FxInput, t: number, d: DeepDraw): void {
  const { calm, T, bx, fy, top, midY, back, k, W, floor, floorDepth, core } = base(f, t, d, INK_SLAM_MS * 0.3);
  // 쾅 시각 (사람마다 어긋나게)
  const T2 = calm ? T : T + (Math.round(bx) % 97) * 13;
  const cyc = Math.floor(T2 / INK_SLAM_MS);
  const u = (T2 % INK_SLAM_MS) / INK_SLAM_MS;
  const side = cyc % 2 ? 1 : -1;
  const sx = bx + side * 21 * W;
  // 발밑 붉은 빛 + 인주 점선 고리 (돈다)
  d.push("dpFloor", 1, bx, fy, { sx: (core / 2 / FLOOR_RX) * W, sy: 4 / FLOOR_RY, alpha: 0.35 * (k + 0.2), layer: floor, add: true, depth: floorDepth });
  d.push("dpInkRing", Math.floor(((T / 900) % 1) * 8), bx, fy, { sx: (core / 22) * W, layer: floor, depth: floorDepth + 0.001 });
  // 찍힌 자국: 붉은 네모 테 + 「반려」 (바래 간다) · 튄 잉크
  if (u > INK_HIT) {
    const al = Math.min(1, (1 - u) * 1.6);
    d.push("dpBanryeo", 0, Math.round(sx), fy - 3, { alpha: al, layer: floor, depth: floorDepth + 0.002 });
    const v = Math.min(1, (u - INK_HIT) / 0.2);
    if (v < 1)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.4;
        d.push("dpSpat", 0, Math.round(sx + Math.cos(a) * (8 + v * 6)), Math.round(fy - 3 + Math.sin(a) * (3 + v * 3)), { alpha: (1 - v) * 0.9, layer: floor, depth: floorDepth + 0.003 });
      }
  }
  // 몸 뒤 붉은 빛
  d.push("dpBack", 2, bx, midY, { sx: (core / 28) * W, sy: (top * 0.55) / 20, alpha: 0.28 * (k + 0.2), layer: "body", add: true, depth: back });
  // 떨어지는 도장 (몸 옆, 몸 앞) → 쾅 하면 흰 물결
  if (u < 0.42) {
    const fall = Math.min(1, u / INK_HIT);
    const lift = u > INK_HIT ? Math.min(1, (u - INK_HIT) / 0.24) : 0;
    const y = fy - 11 - (1 - fall * fall) * 26 - lift * 18 + 5.5;
    const al = u > INK_HIT ? 1 - lift : 1;
    d.push("dpStamp", 0, Math.round(sx + 0.5), Math.round(y), { alpha: al, layer: "body", depth: d.depth + 0.1 });
    if (d.night) d.push("dpStamp", 0, Math.round(sx + 0.5), Math.round(y), { alpha: 0.3 * al, layer: "light", depth: 0 });
    if (u > INK_HIT && u < INK_HIT + 0.08) {
      const v = (u - INK_HIT) / 0.08;
      // 12/12 몸 쪽으로 번지는 물결이 몸을 덮지 않게 몸 뒤에서 더해 그린다 (앞뒤 깊이 검사)
      d.push("dpWave", Math.min(WAVE_STEPS - 1, Math.floor(v * WAVE_STEPS)), Math.round(sx), fy - 3, { alpha: 1 - v, layer: "body", add: true, depth: back - 0.05 });
    }
  }
  // 잉크 방울 여섯: 몸 둘레를 돌며 오르다 톡 터진다
  for (let i = 0; i < 6; i++) {
    const u2 = (T / 2300 + i / 6 + h01(i, 7) * 0.1) % 1;
    const a = i * 1.9 + u2 * 4 + T / 1600;
    const z = Math.sin(a);
    const x = bx + Math.cos(a) * (11 - 3 * u2) * W + 0.5;
    const y = fy - 4 - u2 * (top + 8) + 2;
    d.push("dpDrop", 0, Math.round(x), Math.round(y), d.around(z, { alpha: Math.sin(Math.PI * u2) ** 0.5 }));
  }
  // 반려 서류 셋: 팔랑이며 떠올라 사라진다
  for (let i = 0; i < 3; i++) {
    const u3 = (T / 3800 + i / 3) % 1;
    const a = i * 2.1 + u3 * 2 + T / 5000;
    const z = Math.sin(a);
    const x = bx + Math.cos(a) * 12 * W + (calm ? 0 : Math.sin(T / 500 + i) * 1.5) + 0.5;
    const y = fy - 8 - u3 * (top + 6) + 3.5;
    const fr = Math.floor(T / 220 + i) % 4;
    d.push("dpDoc", fr === 1 ? 1 : fr === 2 ? 2 : 0, Math.round(x), Math.round(y), d.around(z, { alpha: Math.sin(Math.PI * u3) ** 0.6, flip: i % 2 === 1 }));
  }
}

/** ③ 심해 전결 해류 오라 (2관왕 — 그림 34장 안팎) */
function duoAura(f: FxInput, t: number, d: DeepDraw): void {
  const { calm, T, bx, fy, top, midY, back, k, W, floor, floorDepth, core } = base(f, t, d, DUO_SLAM_MS * 0.3);
  const T2 = calm ? T : T + (Math.round(bx) % 89) * 17;
  const u = (T2 % DUO_SLAM_MS) / DUO_SLAM_MS;
  const pulse = 0.8 + 0.2 * Math.sin(T / 600);
  // 발밑 청록 빛 + 금 전결 인장 고리 (점선이 돈다 — 찍히면 밝게)
  d.push("dpFloor", 0, bx, fy, { sx: ((core / 2 + 1) / FLOOR_RX) * W, sy: 5 / FLOOR_RY, alpha: 0.5 * pulse * k, layer: floor, add: true, depth: floorDepth });
  d.push("dpDuoRing", Math.floor(((T / 800) % 1) * 8), bx, fy, { sx: (core / 26) * W, alpha: u > DUO_HIT ? 0.95 : 0.55, layer: floor, depth: floorDepth + 0.001 });
  if (u > DUO_HIT) {
    // 「전결」 금 글자 (바래 간다) · 청록·금 물결이 퍼진다
    d.push("dpJeongyeol", 0, Math.round(bx + 21.5 * W), fy - 3, { alpha: Math.min(1, (1 - u) * 1.5), layer: floor, depth: floorDepth + 0.002 });
    if (u < 0.6) {
      const v = (u - DUO_HIT) / 0.44;
      const st = Math.min(WAVE_STEPS - 1, Math.floor(v * WAVE_STEPS));
      d.push("dpWave", WAVE_STEPS + st, bx, fy, { sx: W, alpha: 1 - v, layer: floor, add: true, depth: floorDepth + 0.003 });
      d.push("dpWave", WAVE_STEPS * 2 + st, bx, fy, { sx: W, alpha: (1 - v) * 0.7, layer: floor, add: true, depth: floorDepth + 0.004 });
    }
  }
  // 몸 뒤: 위에서 비치는 빛줄기 다섯 · 심연 청록 빛 · 금빛
  d.push("dpShafts", Math.floor(T / 450) % 4, bx, fy, { oy: 1, sx: W, sy: (top + 14) / 64, alpha: k + 0.2, layer: "body", add: true, depth: back - 0.02 });
  d.push("dpBack", 3, bx, midY, { sx: (core / 28) * W, sy: (top * 0.6) / 20, alpha: 0.5 * pulse * k, layer: "body", add: true, depth: back });
  d.push("dpBack", 4, bx, midY + 2, { sx: (8 / 14) * W, sy: (top * 0.42) / 20, alpha: 0.25 * pulse * k, layer: "body", add: true, depth: back + 0.01 });
  // 해류 두 갈래: 몸을 감아 오르는 점 줄 (금 · 청록, 사이사이 흰 점)
  const N = 10;
  for (let s = 0; s < 2; s++)
    for (let i = 0; i < N; i++) {
      const v = (T / 3000 + i / N + s * 0.5) % 1;
      const a = v * Math.PI * 4 + s * Math.PI;
      const z = Math.sin(a);
      const x = bx + Math.cos(a) * (14 - 5 * v) * W;
      const y = fy - 2 - v * (top + 12) + z * 2;
      d.push("dpCur", i % 3 === 0 ? 2 : s ? 1 : 0, Math.round(x), Math.round(y), d.around(z, { alpha: Math.sin(Math.PI * v) * 0.9 }, true));
    }
  // 해류에 탄 진주 넷
  for (let i = 0; i < 4; i++) {
    const v = (T / 3000 + i / 4 + 0.03) % 1;
    const a = v * Math.PI * 4 + (i % 2) * Math.PI;
    const z = Math.sin(a);
    d.push("dpPearl", 0, Math.round(bx + Math.cos(a) * (14 - 5 * v) * W), Math.round(fy - 2 - v * (top + 12) + z * 2), d.around(z, { alpha: Math.sin(Math.PI * v) ** 0.5 }));
  }
  // 금빛 해파리 하나 (머리 위 뒤쪽)
  const jx = bx + Math.sin(T / 1500) * 9 + 0.5;
  const jy = fy - top - 10 + Math.sin(T / 450) * 2 + 4;
  d.push("dpJelly", 6 + (Math.floor(T / 180) % 3), Math.round(jx), Math.round(jy), { layer: "body", depth: back + 0.02 });
  // 금 전결 도장 (머리 위에서 내려와 발 옆에 꾹)
  if (u < 0.36) {
    const fall = Math.min(1, u / DUO_HIT);
    const lift = u > DUO_HIT ? Math.min(1, (u - DUO_HIT) / 0.2) : 0;
    const y = fy - 11 - (1 - fall * fall) * (top + 14) - lift * 20 + 5.5;
    const al = u > DUO_HIT ? 1 - lift : 1;
    d.push("dpStamp", 1, Math.round(bx + 21 * W + 0.5), Math.round(y), { alpha: al, layer: "body", depth: d.depth + 0.1 });
    if (d.night) d.push("dpStamp", 1, Math.round(bx + 21 * W + 0.5), Math.round(y), { alpha: 0.3 * al, layer: "light", depth: 0 });
  }
}

// ── 아이콘 16×16 (어두운 둥근 바탕 + 대표 그림 — 시안 AURA_ICON 그대로) ──

function glowIcon(): Grid {
  const g = new Grid(16, 16);
  glowEll(g, 8, 8, 8, 8, 0x0a6a8a, 0.95);
  glowEll(g, 8, 9, 5, 5, TEAL, 0.7);
  art(g, JELLY[0], JP, 4, 3);
  art(g, JELLY[1], JP, 4, 8);
  art(g, BUB, { b: 0x9ae8ff, W: 0xffffff }, 11, 10);
  put(g, 3, 12, 0xc8f8ff);
  put(g, 13, 3, 0xb8ff7a);
  ringPts(g, 8, 14, 6, 1.4, TEAL_HI, 0.9);
  return g;
}

function inkIcon(): Grid {
  const g = new Grid(16, 16);
  glowEll(g, 8, 8, 8, 8, 0x5a1020, 0.9);
  for (let i = 0; i < 14; i++) {
    put(g, 1 + i, 4, INK);
    put(g, 1 + i, 15, INK);
  }
  for (let j = 4; j < 16; j++) {
    put(g, 1, j, INK);
    put(g, 14, j, INK);
  }
  art(g, ["#.#.###", "###...#", "#.#.###", "###.#..", "....###"], { "#": 0xff6a6a }, 4, 7);
  // 도장 윗부분 (위로 잘려 나간 칸은 버린다)
  art(g, STAMP.slice(3, 7), STAMP_INK, 3, 0);
  art(g, DROP, DROPP, 12, 0);
  return g;
}

function duoIcon(): Grid {
  const g = new Grid(16, 16);
  glowEll(g, 8, 8, 8, 8, 0x134652, 0.95);
  for (let i = 0; i < 5; i++) for (let y = 0; y < 16; y++) put(g, 2 + i * 3, y, i % 2 ? GOLD : TEAL, 0.25 * (y / 16));
  for (let i = 0; i < 22; i++) {
    const v = i / 22;
    const a = v * Math.PI * 3;
    put(g, Math.floor(8 + Math.cos(a) * (7 - 3 * v) - 0.5), Math.floor(14 - v * 13), i % 2 ? 0x6fd8cc : GOLD, 0.95);
  }
  art(g, PEARL, PEP, 3, 4);
  art(g, PEARL, PEP, 11, 9);
  ringPts(g, 8, 14, 6, 1.6, GOLD, 1);
  put(g, 8, 14, INK);
  put(g, 7, 14, INK);
  return g;
}

export function deepRaceIcon(id: string): Grid | null {
  if (id === "dp_aura_glow") return glowIcon();
  if (id === "dp_aura_ink") return inkIcon();
  if (id === "dp_aura_duo") return duoIcon();
  return null;
}
