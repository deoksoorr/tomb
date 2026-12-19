import { BUBBLE_THEMES, bubbleThemeOf, type BubbleThemeId } from "@tomb/protocol";
import { Grid } from "./pixel";

// 12/17 반짝 공방 말풍선 테마 18종 그림 (2차: 테마마다 고유 실루엣 + 테·장식 명암 3~4단 + 등급별 움직임).
//  - 화면 px 1:1로 그린다 (2px 도트 칸). 몸 실루엣은 칸 마스크(몸 + 꼬리)로 만들고, 마스크 가장자리부터 외곽선 → 테(밝은 위·왼쪽 / 어두운 아래·오른쪽) → 안쪽 하이라이트·그늘 순으로 칠한다
//  - 글자는 SpeechBubble의 채팅 글자(Pretendard 16px)가 위에 얹힌다 → 글자 칸(layout.text*)은 모든 프레임에서 바탕색 그대로 (입자·장식·빛 흐름은 글자 칸 밖)
//  - 움직임은 모든 등급: 일반 = 장식 흔들림·반짝 / 고급 = 테마 입자가 둘레에서 떠오름 / 희귀 = 테두리 빛 흐름 + 입자 + 장식 / 전설 = 네온 점멸·무지개 흐름·황금 광택·픽셀 회전
//  - 몸(글자 칸) 크기마다 한 번만 굽는다 (game/entities/SpeechBubble 텍스처 캐시). 프레임 bubbleThemeFrames장을 한 텍스처에 가로로
//  - 12/17 운영자: 말풍선 몸·꼬리·글자는 고정 (멀미) — 움직임은 몸 밖 장식·입자·테 빛·색 흐름만
//  - 모든 그리기는 fillRect 하나로 한다 (시험이 가짜 캔버스로 픽셀을 다시 세어 본다)

const P = 2;
/** 몸 왼쪽·오른쪽·위 여백 (장식·입자·빛 무리가 몸 밖으로 나오는 만큼) */
export const BUBBLE_THEME_MARGIN = 16;
/** 몸 아래 여백 (꼬리 · 꼬리 장식) */
export const BUBBLE_THEME_BOTTOM = 18;

type Grade = "common" | "fine" | "rare" | "legend";
const GRADE = new Map<BubbleThemeId, Grade>(BUBBLE_THEMES.map((r) => [r.theme, r.grade]));
export const bubbleThemeGrade = (id: BubbleThemeId): Grade => GRADE.get(id) ?? "common";
const FRAMES: Record<Grade, number> = { common: 4, fine: 6, rare: 8, legend: 8 };
const FRAME_MS: Record<Grade, number> = { common: 260, fine: 180, rare: 150, legend: 120 };
/** 테마 프레임 수 (모든 등급이 움직인다 — 등급이 높을수록 많고 빠르다) */
export const bubbleThemeFrames = (id: BubbleThemeId): number => FRAMES[bubbleThemeGrade(id)];
/** 한 프레임 길이 (ms) */
export const bubbleThemeFrameMs = (id: BubbleThemeId): number => FRAME_MS[bubbleThemeGrade(id)];

type Tail = "tri" | "dots" | "side" | "post" | "icicle" | "heart" | "ghost" | "drop" | "none";
export type BubbleThemeArt = { fill: number; fill2: number; edge: number; ink: number; glow?: number; tail: Tail };

/** 기본 색 (아이콘·글자 색도 여기서) */
export const BUBBLE_THEME_ART: Readonly<Record<BubbleThemeId, BubbleThemeArt>> = {
  cloud: { fill: 0xffffff, fill2: 0xdde9fb, edge: 0x7f9cc8, ink: 0x1d2a44, tail: "dots" },
  letter: { fill: 0xfff7e6, fill2: 0xf0e0bc, edge: 0xb08a5a, ink: 0x3a2a18, tail: "tri" },
  sticky: { fill: 0xfff07a, fill2: 0xf2dc50, edge: 0xc8a82a, ink: 0x2e2a10, tail: "tri" },
  messenger: { fill: 0xf2f6ff, fill2: 0xdce6fa, edge: 0x3a6ad8, ink: 0x14244a, tail: "side" },
  wood: { fill: 0x8a6440, fill2: 0x765232, edge: 0x4a2e1a, ink: 0xfff4dc, tail: "post" },
  scroll: { fill: 0xf4e4bc, fill2: 0xe2cc98, edge: 0x8a5a2a, ink: 0x2a1a08, tail: "tri" },
  ice: { fill: 0xe8f8ff, fill2: 0xc4e8fb, edge: 0x5ab0e8, ink: 0x0e2c48, tail: "icicle" },
  heart: { fill: 0xffeef4, fill2: 0xffd6e4, edge: 0xe8487a, ink: 0x4a0c22, tail: "heart" },
  candy: { fill: 0xffffff, fill2: 0xffe2ea, edge: 0xe8325a, ink: 0x3a0e1a, tail: "tri" },
  sakura: { fill: 0xfff3f7, fill2: 0xffdce8, edge: 0xd86a92, ink: 0x40142a, tail: "tri" },
  maple: { fill: 0xfff2e0, fill2: 0xffdcb8, edge: 0xc8501e, ink: 0x3a1606, tail: "tri" },
  wave: { fill: 0x14506e, fill2: 0x0e3c56, edge: 0x5fc8e0, ink: 0xf2fdff, tail: "drop" },
  ghost: { fill: 0xf4f2ff, fill2: 0xe0dbf6, edge: 0x6a5c9a, ink: 0x1e163a, tail: "ghost" },
  starry: { fill: 0x1b2048, fill2: 0x141838, edge: 0x7f94f0, ink: 0xfff8de, tail: "tri" },
  neon: { fill: 0x120a24, fill2: 0x1a0e34, edge: 0xff4fd8, ink: 0xffffff, glow: 0xff4fd8, tail: "tri" },
  rainbow: { fill: 0xffffff, fill2: 0xf0f0ff, edge: 0xff8a8a, ink: 0x1a1a2a, tail: "tri" },
  gold: { fill: 0x2a1c08, fill2: 0x221606, edge: 0xe8b030, ink: 0xfff2c8, tail: "tri" },
  retro: { fill: 0x0c1030, fill2: 0x1a2260, edge: 0xffffff, ink: 0xffffff, tail: "none" },
};

/** 글자 색 (CSS) */
export const bubbleThemeInk = (id: BubbleThemeId): string => hex(BUBBLE_THEME_ART[id].ink);

export type BubbleThemeLayout = {
  /** 몸 너비·높이 (화면 px) */
  w: number;
  h: number;
  /** 몸 아래 꼬리 길이 (말하는 사람 머리 위까지) */
  tailH: number;
  /** 캔버스 한 프레임 크기 */
  frameW: number;
  frameH: number;
  /** 글자 칸 가운데를 몸 가운데에서 아래로 이만큼 (사내 메신저 = 제목 줄만큼) */
  textDy: number;
  /** 글자 칸 (프레임 왼쪽 위 기준 px, 여유 1~2px 포함) — 입자·장식이 들어오면 안 되는 칸 */
  textX0: number;
  textY0: number;
  textX1: number;
  textY1: number;
};

/** 글자 칸(cw × ch 화면 px)에 맞춘 테마 몸 크기. 한 줄이면 높이 34 (사내 메신저는 제목 줄만큼 +8) */
export function bubbleThemeLayout(id: BubbleThemeId, cw: number, ch: number): BubbleThemeLayout {
  const a = BUBBLE_THEME_ART[id];
  cw = Math.max(0, cw);
  ch = Math.max(0, ch);
  let w = Math.ceil((cw + 20) / P) * P;
  if (id === "scroll") w += 8;
  let h = Math.max(34, Math.ceil((ch + 14) / P) * P);
  const textDy = id === "messenger" ? 4 : 0;
  if (id === "messenger") h += 8;
  const tailH = a.tail === "none" ? 0 : a.tail === "post" ? 10 : 8;
  const M = BUBBLE_THEME_MARGIN;
  const cx = M + w / 2;
  const cy = M + h / 2 + textDy;
  return {
    w,
    h,
    tailH,
    frameW: w + M * 2,
    frameH: h + M + BUBBLE_THEME_BOTTOM,
    textDy,
    textX0: Math.floor(cx - cw / 2) - 1,
    textX1: Math.ceil(cx + cw / 2) + 1,
    textY0: Math.floor(cy - ch / 2) - 1,
    textY1: Math.ceil(cy + ch / 2) + 2,
  };
}

/** 모든 프레임을 가로로 그린 캔버스 (게임은 이걸 텍스처 한 장으로 올린다) */
export function bakeBubbleTheme(id: BubbleThemeId, L: BubbleThemeLayout): HTMLCanvasElement {
  const n = bubbleThemeFrames(id);
  const cv = document.createElement("canvas");
  cv.width = L.frameW * n;
  cv.height = L.frameH;
  const c = cv.getContext("2d");
  if (!c) return cv;
  c.imageSmoothingEnabled = false;
  for (let k = 0; k < n; k++) drawBubbleTheme(c, id, L, k * L.frameW, k);
  return cv;
}

/**
 * 12/18 구운 그림(0번 프레임)에서 글자가 놓일 「보이는 안쪽」(바탕색 칸)의 세로 가운데가 몸 가운데(여백 + h/2)에서 몇 px 아래인지.
 * 테마마다 위·아래 테 두께가 다르고(아래 그늘 줄·물결·유령 옷자락·메신저 제목 줄 등) 몸 상자 가운데에 맞추면 글자가 쏠려 보인다.
 * 글자 칸 너비 안 세로줄마다 바탕색이 이어지는 구간을 재서 중앙값을 쓴다. 못 읽으면 layout.textDy
 */
export function bubbleThemeInnerDy(cv: HTMLCanvasElement, id: BubbleThemeId, L: BubbleThemeLayout): number {
  const a = BUBBLE_THEME_ART[id];
  // 맨 윗줄 밝은 띠(fillHi)는 눈에 테로 보이므로 뺀다 (실제 캡처로 확인)
  const fills = [a.fill, a.fill2, dk(a.fill, 0.06)].map((n) => [(n >> 16) & 255, (n >> 8) & 255, n & 255]);
  let data: Uint8ClampedArray;
  try {
    const c = cv.getContext("2d", { willReadFrequently: true });
    if (!c) return L.textDy;
    data = c.getImageData(0, 0, L.frameW, L.frameH).data;
  } catch {
    return L.textDy;
  }
  const isFill = (x: number, y: number) => {
    const q = (y * L.frameW + x) * 4;
    if (data[q + 3] < 200) return false;
    for (const f of fills) if (Math.abs(data[q] - f[0]) + Math.abs(data[q + 1] - f[1]) + Math.abs(data[q + 2] - f[2]) < 48) return true;
    return false;
  };
  const M = BUBBLE_THEME_MARGIN;
  const cy = Math.round(M + L.h / 2 + L.textDy);
  const mids: number[] = [];
  const x0 = Math.max(M + 4, L.textX0);
  const x1 = Math.min(M + L.w - 4, L.textX1);
  for (let x = x0; x < x1; x += 2) {
    if (!isFill(x, cy)) continue;
    let t = cy;
    let b = cy;
    // 몸 상자 안에서만 (편지 봉투 날개·구름 몽글 윗선처럼 몸 밖으로 나온 바탕색은 글자 자리로 치지 않는다)
    while (t > M && isFill(x, t - 1)) t--;
    while (b < M + L.h - 1 && isFill(x, b + 1)) b++;
    mids.push((t + b + 1) / 2);
  }
  if (!mids.length) return L.textDy;
  mids.sort((p, q) => p - q);
  return mids[mids.length >> 1] - (M + L.h / 2);
}

// ── 색·도트 도구 ──

function hex(n: number): string {
  return "#" + n.toString(16).padStart(6, "0");
}
function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
const dk = (c: number, t: number) => mix(c, 0x000000, t);
const lt = (c: number, t: number) => mix(c, 0xffffff, t);
function hsl(h: number, s: number, l: number): number {
  h = ((h % 1) + 1) % 1;
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

/** 이 프레임에서 그릴 수 있는 x 범위 (가로로 이어 붙인 옆 프레임에 번지지 않게) */
let clipX0 = 0;
let clipX1 = 0;
type Ctx = CanvasRenderingContext2D;
function px(c: Ctx, x: number, y: number, w: number, h: number, col: number, a = 1): void {
  x = Math.round(x);
  y = Math.round(y);
  const x0 = Math.max(x, clipX0);
  const x1 = Math.min(x + w, clipX1);
  if (x1 <= x0 || h <= 0 || a <= 0) return;
  c.globalAlpha = a;
  c.fillStyle = hex(col);
  c.fillRect(x0, y, x1 - x0, h);
  c.globalAlpha = 1;
}
/** 문자 도트 그림 (한 글자 = P칸). pal의 글자만 칠한다 */
function spr(c: Ctx, x: number, y: number, rows: readonly string[], pal: Readonly<Record<string, number>>, flip = false): void {
  x = Math.round(x / P) * P;
  y = Math.round(y / P) * P;
  rows.forEach((r, j) => {
    const n = r.length;
    for (let i = 0; i < n; i++) {
      const col = pal[r[flip ? n - 1 - i : i]];
      if (col !== undefined) px(c, x + i * P, y + j * P, P, P, col);
    }
  });
}

// 작은 그림들 (o 외곽선 · x 몸 · h 하이라이트 · s 그늘 · c 가운데)
const S = {
  heart: [".oo.oo.", "oxhoxxo", "oxhxxxo", "oxxxxso", ".oxxso.", "..oso..", "...o..."],
  heartBig: [".oo..oo.", "oxho.xxo", "ohxxxxxo", "oxxxxxso", ".oxxxso.", "..oxso..", "...oo..."],
  heartS: ["x.x", "xhx", ".x."],
  petalA: ["hx.", "xxs", ".ss"],
  petalB: [".xh", "sxx", "ss."],
  blossom: [".x.x.", "xhxhx", ".xcx.", "xsxsx", ".s.s."],
  mapleA: ["..x..", "x.x.x", "xxhxx", ".xxs.", "..s.."],
  mapleB: ["x...x", ".xhx.", "xxxxx", ".xsx.", "..s.."],
  snow: [".x.", "xhx", ".x."],
  snowBig: ["x.x.x", ".xhx.", "xhhhx", ".xhx.", "x.x.x"],
  star: [".x.", "xhx", ".x."],
  starBig: ["..x..", "..x..", "xxhxx", "..x..", "..x.."],
  bubble: [".x.", "x.x", ".x."],
  bubbleBig: [".xx.", "x.hx", "x..x", ".xx."],
  candy: ["s.x.s", "sxhxs", "s.x.s"],
  wisp: [".x.", "xhx", "xxx", ".s."],
  leaf: [".x", "xh", "s."],
  dot: ["x"],
  gem: [".o.", "oho", "oxo", ".o."],
  gemBig: [".oo.", "ohxo", "oxxo", "osso", ".oo."],
  note: [".xx", ".x.", "xx.", "xx."],
  seal: [".oo.", "oxho", "oxxo", ".oo."],
  moon: [".xx.", "x...", "x...", ".xx."],
  tri: ["xxxxx", ".xhx.", "..x.."],
  cloudlet: [".xx..", "xhhx.", "xxxxx", ".sss."],
} as const;

// ── 몸 마스크 ──

/** 둥근 모서리 상자 (칸 좌표, r = 모서리 반지름 칸) */
function rr(i: number, j: number, W: number, H: number, r: number): boolean {
  if (i < 0 || j < 0 || i >= W || j >= H) return false;
  const dx = Math.max(0, r - i - 0.5, i + 0.5 - (W - r));
  const dy = Math.max(0, r - j - 0.5, j + 0.5 - (H - r));
  return dx * dx + dy * dy <= r * r + 0.3;
}
const circ = (i: number, j: number, cx: number, cy: number, r: number) => (i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 <= r * r;
/** 아래로 뾰족한 삼각 꼬리 (몸 아랫줄부터 len칸) */
function triTail(i: number, j: number, W: number, H: number, len = 4, hw0 = 3): boolean {
  if (j < H - 1 || j >= H + len) return false;
  const hw = hw0 * (1 - (j - (H - 1)) / len);
  return Math.abs(i + 0.5 - W / 2) <= hw + 0.01;
}

type F = {
  c: Ctx;
  id: BubbleThemeId;
  L: BubbleThemeLayout;
  /** 프레임 왼쪽 */
  ox: number;
  /** 몸 왼쪽 위 (px) */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** 몸 칸 수 */
  W: number;
  H: number;
  k: number;
  n: number;
  /** 0..1 (한 바퀴) */
  ph: number;
};
/** 칸 종류: 0 바깥 · 1 외곽선 · 2 테 · 3 안 · 4 빛 무리 1 · 5 빛 무리 2 */
type Cls = (i: number, j: number) => number;
type Pal = { out: number; ring: number; hi: number; lo: number; fill: number; fillHi: number; fill2: number };
type Paint = number | readonly [number, number] | null;
type Def = {
  pal: Pal;
  mask(i: number, j: number, f: F): boolean;
  /** 칸 색 바꾸기 (없으면 기본) */
  paint?(cls: number, i: number, j: number, base: Paint, f: F, at: Cls): Paint;
  glow?: (f: F) => number;
  under?(f: F): void;
  over?(f: F): void;
};

const pal = (fill: number, edge: number, opt: Partial<Pal> = {}): Pal => ({
  out: dk(edge, 0.45),
  ring: edge,
  hi: lt(edge, 0.4),
  lo: dk(edge, 0.18),
  fill,
  fillHi: lt(fill, 0.55),
  fill2: dk(fill, 0.06),
  ...opt,
});

/** 둘레 위치 (0..1, 몸 가운데 기준 각도) */
function around(i: number, j: number, f: F): number {
  const a = Math.atan2(j + 0.5 - f.H / 2, (i + 0.5 - f.W / 2) * (f.H / f.W));
  return (a / (Math.PI * 2) + 1) % 1;
}
/** 둘레를 도는 빛 (0..1 세기) — 두 줄기가 마주 보고 돈다 */
function flowAt(i: number, j: number, f: F, width = 0.07, two = true): number {
  const a = around(i, j, f);
  let best = 1;
  for (const p of two ? [f.ph, f.ph + 0.5] : [f.ph]) {
    const d = Math.abs(((a - p + 1.5) % 1) - 0.5);
    best = Math.min(best, d);
  }
  return Math.max(0, 1 - best / width);
}
function flowPaint(cls: number, i: number, j: number, base: Paint, f: F, col: number): Paint {
  if ((cls !== 1 && cls !== 2) || base === null) return base;
  const s = flowAt(i, j, f);
  if (s <= 0) return base;
  const b = typeof base === "number" ? base : base[0];
  return mix(b, col, cls === 2 ? 0.85 * s : 0.5 * s);
}

/** 둘레 입자 (양옆 여백 길에서 오르거나 떨어진다). 끝에서는 작게 */
function lanes(f: F, count: number, dir: "up" | "down", draw: (x: number, y: number, p: number, small: boolean, life: number) => void, speed = 1): void {
  const top = 2;
  const bot = BUBBLE_THEME_MARGIN + f.h + 6;
  for (let p = 0; p < count; p++) {
    const life = (f.ph * speed + p / count) % 1;
    const right = p % 2 === 1;
    const sway = Math.round(Math.sin((life * 2 + p * 0.37) * Math.PI * 2) * 4);
    const lane = ((p * 7) % 3) * 2;
    const x = right ? f.x0 + f.w + 4 + lane + sway : f.ox + 2 + lane + sway;
    const y = dir === "up" ? bot - life * (bot - top) : top + life * (bot - top);
    draw(x, y, p, life < 0.12 || life > 0.88, life);
  }
}

const tilt = (f: F, p = 0) => Math.round(Math.sin((f.ph + p) * Math.PI * 2) * 2) * P;

// ── 테마 18종 ──

const DEF: Record<BubbleThemeId, Def> = {
  // 일반: 몽글몽글 구름 가장자리 + 방울 꼬리가 둥실 · 반짝이가 구름 위를 옮겨 다님
  cloud: {
    pal: pal(0xffffff, 0x7f9cc8, { fillHi: 0xffffff, fill2: 0xe8f1ff }),
    mask(i, j, f) {
      const { W, H } = f;
      if (rr(i, j, W, H, 3)) return true;
      for (let b = 3; b < W - 2; b += 6) if (circ(i, j, b + 0.5, 0.5, 3.2)) return true;
      for (let b = 6; b < W - 4; b += 7) if (circ(i, j, b, H - 0.5, 2.6)) return true;
      if (circ(i, j, 0.5, H / 2, 3) || circ(i, j, W - 0.5, H / 2, 3)) return true;
      return circ(i, j, W / 2 + 1, H + 3.5, 1.7) || circ(i, j, W / 2 + 3, H + 6.5, 1.1);
    },
    over(f) {
      const spots = [f.x0 + 10, f.x0 + f.w / 2, f.x0 + f.w - 14, f.x0 + f.w / 2 - 14];
      const sx = spots[f.k % spots.length];
      spr(f.c, sx, f.y0 - 8, f.k % 2 ? S.starBig : S.star, { x: 0xbfe0ff, h: 0xffffff });
      spr(f.c, f.x0 - 10, f.y0 + f.h - 4 - (f.k % 2) * P, S.dot, { x: 0xd8ecff });
    },
  },
  // 일반: 항공 우편 줄무늬 테 + 위로 열린 봉투 날개 + 톱니 우표(살랑) + 하트 밀랍 도장
  letter: {
    pal: pal(0xfff7e6, 0xb08a5a, { fill2: 0xf6ead0 }),
    mask(i, j, f) {
      const { W, H } = f;
      if (rr(i, j, W, H, 1) || triTail(i, j, W, H)) return true;
      if (j < 0 && j >= -4) return Math.abs(i + 0.5 - W / 2) <= ((j + 5) / 5) * (W / 2 - 3);
      return false;
    },
    paint(cls, i, j, base, f) {
      if (cls === 2 && j >= 0 && j < f.H) return (i + j) % 6 < 3 ? ((i + j) % 12 < 6 ? 0xe04848 : 0x3a6ad8) : 0xfff7e6;
      if (cls === 3 && j < 0) return j === -1 ? 0xe8d8b0 : 0xf3e6c8;
      return base;
    },
    over(f) {
      const c = f.c;
      const sx = f.x0 + f.w - 16 + (f.k === 1 ? P : f.k === 3 ? -P : 0);
      const sy = f.y0 - 10 + (f.k === 2 ? -P : 0);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) if ((i === 0 || i === 5 || j === 0 || j === 6) && (i + j) % 2 === 1) continue;
      else px(c, sx + i * P, sy + j * P, P, P, i === 0 || i === 5 || j === 0 || j === 6 ? 0xfffaf0 : i === 1 || i === 4 || j === 1 || j === 5 ? 0xe85a5a : 0xffd0d0);
      spr(c, sx + 2 * P, sy + 2 * P, S.heartS, { x: 0xc83040, h: 0xffffff });
      spr(c, f.x0 + f.w / 2 - 4, f.y0 - 10, S.seal, { o: 0x8a1c24, x: 0xc8323c, h: f.k % 2 ? 0xffb0b0 : 0xe86868 });
    },
  },
  // 일반: 각진 메모지 + 접힌 귀퉁이 + 반투명 테이프(나풀) + 아래 그림자
  sticky: {
    pal: pal(0xfff07a, 0xc8a82a, { out: 0xb8962a, ring: 0xfff07a, hi: 0xfff8b8, lo: 0xf2dc50, fillHi: 0xfff6a0 }),
    mask(i, j, f) {
      const { W, H } = f;
      if (i >= 0 && j >= 0 && i < W && j < H) return W - 1 - i + (H - 1 - j) >= 3;
      return triTail(i, j, W, H, 4, 3) && i < W / 2 + 1;
    },
    under(f) {
      px(f.c, f.x0 + 3, f.y0 + 4, f.w - 4, f.h - 2, 0x000000, 0.18);
    },
    over(f) {
      const c = f.c;
      const fx = f.x0 + f.w - 8;
      const fy = f.y0 + f.h - 8;
      for (let k = 0; k < 3; k++) px(c, fx + k * P, fy + (3 - k) * P - P * 1, (3 - k) * P, P, k === 0 ? 0xd8bc30 : 0xe8cc40);
      px(c, fx, fy + 4, P, P, 0xb8962a);
      px(c, fx + 2, fy + 2, P, P, 0xb8962a);
      px(c, fx + 4, fy, P, P, 0xb8962a);
      const lift = f.k % 2 ? P : 0;
      const tx = f.x0 + f.w / 2 - 14;
      px(c, tx, f.y0 - 4 - lift, 28, 8, 0xf4f0e0, 0.75);
      px(c, tx, f.y0 - 4 - lift, 28, P, 0xffffff, 0.8);
      for (let k = 0; k < 4; k++) px(c, tx - P, f.y0 - 4 - lift + k * 2, P, P, 0xf4f0e0, k % 2 ? 0.75 : 0);
      px(c, tx + 28, f.y0 - 4, P, 8, 0xf4f0e0, 0.6);
    },
  },
  // 일반: 파란 제목 줄 창 + 창 단추 3개 + 「입력 중」 점 셋이 통통
  messenger: {
    pal: pal(0xf2f6ff, 0x3a6ad8, { fillHi: 0xffffff }),
    mask(i, j, f) {
      const { W, H } = f;
      if (rr(i, j, W, H, 2)) return true;
      if (j < H - 1 || j > H + 3) return false;
      const d = j - (H - 1);
      return i >= W / 2 - 5 - d * 1.5 && i <= W / 2 - 1 - d * 0.5;
    },
    paint(cls, i, j, base) {
      if (cls === 3 && j >= 1 && j <= 4) return j === 1 ? 0x6a92f0 : j === 4 ? 0x2c58c0 : 0x3a6ad8;
      return base;
    },
    over(f) {
      const c = f.c;
      const by = f.y0 + 4;
      [0xff6a6a, 0xffd04a, 0x5ad07a].forEach((col, q) => {
        px(c, f.x0 + f.w - 22 + q * 6, by + 2, 4, 4, dk(col, 0.25));
        px(c, f.x0 + f.w - 22 + q * 6, by + 2, P, P, lt(col, 0.4));
      });
      for (let q = 0; q < 3; q++) {
        const up = q === f.k % 4 ? P : 0;
        px(c, f.x0 + 8 + q * 6, by + 3 - up, 4, 4, 0xffffff);
        px(c, f.x0 + 8 + q * 6 + P, by + 3 - up + P, P, P, 0xbcd0ff);
      }
    },
  },
  // 고급: 이 빠진 나무 판 + 나뭇결 + 못(반짝) + 기둥 꼬리 · 잎사귀가 팔랑 떨어짐
  wood: {
    pal: pal(0x8a6440, 0xa87a4a, { out: 0x2e1f12, hi: 0xc89a62, lo: 0x6b4a2e, fillHi: 0x8a6440, fill2: 0x6b4a2e }),
    mask(i, j, f) {
      const { W, H } = f;
      if (!rr(i, j, W, H, 1)) return false;
      if ((i === 4 && j === 0) || (i === W - 7 && j === H - 1) || (i === W - 1 && j === 4)) return false;
      return true;
    },
    paint(cls, i, j, base, f) {
      if (cls === 3 && (j === 6 || j === f.H - 6 || (j === 10 && i % 9 > 3)) && j < f.H - 2) return 0x765232;
      return base;
    },
    under(f) {
      const tx = f.x0 + f.w / 2 - 3;
      for (let y = f.y0 + f.h - 4; y < f.y0 + f.h + 12; y += P) {
        px(f.c, tx, y, P, P, 0x2e1f12);
        px(f.c, tx + 2, y, P, P, 0x8a6440);
        px(f.c, tx + 4, y, P, P, 0x5a3a20);
        px(f.c, tx + 6, y, P, P, 0x2e1f12);
      }
    },
    over(f) {
      const c = f.c;
      for (const [nx, q] of [[f.x0 + 4, 0], [f.x0 + f.w - 8, 1]] as const) {
        px(c, nx, f.y0 + 4, 4, 4, 0x5a5a62);
        px(c, nx, f.y0 + 4, P, P, f.k % 3 === q ? 0xffffff : 0xb8b8c0);
        px(c, nx, f.y0 + f.h - 8, 4, 4, 0x5a5a62);
        px(c, nx, f.y0 + f.h - 8, P, P, f.k % 3 === q + 1 ? 0xffffff : 0xb8b8c0);
      }
      lanes(f, 4, "down", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.leaf, { x: p % 2 ? 0x7ac84a : 0xe8a030, h: 0xd8f0a0, s: 0x4a8a2a }, f.k % 2 === 1));
    },
  },
  // 고급: 한지 + 양 끝이 말린 종이 두루마리(원통 명암) + 붉은 끈 · 금빛 먹 가루가 떠오름
  scroll: {
    pal: pal(0xf4e4bc, 0x8a5a2a, { out: 0x5a3a18, ring: 0xe2cc98, hi: 0xfff4d8, lo: 0xc8b07a, fill2: 0xece0b4 }),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, 0) || triTail(i, j, f.W, f.H, 4, 2.5);
    },
    over(f) {
      const c = f.c;
      const tones = [0x5a3a18, 0xc8a870, 0xfff0d0, 0xe2cc98, 0xa8885a];
      for (const sx of [f.x0 - 2, f.x0 + f.w - 8]) {
        tones.forEach((col, q) => px(c, sx + q * P, f.y0 - 6, P, f.h + 12, col));
        for (let y = f.y0 - 2; y < f.y0 + f.h + 4; y += 6) px(c, sx + 2, y + ((f.k * 2) % 6), 6, P, 0xd8bc88);
        for (const ky of [f.y0 - 10, f.y0 + f.h + 6]) {
          px(c, sx - P, ky, 14, 4, 0x3a2410);
          px(c, sx, ky, 10, P, 0x8a5a2a);
          px(c, sx, ky, P, P, 0xc8884a);
        }
      }
      const kx = f.x0 + f.w - 4;
      px(c, kx, f.y0 + f.h / 2 - 2, P, 6, 0xc83030);
      px(c, kx + P + (f.k % 2) * P, f.y0 + f.h / 2 + 4, P, 6, 0xa82020);
      lanes(f, 4, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.star, { x: 0xe8b030, h: 0xfff0a0 }));
    },
  },
  // 고급: 깎은 얼음 모서리 + 고드름 줄(물방울이 똑) + 서리 결정 · 눈송이가 내림
  ice: {
    pal: pal(0xe8f8ff, 0x5ab0e8, { out: 0x2a6a9a, hi: 0xd8f4ff, lo: 0x3a90c8, fillHi: 0xffffff }),
    mask(i, j, f) {
      const { W, H } = f;
      if (i >= 0 && j >= 0 && i < W && j < H) return !(i + j < 2 || W - 1 - i + j < 2 || i + (H - 1 - j) < 2 || W - 1 - i + (H - 1 - j) < 2);
      if (j >= H) {
        for (const [ci, len] of [[4, 3], [8, 2], [W - 6, 4], [W - 10, 2], [Math.floor(W / 2) - 5, 2]] as const) {
          const d = j - H;
          if (d < len && i >= ci - (d === 0 ? 1 : 0) && i <= ci) return true;
        }
        return triTail(i, j, W, H, 5, 2);
      }
      return false;
    },
    over(f) {
      const c = f.c;
      spr(c, f.x0 - 6, f.y0 - 6, S.snowBig, { x: 0x8fd0f8, h: 0xffffff });
      spr(c, f.x0 + f.w - 4, f.y0 - 6, S.snow, { x: 0x8fd0f8, h: 0xffffff });
      const dropY = f.y0 + f.h + 8 + f.k * 2;
      if (f.k < f.n - 1) px(c, f.x0 + (f.W - 6) * P, dropY, P, P + (f.k > 2 ? P : 0), 0xa8dcff);
      lanes(f, 4, "down", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.snow, { x: 0xcfeeff, h: 0xffffff }));
    },
  },
  // 고급: 동글 테 + 콩닥 뛰는 큰 하트 꼬리 · 하트가 둘레에서 떠오름
  heart: {
    pal: pal(0xffeef4, 0xe8487a, { out: 0x9a1c48, hi: 0xff9ab8, fillHi: 0xffffff }),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, 4) || triTail(i, j, f.W, f.H, 2, 2);
    },
    over(f) {
      const c = f.c;
      const big = false;
      const hs = big ? S.heartBig : S.heart;
      spr(c, f.x0 + f.w / 2 - (big ? 8 : 7), f.y0 + f.h - 2 - (big ? 1 : 0), hs, { o: 0x7a1434, x: 0xff5a8e, h: 0xffffff, s: 0xd8306a });
      spr(c, f.x0 - 8, f.y0 - 8 + tilt(f), S.heart, { o: 0x7a1434, x: 0xff5a8e, h: 0xffffff, s: 0xd8306a });
      lanes(f, 4, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.heartS, { x: p % 2 ? 0xff7aa8 : 0xff4a7a, h: 0xffd0e0 }));
    },
  },
  // 고급: 끝이 둥근 알약 테 + 빨강·하양 사선 줄무늬가 굴러감 · 사탕이 떠오름
  candy: {
    pal: pal(0xffffff, 0xe8325a, { out: 0x8a1830, fill2: 0xfff0f4 }),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, Math.min(6, f.H / 2)) || triTail(i, j, f.W, f.H);
    },
    paint(cls, i, j, base, f) {
      if (cls !== 2) return base;
      const s = (i + j + f.k * 2) % 6;
      return s < 3 ? (s === 0 ? 0xff6a88 : 0xe8325a) : s === 3 ? 0xffffff : 0xf4e4e8;
    },
    over(f) {
      const c = f.c;
      lanes(f, 4, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.candy, { x: [0xff5a7a, 0x6ad0ff, 0xffd04a, 0x8ae07a][p], h: 0xffffff, s: 0xf0c8d8 }));
    },
  },
  // 희귀: 벚꽃 가지 장식(살랑) + 분홍 빛이 테를 돎 + 꽃잎이 흩날림
  sakura: {
    pal: pal(0xfff3f7, 0xd86a92, { out: 0x8a2a50, hi: 0xffb8d0 }),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, 4) || triTail(i, j, f.W, f.H);
    },
    paint: (cls, i, j, base, f) => flowPaint(cls, i, j, base, f, 0xffffff),
    over(f) {
      const c = f.c;
      const pp = { x: 0xffa8c8, h: 0xffffff, c: 0xffd84a, s: 0xe87aa0 };
      px(c, f.x0 - 6, f.y0 - 2, 22, P, 0x6a3a2a);
      px(c, f.x0 + 8, f.y0 - 6, P, 4, 0x6a3a2a);
      spr(c, f.x0 - 10, f.y0 - 10 + tilt(f), S.blossom, pp);
      spr(c, f.x0 + 4, f.y0 - 12 + tilt(f, 0.3), S.blossom, pp);
      spr(c, f.x0 + f.w - 6, f.y0 + f.h - 8 + tilt(f, 0.6), S.blossom, pp);
      lanes(f, 6, "down", (x, y, p, small) => spr(c, x, y, small ? S.dot : (f.k + p) % 2 ? S.petalA : S.petalB, { x: 0xffa8c8, h: 0xffffff, s: 0xe87aa0 }), 1);
    },
  },
  // 희귀: 귀퉁이 단풍 두 잎이 까딱 + 주황 빛이 테를 돎 + 단풍잎이 빙글 떨어짐
  maple: {
    pal: pal(0xfff2e0, 0xc8501e, { out: 0x7a2a0a, hi: 0xf0a060 }),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, 3) || triTail(i, j, f.W, f.H);
    },
    paint: (cls, i, j, base, f) => flowPaint(cls, i, j, base, f, 0xffe070),
    over(f) {
      const c = f.c;
      const a = { x: 0xe8501e, h: 0xffa060, s: 0x9a2a0a };
      const b = { x: 0xf0a020, h: 0xffe080, s: 0xa86010 };
      spr(c, f.x0 - 8, f.y0 - 8 + tilt(f), f.k % 4 < 2 ? S.mapleA : S.mapleB, a);
      spr(c, f.x0 + f.w - 4, f.y0 + f.h - 8 + tilt(f, 0.5), f.k % 4 < 2 ? S.mapleB : S.mapleA, b, true);
      lanes(f, 6, "down", (x, y, p, small) => spr(c, x, y, small ? S.dot : (f.k + p) % 2 ? S.mapleA : S.mapleB, p % 2 ? a : b, (f.k + p) % 4 < 2));
    },
  },
  // 희귀: 아랫단이 출렁이는 물결 실루엣 + 하얀 물거품 + 물빛이 테를 돎 + 물방울이 떠오름 · 물방울 꼬리가 똑
  wave: {
    pal: pal(0x14506e, 0x5fc8e0, { out: 0x0a2a3e, hi: 0xc8f4ff, lo: 0x3a98b8, fillHi: 0x1d6c8e, fill2: 0x1d6c8e }),
    mask(i, j, f) {
      const { W, H } = f;
      if (i < 0 || i >= W || j < 0) return triTail(i, j, W, H, 3, 2);
      const wv = Math.round(Math.sin((i / 8) * Math.PI * 2) * 1.2);
      if (j >= H - 1 && i >= 2 && i < W - 2) return j < H + 1 + wv;
      return rr(i, j, W, H, 3) || triTail(i, j, W, H, 3, 2);
    },
    paint(cls, i, j, base, f, at) {
      if (cls === 2 && at(i, j + 1) === 1 && j > f.H / 2) return (i + f.k) % 5 === 0 ? 0xffffff : 0xd8f8ff;
      return flowPaint(cls, i, j, base, f, 0xffffff);
    },
    over(f) {
      const c = f.c;
      const dy = (f.k % 4) * P;
      px(c, f.x0 + f.w / 2 - 2, f.y0 + f.h + 8 + dy, 4, 4, 0x8fe2f0);
      px(c, f.x0 + f.w / 2 - 2, f.y0 + f.h + 8 + dy, P, P, 0xffffff);
      for (let q = 0; q < 3; q++) px(c, f.x0 + 6 + ((q * 10 + f.k * 4) % (f.w - 12)), f.y0 + 4, 4, P, 0x8fe2f0, 0.9);
      lanes(f, 6, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : p % 3 ? S.bubble : S.bubbleBig, { x: 0x8fe2f0, h: 0xffffff }));
    },
  },
  // 희귀: 하늘거리는 유령 옷자락 아랫단 + 빼꼼 유령 얼굴 + 보랏빛 테 흐름 + 도깨비불이 떠오름
  ghost: {
    pal: pal(0xf4f2ff, 0x8a7cc0, { out: 0x3a2c6a, hi: 0xd0c8f4, lo: 0x6a5c9a, fillHi: 0xffffff }),
    mask(i, j, f) {
      const { W, H } = f;
      if (i >= 0 && i < W && j >= H - 1 && j < H + 3) {
        const hem = Math.round(Math.sin((i / 6) * Math.PI * 2) * 1.4);
        return j < H + 1 + hem && i > 1 && i < W - 2;
      }
      if (rr(i, j, W, H, 5)) return true;
      const cxx = Math.floor(W / 2);
      const d = j - (H + 1);
      return d >= 0 && d < 4 && i >= cxx - 2 + d && i <= cxx + (d === 3 ? 2 : 0);
    },
    paint: (cls, i, j, base, f) => flowPaint(cls, i, j, base, f, 0xe8e0ff),
    over(f) {
      const c = f.c;
      const gx = f.x0 + f.w - 6;
      const gy = f.y0 - 12 + tilt(f);
      spr(c, gx, gy, [".oooo.", "oxxxxo", "oexexo", "oxxxxo", "oxxxxo", "o.o.oo"], { o: 0x3a2c6a, x: 0xffffff, e: 0x1e163a });
      lanes(f, 4, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.wisp, { x: p % 2 ? 0x9a8af0 : 0x6ad8f0, h: 0xffffff, s: 0x5a4ab0 }));
    },
  },
  // 희귀: 밤하늘 테 + 초승달 + 반짝이는 별(크기가 바뀜) + 별빛 테 흐름 + 별똥별이 지나감
  starry: {
    pal: pal(0x1b2048, 0x7f94f0, { out: 0x0a0c24, hi: 0xc8d4ff, lo: 0x4a5aa8, fillHi: 0x2a3170, fill2: 0x2a3170 }),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, 4) || triTail(i, j, f.W, f.H);
    },
    paint: (cls, i, j, base, f) => flowPaint(cls, i, j, base, f, 0xfff3b0),
    over(f) {
      const c = f.c;
      spr(c, f.x0 - 10, f.y0 - 10, S.moon, { x: 0xfff0a0 });
      const stars: [number, number][] = [[f.x0 + 12, f.y0 - 4], [f.x0 + f.w - 16, f.y0 + f.h - 2], [f.x0 + f.w + 4, f.y0 + 6], [f.x0 - 8, f.y0 + f.h - 2]];
      stars.forEach(([sx, sy], q) => spr(c, sx - (q > 1 && (f.k + q) % 3 === 0 ? 2 : 0), sy - (q > 1 && (f.k + q) % 3 === 0 ? 2 : 0), q > 1 && (f.k + q) % 3 === 0 ? S.starBig : (f.k + q) % 2 ? S.star : S.dot, { x: 0xfff3b0, h: 0xffffff }));
      const sx = f.ox + ((f.ph * 1.3) % 1) * (f.L.frameW + 30) - 20;
      for (let q = 0; q < 5; q++) px(c, sx - q * 4, 2 + q * P * 0.5, 4, P, q === 0 ? 0xffffff : 0xfff3b0, 1 - q * 0.18);
      lanes(f, 4, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.star, { x: 0xc8d4ff, h: 0xffffff }));
    },
  },
  // 전설: 네온관(뜨거운 가운데 + 관 색) + 빛 무리 2겹 + 분홍↔하늘 색 흐름 + 한 번씩 지직 깜빡 + 불똥
  neon: {
    pal: pal(0x120a24, 0xff4fd8),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, 2) || triTail(i, j, f.W, f.H);
    },
    glow: (f) => neonCol(f),
    paint(cls, i, j, base, f, at) {
      const tube = neonCol(f);
      const off = f.k === f.n - 3;
      const flick = off && (i * 7 + j * 3) % 5 < 3;
      if (cls === 1) return flick ? dk(tube, 0.6) : tube;
      if (cls === 2) return flick ? dk(tube, 0.4) : mix(lt(tube, 0.75), 0xffffff, flowAt(i, j, f, 0.06) * 0.8);
      if (cls === 3 && at(i, j - 1) === 2) return dk(tube, 0.7);
      if (cls === 4) return [tube, off ? 0.2 : 0.5];
      if (cls === 5) return [tube, off ? 0.08 : 0.2];
      return base;
    },
    over(f) {
      const c = f.c;
      const tube = neonCol(f);
      const sp = f.k % 2 ? S.starBig : S.star;
      spr(c, f.x0 - 10 + (f.k % 3) * P, f.y0 - 10, sp, { x: tube, h: 0xffffff });
      spr(c, f.x0 + f.w + 2, f.y0 + f.h - 8 - (f.k % 3) * P, sp, { x: tube, h: 0xffffff });
      lanes(f, 6, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.star, { x: p % 2 ? 0x4ff0ff : 0xff4fd8, h: 0xffffff }), 1);
    },
  },
  // 전설: 테를 따라 흐르는 무지개 (칸마다 색이 돈다) + 무지개 끝 구름 둥실 + 오색 반짝이
  rainbow: {
    pal: pal(0xffffff, 0xff8a8a, { out: 0x3a2a5a }),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, 3) || triTail(i, j, f.W, f.H);
    },
    glow: () => 0xffffff,
    paint(cls, i, j, base, f, at) {
      const a = around(i, j, f) + f.ph;
      if (cls === 1) return hsl(a, 0.7, 0.4);
      if (cls === 2) return hsl(a, 0.95, at(i, j - 1) === 1 ? 0.78 : 0.62);
      if (cls === 3 && at(i, j - 1) === 2) return hsl(a, 0.9, 0.9);
      if (cls === 4) return [hsl(a, 0.9, 0.7), 0.45];
      if (cls === 5) return null;
      return base;
    },
    over(f) {
      const c = f.c;
      const cp = { x: 0xffffff, h: 0xffffff, s: 0xc8d4f0 };
      spr(c, f.x0 - 12, f.y0 + f.h - 6 + tilt(f), S.cloudlet, cp);
      spr(c, f.x0 + f.w + 2, f.y0 + f.h - 6 + tilt(f, 0.5), S.cloudlet, cp, true);
      lanes(f, 6, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : p % 2 ? S.starBig : S.star, { x: hsl(p / 6 + f.ph, 0.95, 0.62), h: 0xffffff }), 1);
    },
  },
  // 전설: 금 테 4단 + 안쪽 홈 + 귀퉁이 보석·윗단 메달 + 사선 광택이 쓸고 지나감 + 금가루
  gold: {
    pal: pal(0x2a1c08, 0xe8b030, { out: 0x4a3008, hi: 0xfff0a0, lo: 0xa87018, fillHi: 0x3a280e, fill2: 0x3a280e }),
    mask(i, j, f) {
      return rr(i, j, f.W, f.H, 2) || triTail(i, j, f.W, f.H);
    },
    glow: () => 0xffd25a,
    paint(cls, i, j, base, f, at) {
      const band = Math.abs(((i - j * 0.8) / (f.W + f.H) - (f.ph * 1.4 - 0.2) + 1.5) % 1 - 0.5);
      const sh = Math.max(0, 1 - band / 0.05);
      if (cls === 3 && at(i, j - 1) === 2) return 0x8a6a1a;
      if (cls === 3 && (at(i, j + 1) === 2 || at(i + 1, j) === 2 || at(i - 1, j) === 2)) return 0x4a3008;
      if (cls === 4) return [0xffd25a, 0.25 + sh * 0.5];
      if (cls === 5) return null;
      if ((cls === 1 || cls === 2) && base !== null && sh > 0) return mix(typeof base === "number" ? base : base[0], 0xffffff, sh * (cls === 2 ? 0.9 : 0.5));
      return base;
    },
    over(f) {
      const c = f.c;
      const gp = (q: number) => ({ o: 0x4a3008, x: [0xff4a6a, 0x4ad0ff, 0x6ae07a, 0xb07aff][q], h: (f.k + q * 2) % f.n === 0 ? 0xffffff : lt([0xff4a6a, 0x4ad0ff, 0x6ae07a, 0xb07aff][q], 0.5), s: dk([0xff4a6a, 0x4ad0ff, 0x6ae07a, 0xb07aff][q], 0.35) });
      [[f.x0 - 4, f.y0 - 4], [f.x0 + f.w - 4, f.y0 - 4], [f.x0 - 4, f.y0 + f.h - 6], [f.x0 + f.w - 4, f.y0 + f.h - 6]].forEach(([gx, gy], q) => spr(c, gx, gy, S.gem, gp(q)));
      const mx = f.x0 + f.w / 2 - 4;
      spr(c, mx - 4, f.y0 - 8, ["oo....oo", "ohxxxxso", ".oxxxxo.", "..oooo.."], { o: 0x4a3008, x: 0xe8b030, h: 0xfff0a0, s: 0xa87018 });
      spr(c, mx, f.y0 - 10, S.gemBig, { o: 0x4a3008, x: 0xff3a5a, h: f.k % 4 === 0 ? 0xffffff : 0xff9ab0, s: 0xa81830 });
      lanes(f, 6, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : (f.k + p) % 3 ? S.star : S.starBig, { x: 0xffd25a, h: 0xffffff }), 1);
    },
  },
  // 전설: 옛 게임 대화창 — 계단 모서리 + 흰 테 위 하늘색 픽셀이 테를 따라 돈다 + ▼가 통통 + 8비트 별
  retro: {
    pal: pal(0x0c1030, 0xffffff, { out: 0x000000, ring: 0xffffff, hi: 0xffffff, lo: 0xd8d8e8, fillHi: 0x000000, fill2: 0x0c1030 }),
    mask(i, j, f) {
      const { W, H } = f;
      if (i < 0 || j < 0 || i >= W || j >= H) return false;
      const cx = Math.min(i, W - 1 - i);
      const cy = Math.min(j, H - 1 - j);
      return !(cx + cy < 2 || (cx === 0 && cy < 3) || (cy === 0 && cx < 3));
    },
    paint(cls, i, j, base, f) {
      if (cls !== 2) return base;
      const per = 2 * (f.W + f.H);
      const idx = Math.floor(around(i, j, f) * per);
      const m = (idx + f.k * 2) % 8;
      return m < 2 ? 0x6ae0ff : m < 3 ? 0xff5ad8 : 0xffffff;
    },
    over(f) {
      const c = f.c;
      const by = f.y0 + f.h + 2 + (f.k % 4 < 2 ? 0 : P * 2);
      spr(c, f.x0 + f.w / 2 - 5, by, S.tri, { x: 0xffffff, h: 0x6ae0ff });
      lanes(f, 6, "up", (x, y, p, small) => spr(c, x, y, small ? S.dot : S.star, { x: [0xffd04a, 0x6ae0ff, 0xff5ad8][p % 3], h: 0xffffff }), 1);
      const hx = f.x0 - 10 + (f.k % 2) * P;
      spr(c, hx, f.y0 - 8, ["x.x", "xxx", "x.x"], { x: 0xffd04a });
    },
  },
};

function neonCol(f: F): number {
  return mix(0xff4fd8, 0x4ff0ff, (1 - Math.cos(f.ph * Math.PI * 2)) / 2);
}

/** 한 프레임: ox = 프레임 왼쪽. 몸 왼쪽 위 = (ox + 여백, 여백). k = 프레임 번호 */
export function drawBubbleTheme(c: Ctx, id: BubbleThemeId, L: BubbleThemeLayout, ox: number, k: number): void {
  const def = DEF[id];
  const n = bubbleThemeFrames(id);
  k = ((k % n) + n) % n;
  const M = BUBBLE_THEME_MARGIN;
  const f: F = { c, id, L, ox, x0: ox + M, y0: M, w: L.w, h: L.h, W: L.w / P, H: L.h / P, k, n, ph: k / n };
  clipX0 = ox;
  clipX1 = ox + L.frameW;
  // 칸 마스크 → 칸 종류
  const GW = L.frameW / P;
  const GH = L.frameH / P;
  const bi = M / P;
  const inM = new Uint8Array(GW * GH);
  for (let gj = 0; gj < GH; gj++) for (let gi = 0; gi < GW; gi++) inM[gj * GW + gi] = def.mask(gi - bi, gj - bi, f) ? 1 : 0;
  const get = (gi: number, gj: number) => (gi < 0 || gj < 0 || gi >= GW || gj >= GH ? 0 : inM[gj * GW + gi]);
  const cls = new Uint8Array(GW * GH);
  for (let gj = 0; gj < GH; gj++)
    for (let gi = 0; gi < GW; gi++) {
      if (!get(gi, gj)) continue;
      cls[gj * GW + gi] = !get(gi - 1, gj) || !get(gi + 1, gj) || !get(gi, gj - 1) || !get(gi, gj + 1) ? 1 : 3;
    }
  const cl = (gi: number, gj: number) => (gi < 0 || gj < 0 || gi >= GW || gj >= GH ? 0 : cls[gj * GW + gi]);
  const near = (gi: number, gj: number, v: number) => cl(gi - 1, gj) === v || cl(gi + 1, gj) === v || cl(gi, gj - 1) === v || cl(gi, gj + 1) === v;
  const ring = new Uint8Array(GW * GH);
  for (let gj = 0; gj < GH; gj++) for (let gi = 0; gi < GW; gi++) if (cl(gi, gj) === 3 && near(gi, gj, 1)) ring[gj * GW + gi] = 1;
  for (let q = 0; q < ring.length; q++) if (ring[q]) cls[q] = 2;
  if (def.glow) {
    for (let gj = 0; gj < GH; gj++) for (let gi = 0; gi < GW; gi++) if (cl(gi, gj) === 0 && near(gi, gj, 1)) ring[gj * GW + gi] = 4;
    for (let q = 0; q < ring.length; q++) if (ring[q] === 4) cls[q] = 4;
    for (let gj = 0; gj < GH; gj++) for (let gi = 0; gi < GW; gi++) if (cl(gi, gj) === 0 && near(gi, gj, 4)) ring[gj * GW + gi] = 5;
    for (let q = 0; q < ring.length; q++) if (ring[q] === 5) cls[q] = 5;
  }
  const at: Cls = (i, j) => cl(i + bi, j + bi);
  const p = def.pal;
  def.under?.(f);
  // 칸 칠하기 (같은 색 가로 줄은 한 번에)
  for (let gj = 0; gj < GH; gj++) {
    let runX = 0;
    let runCol = -1;
    let runA = 0;
    const flush = (end: number) => {
      if (runCol >= 0) px(c, ox + runX * P, gj * P, (end - runX) * P, P, runCol, runA);
    };
    for (let gi = 0; gi <= GW; gi++) {
      let col = -1;
      let a = 1;
      if (gi < GW) {
        const v = cl(gi, gj);
        let base: Paint = null;
        if (v === 1) base = p.out;
        else if (v === 2) base = cl(gi, gj - 1) === 1 || cl(gi - 1, gj) === 1 ? p.hi : cl(gi, gj + 1) === 1 || cl(gi + 1, gj) === 1 ? p.lo : p.ring;
        else if (v === 3) base = cl(gi, gj - 1) === 2 ? p.fillHi : cl(gi, gj + 1) === 2 ? p.fill2 : p.fill;
        else if (v === 4 && def.glow) base = [def.glow(f), 0.45];
        else if (v === 5 && def.glow) base = [def.glow(f), 0.18];
        const out = def.paint && v ? def.paint(v, gi - bi, gj - bi, base, f, at) : base;
        if (out !== null) {
          if (typeof out === "number") col = out;
          else [col, a] = out;
        }
      }
      if (col !== runCol || a !== runA) {
        flush(gi);
        runX = gi;
        runCol = col;
        runA = a;
      }
    }
  }
  def.over?.(f);
  aura(f, p);
  c.globalAlpha = 1;
}

/**
 * 12/18 모든 테마 공통 움직임: 몸 둘레(몸 밖 여백 길)를 반짝이 셋이 돌며 커졌다 작아진다.
 * 몸·글자 칸은 건드리지 않는다 (길이 몸 바깥 6px). 실제 화면에서 눈에 띄게 프레임마다 10px 넘게 옮겨 간다
 */
function aura(f: F, p: Pal): void {
  const g = 6;
  const x0 = f.x0 - g;
  const y0 = f.y0 - g;
  const w = f.w + g * 2;
  const h = f.h + g;
  // 둘레 길: 왼쪽 아래 → 위 → 오른쪽 아래 (아래쪽 꼬리 줄은 지나지 않는다)
  const per = h * 2 + w;
  const col = [p.hi, 0xffffff, p.ring];
  for (let q = 0; q < 3; q++) {
    const t = ((f.ph / 3 + q / 3) % 1) * per; // 한 바퀴에 1/3씩 → 다음 반짝이 자리로 이어진다
    let x: number;
    let y: number;
    if (t < h) [x, y] = [x0, y0 + h - t];
    else if (t < h + w) [x, y] = [x0 + (t - h), y0];
    else [x, y] = [x0 + w, y0 + (t - h - w)];
    const big = (f.k + q) % 2 === 0;
    spr(f.c, x - (big ? 5 : 3), y - (big ? 5 : 3), big ? S.starBig : S.star, { x: col[q], h: 0xffffff });
  }
}

// ── 아이콘 (가방·상점·관리자 선물 칸 16×16): 테마 색 작은 말풍선 + 글자 줄 둘 ──

/** 말풍선 테마 아이템 아이콘 (아니면 null) */
export function bubbleThemeIcon(itemId: string): Grid | null {
  const id = bubbleThemeOf(itemId)?.theme;
  if (!id) return null;
  const a = BUBBLE_THEME_ART[id];
  const g = new Grid(16, 16);
  g.rect(1, 3, 14, 8, dk(a.edge, 0.3));
  g.rect(2, 4, 12, 6, a.fill);
  g.hline(2, 13, 3, lt(a.edge, 0.3));
  g.hline(3, 12, 4, lt(a.fill, 0.5));
  g.hline(4, 10, 6, a.ink);
  g.hline(4, 8, 8, a.ink);
  if (a.tail !== "none") {
    g.rect(6, 11, 4, 1, dk(a.edge, 0.3));
    g.rect(7, 12, 2, 1, dk(a.edge, 0.3));
    g.set(7, 11, a.fill);
    g.set(8, 11, a.fill);
  }
  if (a.glow) g.outline(a.glow, false, 120);
  return g;
}
export const BUBBLE_THEME_ICON_IDS: readonly string[] = BUBBLE_THEMES.map((r) => r.id);
