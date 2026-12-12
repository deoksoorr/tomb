// 캠핑장 탈것 6종 (시안) — 백두산 호랑이(대표) · 반달곰 · 큰뿔 엘크 · 회색늑대 · 검독수리 · 산악 들소
// 그림은 글자 캔버스(C)에 타원·사각·점으로 그려 글자 지도로 바꾼다. 앞·뒤 지도의 대문자 = 덧그림(탄 사람 앞)
import { mountSheet, EYE, type Art, type MountDef } from "./kit";

// ── 글자 캔버스 ──
class C {
  a: string[][];
  constructor(
    readonly w: number,
    readonly h = 22,
  ) {
    this.a = Array.from({ length: h }, () => Array(w).fill("."));
  }
  set(x: number, y: number, ch: string): this {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.a[y][x] = ch;
    return this;
  }
  get(x: number, y: number): string {
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.a[y][x] : ".";
  }
  on(x: number, y: number): boolean {
    return this.get(x, y) !== ".";
  }
  rect(x: number, y: number, w: number, h: number, ch: string): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, ch);
    return this;
  }
  ell(cx: number, cy: number, rx: number, ry: number, ch: string): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, ch);
      }
    return this;
  }
  /** 칠해진 칸만 바꾸기 */
  re(test: (x: number, y: number, ch: string) => boolean, ch: string): this {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.a[y][x] !== "." && test(x, y, this.a[y][x])) this.a[y][x] = ch;
    return this;
  }
  pts(list: readonly (readonly [number, number])[], ch: string): this {
    for (const [x, y] of list) this.set(x, y, ch);
    return this;
  }
  /** 칠해진 칸에만 점 찍기 */
  ptsOn(list: readonly (readonly [number, number])[], ch: string): this {
    for (const [x, y] of list) if (this.on(x, y)) this.set(x, y, ch);
    return this;
  }
  /** 작은 글자 그림 찍기 ('.'은 건너뜀) */
  stamp(art: readonly string[], ox: number, oy: number, flip = false): this {
    art.forEach((r, y) => {
      const row = flip ? [...r].reverse().join("") : r;
      for (let x = 0; x < row.length; x++) if (row[x] !== ".") this.set(ox + x, oy + y, row[x]);
    });
    return this;
  }
  /** 대문자로 (덧그림) */
  up(test: (x: number, y: number) => boolean): this {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.a[y][x] !== "." && test(x, y)) this.a[y][x] = this.a[y][x].toUpperCase();
    return this;
  }
  art(): Art {
    return this.a.map((r) => r.join(""));
  }
}

/** 옆모습 덧그림 (탄 사람 앞): 걷기 첫 장에서 test 칸만 남긴다 — 걷기 두 장에서 머리·목·옆구리는 같은 자리 */
function pick(a: Art, test: (x: number, y: number, ch: string) => boolean): Art {
  return a.map((r, y) => [...r].map((ch, x) => (ch !== "." && test(x, y, ch) ? ch : ".")).join(""));
}

// ════════════════════════ 1. 백두산 호랑이 (28×22, 대표) ════════════════════════
const TIGER_W = 28;
const TIGER_PAL = {
  o: 0xf08a2c, // 주황
  h: 0xf8b458, // 등 밝은 주황
  d: 0xc0601c, // 그늘 주황 (먼 다리)
  k: 0x2a1a16, // 줄무늬
  w: 0xfbf6ea, // 흰 털
  g: 0xdcd0c0, // 흰 털 그늘
  n: 0xe8828a, // 코
  e: EYE,
  y: 0xf2c040, // 호박 눈
  m: 0xa83a4a, // 입속
  t: 0xf08a9a, // 혀
  i: 0xf6c0b0, // 귀 속
};
type TPose = "walk" | "stand" | "blink" | "yawnA" | "yawnB";

/** 다리 하나: 위 3칸 → 아래 2칸(앞쪽) → 발 3칸. under = 빈 칸에만 (먼 다리는 몸 뒤) */
function leg(c: C, x: number, top: number, col: string, paw: string, o: { lift?: number; under?: boolean; stripe?: string; w?: number; hi?: string } = {}): void {
  const lift = o.lift ?? 0;
  const w = o.w ?? 3;
  const put = (px: number, py: number, ch: string) => {
    if (!o.under || !c.on(px, py)) c.set(px, py, ch);
  };
  const bot = 21 - lift;
  for (let y = top; y <= bot; y++) {
    const narrow = y >= bot - 2 && y < bot;
    for (let i = 0; i < w; i++) if (!(narrow && i === 0 && w >= 3)) put(x + i, y, col);
  }
  for (let i = 0; i < w; i++) put(x + i, bot, paw);
  if (o.hi) for (let y = top + 3; y <= bot - 3; y++) put(x + w - 1, y, o.hi);
  if (o.stripe) {
    put(x + 1, bot - 4, o.stripe);
    put(x + 2, bot - 5, o.stripe);
  }
}

// 옆 머리 (10×8, 왼쪽 위 = (16, hy-4)). 0 귀 · 1~2 이마 줄 · 3 눈 · 4 코 · 5~7 볼 흰 털
const TIGER_HEAD: Art = [
  "...kk.kk..",
  "..okhkoh..",
  ".ohhkhkhh.",
  "ooooyeooo.",
  "kooooowwwn",
  "wkooowwwg.",
  ".wwwwwww..",
  "..wwww....",
];

function tigerSide(f: number, pose: TPose): Art {
  const c = new C(TIGER_W);
  const walk = pose === "walk";
  const far = walk ? (f ? [6, 19] : [9, 16]) : [8, 18];
  const near = walk ? (f ? [9, 16] : [5, 20]) : [6, 17];
  // 몸통 (길고 낮게)
  c.ell(12.8, 12.2, 9, 3.8, "o");
  c.rect(16, 8, 5, 6, "o"); // 목·어깨
  c.re((x, y) => y <= 9, "h");
  c.re((x, y) => y >= 15 && x >= 7 && x <= 19, "w");
  c.re((x, y) => y >= 13 && y <= 14 && x >= 19, "w");
  // 줄무늬 (등에서 아래로 가늘게)
  for (const [sx, len] of [[6, 3], [9, 4], [12, 4], [15, 3]] as const) {
    let top = 0;
    while (!c.on(sx, top) && top < 21) top++;
    for (let j = 0; j < len; j++) {
      const x = sx - (j >= 2 ? 1 : 0);
      if (c.get(x, top + j) !== "w") c.set(x, top + j, "k");
    }
  }
  c.pts([[18, 10], [18, 11], [17, 12]], "k"); // 어깨 줄
  // 먼 다리 (몸 뒤 — 빈 칸에만)
  leg(c, far[0], 14, "d", "g", { under: true });
  leg(c, far[1], 14, "d", "g", { under: true });
  // 꼬리 (굵고 길게, 끝은 검정, 고리 줄무늬)
  const sw = pose === "yawnB" ? 1 : walk ? f : 0;
  // 뒤로 낮게 늘어졌다가 끝만 위로 말려 올라간다 (걸으면 끝이 살랑)
  const tail: [number, number][] = sw
    ? [[4, 10], [3, 11], [2, 12], [2, 13], [2, 14], [3, 15], [3, 14], [4, 13]]
    : [[4, 10], [3, 10], [2, 11], [2, 12], [2, 13], [2, 14], [3, 13], [3, 12]];
  tail.forEach(([x, y], i) => {
    const ch = i >= 6 ? "k" : i % 2 ? "k" : "o";
    if (!c.on(x, y)) c.set(x, y, ch);
  });
  c.pts(sw ? [[4, 11], [3, 12], [3, 13]] : [[4, 11], [3, 11]], "h");
  // 머리
  const up = pose === "yawnA" || pose === "yawnB" ? 1 : 0;
  const hy = 8 - up;
  c.stamp(TIGER_HEAD, 16, hy - 4);
  if (pose === "blink" || pose === "yawnB") c.pts([[20, hy - 1], [21, hy - 1]], "k");
  if (pose === "yawnA") c.pts([[22, hy + 1], [23, hy + 1], [22, hy + 2]], "m").set(23, hy + 2, "w");
  else if (pose === "yawnB") c.pts([[21, hy + 1], [22, hy + 1], [23, hy + 1], [22, hy + 2], [23, hy + 2], [24, hy + 1]], "m").set(23, hy + 2, "t").set(24, hy + 2, "w").set(21, hy + 2, "w");
  // 가까운 다리
  leg(c, near[0], 14, "o", "w", { stripe: "k" });
  leg(c, near[1], 14, "o", "w", { stripe: "k" });
  return c.art();
}

/** 앞모습: 머리·볼 털 = 덧그림 */
function tigerFront(f: number): Art {
  const c = new C(TIGER_W);
  // 뒷다리 (양옆 끝, 그늘)
  c.rect(7, 16, 3, 6, "d").rect(18, 16, 3, 6, "d");
  c.rect(7, 21, 3, 1, "g").rect(18, 21, 3, 1, "g");
  // 몸 (어깨)
  c.ell(14, 13.2, 7.2, 4.4, "o");
  c.re((x, y) => y <= 10, "h");
  c.re((x, y) => y >= 13 && x >= 11 && x <= 16, "w");
  c.ptsOn([[8, 12], [8, 13], [19, 12], [19, 13], [9, 15], [18, 15]], "k");
  // 앞다리 (번갈아 든다)
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.rect(10, 15, 3, 7 - l, "o").rect(15, 15, 3, 7 - r, "o");
  c.rect(10, 21 - l, 3, 1, "w").rect(15, 21 - r, 3, 1, "w");
  c.pts([[10, 18 - l], [12, 17 - l], [17, 18 - r], [15, 17 - r]], "k");
  // 머리
  c.ell(14, 8.6, 5.2, 4.2, "o");
  c.ell(14, 10.6, 6.4, 2.2, "w"); // 볼 털 (옆으로 퍼진다)
  c.ell(14, 10.2, 2.4, 1.6, "w");
  c.re((x, y, ch) => ch === "o" && y <= 5, "h");
  // 귀
  c.pts([[9, 4], [10, 4], [9, 5], [18, 4], [19, 4], [19, 5]], "k").pts([[10, 5], [18, 5]], "i");
  // 이마 王
  c.pts([[12, 5], [13, 5], [14, 5], [15, 5], [13, 6], [14, 6], [12, 7], [15, 7]], "k");
  // 볼 줄
  c.pts([[8, 10], [9, 11], [19, 10], [18, 11], [9, 9], [18, 9]], "k");
  // 눈 · 코 · 입
  c.set(11, 8, "y").set(12, 8, "e").set(16, 8, "y").set(15, 8, "e");
  c.pts([[13, 10], [14, 10]], "n");
  c.pts([[13, 11], [14, 11]], "g");
  c.up((x, y) => y <= 12 && x >= 7 && x <= 20 && !(y >= 11 && (x <= 9 || x >= 18)));
  return c.art();
}

/** 뒷모습: 엉덩이·꼬리·뒷다리 = 덧그림, 머리는 탄 사람 뒤 */
function tigerBack(f: number): Art {
  const c = new C(TIGER_W);
  // 머리 뒤 (작게 — 탄 사람이 가린다)
  c.ell(14, 7, 4.6, 3.2, "o");
  c.ell(14, 8.6, 5.8, 1.8, "o");
  c.pts([[9, 4], [10, 4], [9, 5], [10, 5], [17, 4], [18, 4], [17, 5], [18, 5]], "k").pts([[10, 5], [17, 5]], "w");
  c.pts([[13, 4], [14, 4], [13, 5], [14, 5], [11, 6], [16, 6], [9, 8], [18, 8]], "k");
  // 앞다리 (양옆 그늘)
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.rect(8, 15, 3, 7, "d").rect(17, 15, 3, 7, "d");
  c.rect(8, 21, 3, 1, "g").rect(17, 21, 3, 1, "g");
  // 등 (어깨 → 엉덩이)
  c.ell(14, 11.2, 7, 3.4, "o");
  c.re((x, y) => y >= 9 && y <= 10 && x >= 9 && x <= 19, "h");
  c.ptsOn([[11, 9], [11, 10], [17, 9], [17, 10], [14, 8], [14, 9]], "k");
  // 엉덩이
  c.ell(14, 14.6, 7.2, 3.9, "o");
  c.ptsOn([[8, 13], [9, 14], [20, 13], [19, 14], [10, 12], [18, 12], [9, 16], [19, 16]], "k");
  c.ell(14, 17.4, 2.6, 1.4, "w");
  // 뒷다리
  c.rect(9, 17, 3, 5 - l, "o").rect(16, 17, 3, 5 - r, "o");
  c.rect(9, 21 - l, 3, 1, "w").rect(16, 21 - r, 3, 1, "w");
  c.pts([[9, 19 - l], [18, 19 - r]], "k");
  // 꼬리 (엉덩이에서 오른쪽 아래로 늘어졌다 끝이 말려 올라간다, 걸으면 살랑)
  const s = f ? 1 : 0;
  const tail: [number, number][] = [[15, 14], [16, 15], [17, 16], [18, 17], [19, 17], [20, 16 - s], [21, 15 - s], [21, 14 - s]];
  tail.forEach(([x, y], i) => {
    const ch = i >= 6 ? "k" : i % 2 ? "k" : "o";
    c.set(x, y, ch);
    if (i >= 1 && i <= 4) c.set(x, y + 1, ch === "k" ? "k" : "h");
  });
  // 등 줄무늬 (탄 사람 양옆으로 보이게 V자)
  c.ptsOn([[8, 10], [9, 11], [9, 12], [19, 10], [18, 11], [18, 12], [7, 13], [20, 13], [10, 9], [17, 9]], "k");
  c.pts([[16, 16], [18, 18], [19, 18]], "o");
  c.up((x, y) => y >= 12);
  return c.art();
}

const TIGER = mountSheet(
  {
    side: [tigerSide(0, "walk"), tigerSide(1, "walk")],
    sideOver: pick(tigerSide(0, "walk"), (x, y) => x >= 17 && y <= 13),
    front: [tigerFront(0), tigerFront(1)],
    back: [tigerBack(0), tigerBack(1)],
    rest: [tigerSide(0, "stand"), tigerSide(0, "blink"), tigerSide(0, "yawnA"), tigerSide(0, "yawnB")],
  },
  TIGER_PAL,
  0x3a1c10,
);

// ════════════════════════ 2. 반달곰 (24×22) ════════════════════════
const BEAR_W = 24;
const BEAR_PAL = {
  f: 0x2e2a34, // 검은 털
  h: 0x55505f, // 등 윤기
  r: 0x6e6a84, // 남회색 윤곽 하이라이트
  d: 0x17151b, // 먼 다리
  w: 0xf6efdc, // 가슴 반달
  m: 0xd09a66, // 주둥이
  l: 0x9c6c44, // 주둥이 그늘
  n: 0x141016, // 코
  e: 0x0c0a0c, // 눈
  q: 0xf4f4f8, // 눈 반짝
  i: 0x6c5a66, // 귀 속
  c: 0xd8ccb8, // 발톱
  j: 0xf0b040, // 꿀
  p: 0xc87a3a, // 꿀단지
};
type BPose = "walk" | "stand" | "blink" | "waveA" | "waveB";
// 옆 머리 (8×8, 왼쪽 위 = (14, 4))
const BEAR_HEAD: Art = [
  ".ff..ff.",
  "fiff.fif",
  "fhhhhhff",
  "fffqefff",
  "fffffmmn",
  "ffffmmmm",
  ".fffllm.",
  "..fff....",
];
function bearSide(f: number, pose: BPose): Art {
  const c = new C(BEAR_W);
  if (pose === "waveA" || pose === "waveB") return bearStand(pose === "waveB");
  const walk = pose === "walk";
  const far = walk ? (f ? [5, 14] : [8, 12]) : [8, 13];
  const near = walk ? (f ? [8, 11] : [4, 16]) : [4, 16];
  // 몸 (둥글고 묵직, 어깨 혹)
  c.ell(11, 11.8, 8.2, 3.7, "f");
  c.ell(14.5, 10.6, 4.4, 3.2, "f");
  c.re((x, y) => y <= 9 || (y === 10 && x >= 12 && x <= 16), "h");
  // 등 윤곽 (각 열 맨 윗칸) 남회색
  for (let x = 3; x <= 18; x++) {
    let y = 0;
    while (y < 21 && !c.on(x, y)) y++;
    if (y < 21) c.set(x, y, "r");
  }
  c.set(3, 11, "f").set(2, 11, "r"); // 짧은 꼬리
  // 먼 다리
  leg(c, far[0], 14, "d", "d", { under: true });
  leg(c, far[1], 14, "d", "d", { under: true });
  // 머리
  c.stamp(BEAR_HEAD, 14, 4);
  c.pts([[15, 4], [16, 5], [19, 4]], "r");
  if (pose === "blink") c.pts([[17, 7], [18, 7]], "n");
  // 가슴 반달 (옆에서 살짝 — 목 아래)
  c.ptsOn([[16, 12], [17, 13], [18, 13], [19, 12]], "w");
  // 가까운 다리 (굵게 · 앞선 남회색 · 발톱)
  leg(c, near[0], 15, "f", "f", { hi: "r" });
  leg(c, near[1], 15, "f", "f", { hi: "r" });
  c.pts([[near[0] + 2, 21], [near[1] + 2, 21]], "c");
  return c.art();
}
/** 뒷발로 서서 앞발 흔들기 (옆모습) */
function bearStand(wave: boolean): Art {
  const c = new C(BEAR_W);
  // 뒷다리 (앉은 듯 넓게)
  c.rect(7, 18, 4, 4, "d").rect(12, 18, 4, 4, "f");
  c.pts([[15, 21], [16, 21]], "c");
  // 몸 (세로)
  c.ell(11.5, 13.2, 5, 6, "f");
  c.re((x, y) => x <= 9 && y <= 12, "h");
  c.set(6, 17, "f").set(5, 17, "h");
  // 가슴 반달
  c.pts([[12, 10], [13, 11], [14, 11], [15, 10], [11, 9], [16, 9]], "w");
  // 머리 (위)
  c.stamp(BEAR_HEAD, 10, 2);
  // 앞발: 하나는 배에, 하나는 흔들기
  c.rect(14, 13, 3, 2, "f").set(17, 14, "c");
  if (wave) c.pts([[18, 6], [18, 5], [19, 4], [19, 3], [18, 3], [20, 3]], "f").pts([[19, 2], [20, 2]], "f");
  else c.pts([[17, 8], [18, 7], [19, 6], [20, 5], [20, 4], [21, 4]], "f").pts([[21, 3]], "f");
  return c.art();
}
function bearFront(f: number): Art {
  const c = new C(BEAR_W);
  c.rect(5, 16, 3, 6, "d").rect(16, 16, 3, 6, "d");
  c.ell(12, 13.4, 7.4, 4.6, "f");
  c.re((x, y) => y <= 10, "h");
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.rect(8, 15, 3, 7 - l, "f").rect(13, 15, 3, 7 - r, "f");
  c.pts([[8, 21 - l], [10, 21 - l], [13, 21 - r], [15, 21 - r]], "c");
  // 가슴 반달 (덧그림 — 목 아래)
  c.pts([[8, 12], [9, 13], [10, 13], [11, 14], [12, 14], [13, 13], [14, 13], [15, 12], [16, 11], [7, 11]], "w");
  // 머리
  c.ell(12, 8, 5, 4.2, "f");
  c.ell(7.6, 4.6, 1.7, 1.6, "f").ell(16.4, 4.6, 1.7, 1.6, "f");
  c.pts([[7, 4], [16, 4]], "i");
  c.re((x, y, ch) => ch === "f" && y <= 5 && x >= 9 && x <= 14, "h");
  c.ell(12, 9.7, 2.6, 1.9, "m");
  c.pts([[11, 9], [12, 9]], "n").pts([[11, 11], [12, 11]], "l");
  c.pts([[9, 7], [14, 7]], "e").pts([[9, 6], [14, 6]], "q");
  c.up((x, y) => y <= 14 && x >= 6 && x <= 17 && !(y >= 12 && c.get(x, y) !== "w" && (y >= 13 || x < 7 || x > 16)));
  return c.art();
}
function bearBack(f: number): Art {
  const c = new C(BEAR_W);
  c.ell(12, 6.6, 4.6, 3.4, "f");
  c.ell(7.6, 4, 1.7, 1.6, "f").ell(16.4, 4, 1.7, 1.6, "f");
  c.re((x, y) => y <= 5 && x >= 9 && x <= 14, "h");
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.ell(12, 10.8, 5.6, 3, "f");
  c.re((x, y) => y >= 8 && y <= 9, "h");
  c.ell(12, 14.4, 7.2, 4, "f");
  c.re((x, y) => y >= 11 && (x === 6 || x === 17), "h");
  c.rect(7, 17, 4, 5 - l, "f").rect(13, 17, 4, 5 - r, "f");
  c.rect(7, 18, 1, 2 - l, "h").rect(16, 18, 1, 2 - r, "h");
  // 발바닥 (걸을 때 들린 발)
  c.pts([[8, 21 - l], [9, 21 - l], [14, 21 - r], [15, 21 - r]], "l");
  c.ell(12, 12.6, 1.2, 1, "h"); // 짧은 꼬리
  c.up((x, y) => y >= 12);
  return c.art();
}
const BEAR = mountSheet(
  {
    side: [bearSide(0, "walk"), bearSide(1, "walk")],
    sideOver: pick(bearSide(0, "walk"), (x, y) => x >= 15 && y <= 13),
    front: [bearFront(0), bearFront(1)],
    back: [bearBack(0), bearBack(1)],
    rest: [bearSide(0, "stand"), bearSide(0, "blink"), bearSide(0, "waveA"), bearSide(0, "waveB")],
  },
  BEAR_PAL,
  0x120e16,
);

// ════════════════════════ 4. 회색늑대 (24×22) ════════════════════════
const WOLF_W = 24;
const WOLF_PAL = {
  g: 0x9ea4ae, // 은회색
  h: 0xcdd1d8, // 밝은 털
  d: 0x5a5e6a, // 짙은 등줄·귀 끝
  s: 0x737985, // 먼 다리
  w: 0xf2f2ee, // 배·턱
  y: 0xf2b030, // 호박색 눈
  e: EYE,
  k: 0x1c1a20, // 코
  i: 0xe6c4bc, // 귀 속
  m: 0x8a3a48, // 입속
  n: 0xfff0b0, // 음표 (테 없음)
  u: 0x3e6a8a, // 안장 깔개 (짙은 청록 담요)
  v: 0xe8c86a, // 깔개 줄무늬·술
};
type WPose = "walk" | "stand" | "blink" | "howlA" | "howlB";
// 옆 머리 (9×8, 왼쪽 위 = (13, hy-4))
const WOLF_HEAD: Art = [
  "..d.d....",
  ".dgigd...",
  ".ggggg...",
  "gghhyegg.",
  "ggggggggk",
  "wggggwww.",
  ".wwwww...",
  "..ww.....",
];
// 울부짖는 머리 (고개를 들어 주둥이가 위로)
const WOLF_HOWL: Art = [
  ".......k.",
  "......gg.",
  ".d.d.ggm.",
  "dgigggmm.",
  "gghyeggw.",
  "gggggwww.",
  "wwggww...",
  ".www.....",
];
function wolfSide(f: number, pose: WPose): Art {
  const c = new C(WOLF_W);
  const walk = pose === "walk";
  const far = walk ? (f ? [5, 18] : [9, 13]) : [7, 15];
  const near = walk ? (f ? [9, 13] : [4, 18]) : [6, 16];
  // 몸 (날렵하게, 가슴이 깊다)
  c.ell(10.8, 11.6, 7.8, 3, "g");
  c.ell(15.4, 11.8, 3.4, 3.4, "g");
  c.rect(15, 7, 4, 5, "g");
  c.re((x, y) => y <= 9 && x >= 5 && x <= 15, "d");
  c.re((x, y) => y === 10 && x >= 7 && x <= 13, "d");
  c.re((x, y) => y >= 13 && x >= 8 && x <= 19, "w");
  c.re((x, y) => x >= 17 && y >= 9 && y <= 12, "h"); // 목 갈기
  // 안장 깔개 (등에 걸친 담요 — 탄 사람이 앉는 자리)
  for (let x = 6; x <= 12; x++) {
    let top = 0;
    while (top < 21 && !c.on(x, top)) top++;
    for (let y = top; y <= 11; y++) c.set(x, y, y === top + 1 ? "v" : "u");
    c.set(x, 12, x % 2 ? "v" : "u");
  }
  // 먼 다리 (가늘고 길게)
  leg(c, far[0], 13, "s", "s", { under: true, w: 2 });
  leg(c, far[1], 13, "s", "s", { under: true, w: 2 });
  // 꼬리 (풍성하게 아래로, 끝은 짙게)
  const sw = walk ? f : pose === "howlB" ? 1 : 0;
  if (sw) {
    // 살랑: 뒤로 치켜든 꼬리
    c.pts([[4, 9], [3, 9], [2, 9], [3, 8], [2, 10], [3, 10], [4, 10], [2, 11], [3, 11]], "g");
    c.pts([[2, 12], [3, 12], [2, 7], [3, 7]], "d");
    c.pts([[3, 9], [4, 10]], "h");
  } else {
    c.pts([[4, 9], [3, 9], [3, 10], [2, 10], [2, 11], [3, 11], [4, 10], [2, 12], [3, 12], [4, 12], [2, 13], [3, 13], [4, 13]], "g");
    c.pts([[2, 14], [3, 14], [4, 14], [3, 15], [2, 15]], "d");
    c.pts([[4, 11], [3, 10], [4, 13]], "h");
  }
  // 머리
  const hy = 7;
  if (pose === "howlA" || pose === "howlB") c.stamp(WOLF_HOWL, 14, 2);
  else c.stamp(WOLF_HEAD, 13, hy - 4);
  if (pose === "blink") c.pts([[17, hy - 1], [18, hy - 1]], "d");
  if (pose === "howlB") c.pts([[17, 6], [18, 6]], "d");
  // 가까운 다리
  leg(c, near[0], 13, "g", "h", { w: 2 });
  leg(c, near[1], 13, "g", "h", { w: 2 });
  c.pts([[near[0], 16], [near[1], 16]], "h");
  return c.art();
}
const WOLF_NOTE: [number, number][] = [[17, 1], [17, 2], [17, 3], [16, 3], [18, 1], [18, 2]];
function wolfFront(f: number): Art {
  const c = new C(WOLF_W);
  c.rect(6, 16, 2, 6, "s").rect(16, 16, 2, 6, "s");
  c.ell(12, 13.2, 6, 4.2, "g");
  c.re((x, y) => y <= 10, "d");
  c.ell(12, 13.6, 3, 3, "w");
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.rect(9, 15, 2, 7 - l, "g").rect(13, 15, 2, 7 - r, "g");
  c.pts([[9, 21 - l], [10, 21 - l], [13, 21 - r], [14, 21 - r]], "h");
  // 머리 (뾰족 귀 · 흰 볼 · 가운데 짙은 띠)
  c.ell(12, 8.4, 4.4, 3.4, "g");
  c.ell(12, 10, 5.2, 1.8, "h"); // 볼 털
  c.pts([[8, 3], [8, 4], [9, 4], [8, 5], [9, 5], [10, 5], [15, 3], [15, 4], [14, 4], [15, 5], [14, 5], [13, 5]], "d");
  c.pts([[9, 5], [14, 5]], "i");
  c.pts([[11, 6], [12, 6], [11, 7], [12, 7]], "d");
  c.pts([[10, 9], [11, 9], [12, 9], [13, 9], [11, 10], [12, 10], [11, 11], [12, 11]], "w");
  c.pts([[11, 9], [12, 9]], "k");
  c.set(9, 8, "y").set(10, 8, "e").set(14, 8, "y").set(13, 8, "e");
  c.up((x, y) => y <= 11 && x >= 6 && x <= 17);
  return c.art();
}
function wolfBack(f: number): Art {
  const c = new C(WOLF_W);
  c.ell(12, 7.2, 3.8, 2.8, "g");
  c.pts([[8, 3], [8, 4], [9, 4], [8, 5], [15, 3], [15, 4], [14, 4], [15, 5]], "d");
  c.ell(12, 11, 5, 3, "g");
  c.re((x) => x >= 10 && x <= 13, "d");
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.ell(12, 14.4, 5.8, 3.4, "g");
  c.re((x, y) => y >= 13 && (x === 7 || x === 16), "h");
  c.rect(8, 16, 2, 6 - l, "g").rect(14, 16, 2, 6 - r, "g");
  c.pts([[8, 21 - l], [9, 21 - l], [14, 21 - r], [15, 21 - r]], "h");
  // 꼬리 (가운데로 늘어져 살랑)
  const t = f ? 1 : 0;
  c.ell(12 + t * 0.6, 16.4, 1.7, 3, "g");
  c.pts([[11 + t, 15], [12 + t, 16]], "h");
  c.pts([[11 + t, 19], [12 + t, 19], [12 + t, 18]], "d");
  c.up((x, y) => y >= 12);
  return c.art();
}
const WOLF_HOWL_NOTE = (a: Art): Art => {
  const c = new C(WOLF_W);
  c.a = a.map((r) => [...r]);
  c.pts(WOLF_NOTE, "n");
  return c.art();
};
const WOLF = mountSheet(
  {
    side: [wolfSide(0, "walk"), wolfSide(1, "walk")],
    sideOver: pick(wolfSide(0, "walk"), (x, y, ch) => (x >= 15 && y <= 12) || ((ch === "u" || ch === "v") && y >= 10)),
    front: [wolfFront(0), wolfFront(1)],
    back: [wolfBack(0), wolfBack(1)],
    rest: [wolfSide(0, "stand"), wolfSide(0, "blink"), wolfSide(0, "howlA"), WOLF_HOWL_NOTE(wolfSide(0, "howlB"))],
  },
  WOLF_PAL,
  0x2c2e36,
  "n",
);

// ════════════════════════ 3. 큰뿔 엘크 (28×22) ════════════════════════
const ELK_W = 28;
const ELK_PAL = {
  b: 0xc9a06c, // 몸 (연한 황갈)
  h: 0xdcb886, // 등 밝게
  n: 0x6a4228, // 목갈기·머리 (짙은 밤색)
  o: 0x86563a, // 갈기 밝은 결
  l: 0x5a3a26, // 다리
  s: 0x46301e, // 먼 다리
  v: 0x2a2020, // 발굽
  r: 0xf3e6c8, // 흰 엉덩이
  a: 0xf0e4c6, // 뿔
  z: 0xb4a283, // 뿔 그늘
  m: 0x3e2a20, // 주둥이
  k: 0x1a1210, // 코
  e: EYE,
  p: 0xf4f4f4, // 입김 (테 없음)
};
type EPose = "walk" | "stand" | "blink" | "bugleA" | "bugleB";
// 옆 머리 (6×5, 왼쪽 위 = (20, hy))
const ELK_HEAD: Art = [
  "nnnn..",
  "nnenno",
  "nnnnnnm",
  ".nn.mmk",
  "..n.m..",
];
const ELK_HEAD_UP: Art = [
  "....mk",
  "..nnmm",
  "nnennn",
  "nnnnn.",
  ".nn...",
];
function elkAntler(c: C, hx: number, hy: number): void {
  // 뒤로 갈라진 줄기 + 위로 솟은 가지, 앞으로 뻗은 이마 가지
  c.pts([[hx + 1, hy - 1], [hx, hy - 1], [hx - 1, hy - 2], [hx - 2, hy - 2], [hx - 3, hy - 2], [hx - 4, hy - 3]], "a");
  c.pts([[hx - 1, hy - 3], [hx - 3, hy - 3], [hx - 2, hy - 1]], "z");
  c.pts([[hx + 2, hy - 1], [hx + 3, hy - 2], [hx + 4, hy - 2], [hx + 4, hy - 3]], "a");
  c.pts([[hx + 3, hy - 3]], "z");
  c.set(hx - 1, hy - 4 < 2 ? 2 : hy - 4, "a").set(hx + 3, hy - 4 < 2 ? 2 : hy - 4, "a");
}
function elkSide(f: number, pose: EPose): Art {
  const c = new C(ELK_W);
  const walk = pose === "walk";
  const far = walk ? (f ? [6, 16] : [9, 19]) : [7, 18];
  const near = walk ? (f ? [9, 18] : [5, 20]) : [6, 19];
  c.ell(12.5, 12, 8.6, 3.4, "b");
  c.re((x, y) => y <= 9, "h");
  c.re((x) => x <= 6, "r");
  c.set(4, 10, "r").set(3, 10, "r"); // 짧은 꼬리
  // 목갈기 (어깨에서 머리까지, 아래로 처진 짙은 털)
  c.ell(18.6, 11, 3, 3.2, "n");
  c.rect(19, 7, 3, 4, "n");
  c.pts([[18, 14], [19, 14], [20, 13], [21, 11], [17, 9]], "n");
  c.pts([[19, 9], [20, 10], [18, 11], [19, 12]], "o");
  // 먼 다리
  leg(c, far[0], 14, "s", "v", { under: true, w: 2 });
  leg(c, far[1], 14, "s", "v", { under: true, w: 2 });
  // 머리 · 뿔
  if (pose === "bugleA" || pose === "bugleB") {
    c.stamp(ELK_HEAD_UP, 20, 4);
    elkAntler(c, 20, 6);
    if (pose === "bugleB") c.pts([[24, 4], [25, 5]], "m");
  } else {
    c.stamp(ELK_HEAD, 19, 6);
    elkAntler(c, 20, 6);
    if (pose === "blink") c.set(21, 7, "n");
  }
  leg(c, near[0], 14, "l", "v", { w: 2 });
  leg(c, near[1], 14, "l", "v", { w: 2 });
  return c.art();
}
const ELK_BREATH: [number, number][] = [[25, 2], [24, 2], [25, 3]];
function withBreath(a: Art, pts: [number, number][], ch: string, w: number): Art {
  const c = new C(w);
  c.a = a.map((r) => [...r]);
  c.pts(pts, ch);
  return c.art();
}
function elkFront(f: number): Art {
  const c = new C(ELK_W);
  c.rect(9, 16, 2, 6, "s").rect(17, 16, 2, 6, "s");
  c.ell(14, 13, 6.4, 4, "b");
  c.re((x, y) => y <= 10, "h");
  // 목갈기 (가슴에 처진 짙은 털)
  c.ell(14, 12.4, 3.6, 3.4, "n");
  c.pts([[12, 15], [14, 16], [16, 15], [13, 15], [15, 15]], "n");
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.rect(11, 15, 2, 7 - l, "l").rect(15, 15, 2, 7 - r, "l");
  c.pts([[11, 21 - l], [12, 21 - l], [15, 21 - r], [16, 21 - r]], "v");
  // 머리 (길쭉) · 귀 · 뿔 (양옆으로 크게)
  c.ell(14, 8, 2.6, 3.2, "n");
  c.pts([[13, 11], [14, 11], [13, 12], [14, 12]], "m");
  c.pts([[13, 12], [14, 12]], "k");
  c.pts([[10, 6], [11, 6], [16, 6], [17, 6]], "o");
  c.set(12, 7, "e").set(15, 7, "e");
  // 뿔: 머리 양옆에서 바로 바깥으로 갈라져 위로 가지 (가운데 위는 비워 탄 사람 얼굴이 보이게)
  for (const s of [-1, 1]) {
    const X = (d: number) => (s < 0 ? 13 - d : 14 + d);
    c.pts([[X(1), 5], [X(2), 4], [X(3), 4], [X(4), 4], [X(5), 3], [X(6), 4], [X(7), 4], [X(8), 3], [X(9), 4], [X(10), 5]], "a");
    c.pts([[X(8), 2], [X(9), 2], [X(10), 4], [X(2), 5], [X(6), 5], [X(4), 3]], "a");
    c.pts([[X(3), 5], [X(4), 5], [X(7), 5], [X(9), 5]], "z");
  }
  c.up((x, y) => y <= 12 && x >= 3 && x <= 24 && ((y <= 6 && (x <= 10 || x >= 17)) || (y >= 6 && x >= 11 && x <= 16)));
  return c.art();
}
function elkBack(f: number): Art {
  const c = new C(ELK_W);
  // 머리 뒤 · 뿔 (탄 사람 뒤)
  c.ell(14, 7, 2.6, 2.4, "n");
  c.pts([[10, 6], [11, 6], [16, 6], [17, 6]], "o");
  for (const s of [-1, 1]) {
    const X = (d: number) => (s < 0 ? 13 - d : 14 + d);
    c.pts([[X(1), 5], [X(2), 4], [X(3), 4], [X(4), 4], [X(5), 3], [X(6), 4], [X(7), 4], [X(8), 3], [X(9), 4], [X(10), 5]], "a");
    c.pts([[X(5), 2], [X(8), 2], [X(10), 4]], "a");
    c.pts([[X(3), 5], [X(7), 5]], "z");
  }
  // 목갈기 (어깨까지 짙게 — 위쪽은 짙은 털, 아래는 밝은 몸)
  c.ell(14, 10.4, 5, 2.8, "n");
  c.pts([[11, 9], [13, 8], [15, 8], [17, 9], [12, 11], [16, 11]], "o");
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.rect(8, 15, 2, 7, "s").rect(18, 15, 2, 7, "s");
  c.ell(14, 14, 6.2, 3.4, "b");
  c.re((x, y, ch) => ch === "b" && y <= 12, "h");
  // 흰 엉덩이 (아래쪽 작게) · 아주 짧은 꼬리 (몸 색)
  c.ell(14, 16.2, 2.8, 1.5, "r");
  c.pts([[13, 14], [14, 14]], "b");
  c.rect(10, 16, 2, 6 - l, "l").rect(16, 16, 2, 6 - r, "l");
  c.pts([[10, 21 - l], [11, 21 - l], [16, 21 - r], [17, 21 - r]], "v");
  c.up((x, y) => y >= 11);
  return c.art();
}
const ELK = mountSheet(
  {
    side: [elkSide(0, "walk"), elkSide(1, "walk")],
    sideOver: pick(elkSide(0, "walk"), (x, y) => x >= 17 && y <= 13),
    front: [elkFront(0), elkFront(1)],
    back: [elkBack(0), elkBack(1)],
    rest: [elkSide(0, "stand"), elkSide(0, "blink"), elkSide(0, "bugleA"), withBreath(elkSide(0, "bugleB"), ELK_BREATH, "p", ELK_W)],
  },
  ELK_PAL,
  0x2e1e14,
  "p",
);

// ════════════════════════ 5. 검독수리 (28×22, 낮게 난다) ════════════════════════
const EAGLE_W = 28;
const EAGLE_PAL = {
  b: 0x5c3a22, // 몸 짙은 갈색
  h: 0x84593a, // 깃 밝은 결
  d: 0x3c2616, // 먼 날개·깃 끝
  g: 0xdca448, // 금빛 목덜미
  j: 0xf2cc6a, // 금빛 밝게
  w: 0xf2ead8, // 꼬리 흰 띠
  y: 0xf4c636, // 부리·발
  k: 0x2a2020, // 부리 끝
  e: EYE,
  m: 0xb8404a, // 입속
  s: [0x10202a, 70] as const, // 그림자 (테 없음)
};
type APose = "up" | "down" | "glide" | "blink" | "flapUp" | "flapDown";
function eagleShadow(c: C, cx: number, rx: number): void {
  for (let x = Math.round(cx - rx); x <= Math.round(cx + rx); x++) {
    if (!c.on(x, 21)) c.set(x, 21, "s");
    if (Math.abs(x - cx) <= rx - 2 && !c.on(x, 20)) c.set(x, 20, "s");
  }
}
// 옆 날개 그림 (가까운 날개). 먼 날개는 짙은 색으로 오른쪽 위로 비껴 찍는다
const WING_UP: Art = [
  "d.d.d......",
  "dddhd......",
  ".dhhhh.....",
  "..bhhhh....",
  "...bhhhh...",
  "....bbhhhh.",
  "......bhhhh",
];
const WING_DOWN: Art = [
  ".....hhhhhh",
  "...bhhhhhh.",
  "..bhhhhh...",
  ".dhhhh.....",
  "ddhd.......",
  "d.d........",
];
const WING_GLIDE: Art = [
  "d.d.d.......",
  "ddhhhhh.....",
  ".bbhhhhhhhh.",
  "...bbbhhhhhh",
];
function eagleWing(c: C, mode: "up" | "down" | "glide", far: boolean): void {
  const art = mode === "up" ? WING_UP : mode === "down" ? WING_DOWN : WING_GLIDE;
  const [ox, oy] = mode === "up" ? [5, 3] : mode === "down" ? [6, 12] : [4, 8];
  const a = far ? art.map((r) => r.replace(/[hb]/g, "d")) : art;
  if (far) {
    // 먼 날개: 빈 칸에만 (몸 뒤)
    a.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) if (r[x] !== "." && !c.on(ox + x + 2, oy + y - 1)) c.set(ox + x + 2, oy + y - 1, r[x]);
    });
  } else c.stamp(a, ox, oy);
}
function eagleSide(pose: APose): Art {
  const c = new C(EAGLE_W);
  const mode: "up" | "down" | "glide" = pose === "up" || pose === "flapUp" ? "up" : pose === "down" || pose === "flapDown" ? "down" : "glide";
  // 먼 날개 (뒤)
  eagleWing(c, mode, true);
  // 꼬리 (부채꼴 · 흰 띠 · 짙은 끝)
  c.pts([[7, 11], [6, 11], [5, 11], [6, 12], [5, 12], [4, 12], [7, 12]], "b");
  c.pts([[5, 11], [5, 12], [6, 13], [5, 13]], "w");
  c.pts([[4, 11], [3, 12], [4, 13], [3, 13]], "d");
  // 몸
  c.ell(13.4, 11.8, 6.6, 2.4, "b");
  c.re((x, y) => y <= 10, "h");
  c.re((x, y) => y >= 13 && x >= 11, "h");
  // 발 (접어 넣은 노란 발)
  c.pts([[14, 14], [15, 14], [15, 15], [16, 15]], "y");
  // 머리 · 금빛 목덜미 · 갈고리 부리
  c.ell(20.4, 10, 2.4, 2.2, "b");
  c.pts([[18, 8], [19, 8], [18, 9], [19, 9], [20, 8], [17, 10], [18, 10]], "g");
  c.pts([[19, 8], [20, 8]], "j");
  c.set(21, 9, pose === "blink" ? "b" : "e");
  if (pose === "flapUp") c.pts([[22, 9], [23, 9], [23, 10], [24, 10]], "y").set(23, 11, "k").set(22, 10, "m");
  else c.pts([[22, 9], [23, 9], [23, 10]], "y").set(23, 11, "k");
  // 가까운 날개 (앞)
  eagleWing(c, mode, false);
  eagleShadow(c, 13, mode === "glide" ? 9 : 6);
  return c.art();
}
/** 탄 채 옆모습: 머리·목덜미 + 가까운 쪽 옆구리 + 날개 뿌리 깃 (탄 사람 다리 앞 — 날개 사이에 파묻혀 앉은 깊이) */
function eagleSideOver(): Art {
  const c = new C(EAGLE_W);
  c.a = pick(eagleSide("glide"), (x, y) => (x >= 18 && y <= 12) || (y >= 11 && x >= 7 && x <= 19 && y <= 14)).map((r) => [...r]);
  // 날개 뿌리 깃 (어깨에서 둥글게 솟은 덮깃)
  c.ell(12.6, 11, 4.6, 1.9, "h");
  c.pts([[9, 11], [10, 12], [12, 12], [14, 12], [16, 11]], "b");
  c.pts([[10, 10], [12, 9], [14, 9], [15, 10]], "h");
  c.pts([[11, 10], [13, 10]], "b");
  return c.art();
}
function eagleFront(f: number): Art {
  const c = new C(EAGLE_W);
  // 날개 (양옆으로 넓게 · 위/아래)
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 10; i++) {
      const x = s < 0 ? 12 - i : 15 + i;
      const y = f ? 9 + Math.round(i * 0.5) : 9 - Math.round(i * 0.45);
      c.set(x, y, "b").set(x, y + 1, i >= 8 ? "d" : "h");
      if (i <= 7) c.set(x, y - 1, "b");
      if (i >= 9) c.set(x, y + 2, "d");
    }
  }
  // 몸 · 꼬리 아래
  c.ell(13.5, 11.6, 3.6, 3.6, "b");
  c.re((x, y) => y >= 12, "h");
  c.pts([[12, 15], [13, 15], [14, 15], [15, 15], [13, 16], [14, 16]], "w");
  c.pts([[12, 15], [15, 15]], "y");
  // 머리 (금빛) · 부리 · 눈
  c.ell(13.5, 7.6, 2.4, 2.4, "g");
  c.pts([[12, 6], [13, 6], [14, 6], [15, 6]], "j");
  c.pts([[13, 9], [14, 9]], "y").pts([[13, 10], [14, 10]], "k");
  c.set(12, 8, "e").set(15, 8, "e");
  c.up((x, y) => y <= 10 && x >= 10 && x <= 17);
  eagleShadow(c, 13.5, f ? 7 : 10);
  return c.art();
}
function eagleBack(f: number): Art {
  const c = new C(EAGLE_W);
  c.ell(13.5, 7.4, 2.4, 2.2, "g");
  c.pts([[12, 6], [15, 6]], "j");
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 10; i++) {
      const x = s < 0 ? 12 - i : 15 + i;
      const y = f ? 9 + Math.round(i * 0.5) : 9 - Math.round(i * 0.45);
      c.set(x, y, "h").set(x, y + 1, "b");
      if (i <= 7) c.set(x, y - 1, "h");
      if (i >= 8) c.set(x, y + 1, "d");
      if (i >= 9) c.set(x, y + 2, "d");
    }
  }
  c.ell(13.5, 11.4, 3.6, 3.2, "b");
  c.re((x, y, ch) => y <= 10 && ch === "b" && y >= 9, "h");
  // 꼬리 부채 (흰 띠 · 짙은 끝) — 탄 사람 앞
  c.ell(13.5, 15.6, 3.2, 2.4, "b");
  c.re((x, y) => y === 16, "w");
  c.re((x, y) => y >= 17, "d");
  c.up((x, y) => y >= 13 && x >= 9 && x <= 18);
  eagleShadow(c, 13.5, f ? 7 : 10);
  return c.art();
}
const EAGLE = mountSheet(
  {
    side: [eagleSide("up"), eagleSide("down")],
    sideOver: eagleSideOver(),
    front: [eagleFront(0), eagleFront(1)],
    back: [eagleBack(0), eagleBack(1)],
    rest: [eagleSide("glide"), eagleSide("blink"), eagleSide("flapUp"), eagleSide("flapDown")],
  },
  EAGLE_PAL,
  0x241810,
  "s",
);

// ════════════════════════ 6. 산악 들소 (28×22) ════════════════════════
const BISON_W = 28;
const BISON_PAL = {
  b: 0x744a2c, // 엉덩이 쪽 털
  h: 0x94683e, // 밝은 결
  f: 0x3e2818, // 덥수룩한 앞털
  o: 0x5c3c24, // 앞털 밝은 결
  c: 0xece2cc, // 뿔
  k: 0x1a1210, // 뿔 끝·코
  e: 0x0e0a08,
  q: 0xd8c8b0, // 눈 반짝
  l: 0x3a2616, // 다리
  s: 0x281a10, // 먼 다리
  v: 0x1c1612, // 발굽
  p: [0xf6f6f6, 190] as const, // 콧김 (테 없음)
  u: [0xc8b090, 170] as const, // 흙먼지 (테 없음)
};
type SPose = "walk" | "stand" | "blink" | "pawA" | "pawB";
// 옆 머리 (7×7, 왼쪽 위 = (19, 9)) — 낮게 숙인 큰 머리 · 턱수염
const BISON_HEAD: Art = [
  "eoffo..",
  "eofqeo.",
  "effffhh",
  "efffhhk",
  ".effhh.",
  ".fff...",
  "..ff...",
];
function bisonSide(f: number, pose: SPose): Art {
  const c = new C(BISON_W);
  const walk = pose === "walk";
  const far = walk ? (f ? [5, 15] : [8, 18]) : [6, 17];
  const near = walk ? (f ? [8, 17] : [4, 19]) : [5, 18];
  // 엉덩이 몸
  c.ell(10.4, 12.6, 7.2, 3.3, "b");
  c.re((x, y) => y <= 10, "h");
  // 어깨 혹 (덥수룩)
  c.ell(17, 10.4, 5.2, 5.2, "f");
  c.pts([[14, 6], [16, 5], [18, 5], [13, 8], [20, 6], [15, 7], [17, 7]], "o");
  c.ptsOn([[12, 12], [13, 14], [21, 13], [20, 15], [16, 15]], "o");
  // 꼬리 (가늘고 끝에 술)
  c.pts([[3, 10], [3, 11], [3, 12]], "b");
  c.pts([[2, 13], [3, 13], [2, 14], [3, 14]], "f");
  // 먼 다리
  leg(c, far[0], 14, "s", "v", { under: true, w: 2 });
  leg(c, far[1], 14, "s", "v", { under: true, w: 3 });
  // 머리 · 뿔
  c.stamp(BISON_HEAD, 19, 9);
  c.pts([[20, 8], [21, 8], [21, 7], [22, 7]], "c").set(22, 6, "k");
  if (pose === "blink") c.pts([[22, 10], [23, 10]], "f");
  // 가까운 다리 (앞다리는 털바지)
  leg(c, near[0], 14, "l", "v", { w: 2 });
  if (pose === "pawA") {
    c.rect(near[1], 14, 3, 4, "f");
    c.pts([[near[1] + 1, 18], [near[1] + 2, 18], [near[1] + 3, 18], [near[1] + 3, 19]], "l").set(near[1] + 4, 19, "v");
  } else {
    leg(c, near[1], 14, "l", "v", { w: 3 });
    c.rect(near[1], 14, 3, 3, "f");
    c.set(near[1], 17, "o").set(near[1] + 2, 17, "o");
  }
  return c.art();
}
function withPts(a: Art, list: [number, number][], ch: string, w: number): Art {
  const c = new C(w);
  c.a = a.map((r) => [...r]);
  for (const [x, y] of list) if (!c.on(x, y)) c.set(x, y, ch);
  return c.art();
}
function bisonFront(f: number): Art {
  const c = new C(BISON_W);
  // 뒷다리 · 몸 (넓은 어깨 털)
  c.rect(7, 16, 2, 6, "s").rect(19, 16, 2, 6, "s");
  c.ell(14, 12.6, 7.4, 5, "f");
  c.ptsOn([[8, 9], [10, 8], [18, 8], [20, 9], [9, 12], [19, 12], [12, 8], [16, 8]], "o");
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.rect(9, 15, 3, 7 - l, "l").rect(16, 15, 3, 7 - r, "l");
  c.rect(9, 15, 3, 2, "f").rect(16, 15, 3, 2, "f");
  c.pts([[9, 21 - l], [10, 21 - l], [11, 21 - l], [16, 21 - r], [17, 21 - r], [18, 21 - r]], "v");
  // 어깨 털은 밝게 (머리와 갈리게)
  c.re((x, y, ch) => ch === "f" && (x <= 9 || x >= 18) && y <= 14, "o");
  // 머리 (낮게 · 넓게) · 곱슬 이마 · 뿔 · 수염
  c.ell(14, 11.4, 3.9, 3.8, "f");
  c.pts([[12, 8], [13, 8], [14, 8], [15, 8], [11, 9], [13, 9], [14, 9], [16, 9], [12, 10], [15, 10]], "h");
  c.pts([[10, 9], [9, 9], [17, 9], [18, 9], [8, 8], [19, 8]], "c").pts([[8, 7], [19, 7]], "k");
  c.set(11, 11, "e").set(16, 11, "e").set(11, 10, "q").set(16, 10, "q");
  c.pts([[13, 13], [14, 13], [12, 13], [15, 13]], "l").pts([[13, 13], [14, 13]], "k");
  c.pts([[13, 15], [14, 15], [13, 16], [14, 16], [12, 15], [15, 15]], "f");
  c.up((x, y) => y >= 7 && y <= 16 && x >= 8 && x <= 19 && (y >= 8 ? Math.abs(x - 13.5) <= 4.5 || y <= 9 : true));
  return c.art();
}
function bisonBack(f: number): Art {
  const c = new C(BISON_W);
  // 혹 (탄 사람 뒤로 솟은 털)
  c.ell(14, 8.6, 6.2, 3.8, "f");
  c.pts([[8, 7], [7, 6], [20, 7], [21, 6]], "c");
  c.ptsOn([[11, 6], [14, 5], [17, 6], [10, 8], [18, 8]], "o");
  const l = f ? 1 : 0;
  const r = f ? 0 : 1;
  c.rect(7, 15, 3, 7, "s").rect(18, 15, 3, 7, "s");
  c.rect(7, 15, 3, 2, "f").rect(18, 15, 3, 2, "f");
  // 엉덩이
  c.ell(14, 13.8, 6.2, 3.8, "b");
  c.re((x, y, ch) => y <= 11 && ch === "b", "h");
  c.rect(10, 17, 2, 5 - l, "l").rect(16, 17, 2, 5 - r, "l");
  c.pts([[10, 21 - l], [11, 21 - l], [16, 21 - r], [17, 21 - r]], "v");
  // 꼬리 (가운데, 끝에 술)
  const t = f ? 1 : 0;
  c.pts([[14, 12], [14, 13], [14 + t, 14], [14 + t, 15]], "f");
  c.pts([[13 + t, 16], [14 + t, 16], [15 + t, 16], [14 + t, 17]], "f");
  c.up((x, y) => y >= 11);
  return c.art();
}
const BISON_PUFF: [number, number][] = [[26, 11], [26, 12], [26, 13], [25, 14], [26, 14], [24, 15], [25, 15]];
const BISON_DUST: [number, number][] = [[22, 21], [23, 20], [24, 21], [25, 20], [21, 20], [24, 19], [25, 21]];
const BISON = mountSheet(
  {
    side: [bisonSide(0, "walk"), bisonSide(1, "walk")],
    sideOver: pick(bisonSide(0, "walk"), (x, y) => x >= 18 && y <= 14),
    front: [bisonFront(0), bisonFront(1)],
    back: [bisonBack(0), bisonBack(1)],
    rest: [bisonSide(0, "stand"), bisonSide(0, "blink"), bisonSide(0, "pawA"), withPts(withPts(bisonSide(0, "pawB"), BISON_PUFF, "p", BISON_W), BISON_DUST, "u", BISON_W)],
  },
  BISON_PAL,
  0x1e140c,
  "pu",
);

export const DEFS: MountDef[] = [
  {
    id: "tr_tiger",
    map: "camp",
    kind: "ride",
    name: "백두산 호랑이",
    desc: "이마에 王 무늬를 새긴 백두산 호랑이예요. 등에 타면 산길을 성큼성큼 달리고, 쉴 때는 크게 하품해요. (타고 다닐 수 있어요)",
    price: 60000,
    speed: 1.35,
    seat: 9,
    shift: 3,
    glide: false,
    fps: 7,
    idleFps: 1.5,
    far: 1.7,
    pose: { idle: [10, 10, 10, 11], act: [12, 13, 13, 12, 10], actMs: 320, every: 8000 },
    look: "주황 바탕 검은 줄무늬 · 흰 볼 털 · 이마 王 · 굵은 고리 꼬리",
    flagship: true,
    ...TIGER,
  },
  {
    id: "tr_bear",
    map: "camp",
    kind: "ride",
    name: "반달곰",
    desc: "가슴에 하얀 반달 무늬를 단 반달곰이에요. 등이 넓어 든든하고, 쉴 때는 뒷발로 서서 앞발을 흔들어요. (타고 다닐 수 있어요)",
    price: 30000,
    speed: 1.25,
    seat: 9,
    shift: 2,
    glide: false,
    fps: 6,
    idleFps: 1.5,
    far: 1.7,
    pose: { idle: [10, 10, 10, 11], act: [12, 13, 12, 13, 12], actMs: 300, every: 8000 },
    look: "검은 털 · 가슴 흰 반달 · 갈색 주둥이 · 둥근 귀",
    ...BEAR,
  },
  {
    id: "tr_wolf",
    map: "camp",
    kind: "ride",
    name: "회색늑대",
    desc: "은회색 털에 호박색 눈을 가진 회색늑대예요. 날렵하게 숲길을 달리고, 쉴 때는 고개를 들어 아우~ 하고 울어요. (타고 다닐 수 있어요)",
    price: 35000,
    speed: 1.3,
    seat: 9,
    shift: 3,
    glide: false,
    fps: 8,
    idleFps: 1.5,
    far: 1.7,
    pose: { idle: [10, 10, 10, 11], act: [12, 13, 13, 13, 12], actMs: 420, every: 8500 },
    look: "은회색 · 짙은 등줄 · 흰 배 · 호박색 눈 · 늘어진 풍성한 꼬리",
    ...WOLF,
  },
  {
    id: "tr_elk",
    map: "camp",
    kind: "ride",
    name: "큰뿔 엘크",
    desc: "넓게 갈라진 큰 뿔과 짙은 목갈기를 가진 엘크예요. 긴 다리로 성큼성큼 달리고, 가끔 고개를 들어 길게 울어요. (타고 다닐 수 있어요)",
    price: 40000,
    speed: 1.35,
    seat: 9,
    shift: 4,
    glide: false,
    fps: 7,
    idleFps: 1.5,
    far: 1.7,
    pose: { idle: [10, 10, 10, 11], act: [12, 13, 13, 13, 12], actMs: 380, every: 9000 },
    look: "연한 황갈 몸 · 짙은 밤색 목갈기 · 넓게 갈라진 큰 뿔 · 흰 엉덩이",
    ...ELK,
  },
  {
    id: "tr_eagle",
    map: "camp",
    kind: "ride",
    name: "검독수리",
    desc: "금빛 목덜미를 가진 검독수리예요. 등에 타면 땅 위를 낮게 날아 미끄러지듯 나아가요. (타고 다닐 수 있어요)",
    price: 45000,
    speed: 1.35,
    seat: 9,
    shift: 1,
    glide: true,
    fps: 6,
    idleFps: 1.5,
    far: 1.7,
    pose: { idle: [10, 10, 10, 11], act: [12, 13, 12, 13, 10], actMs: 220, every: 7000 },
    look: "짙은 갈색 깃 · 금빛 목덜미 · 노란 갈고리 부리 · 흰 띠 꼬리 · 발밑 그림자",
    ...EAGLE,
  },
  {
    id: "tr_bison",
    map: "camp",
    kind: "ride",
    name: "산악 들소",
    desc: "어깨에 큰 혹과 덥수룩한 털을 두른 산악 들소예요. 묵직하게 산길을 달리고, 쉴 때는 앞발로 땅을 긁으며 콧김을 뿜어요. (타고 다닐 수 있어요)",
    price: 38000,
    speed: 1.25,
    seat: 10,
    shift: 3,
    glide: false,
    fps: 6,
    idleFps: 1.5,
    far: 1.7,
    pose: { idle: [10, 10, 10, 11], act: [12, 13, 12, 13, 10], actMs: 300, every: 8000 },
    look: "큰 어깨 혹 · 덥수룩한 짙은 갈색 앞털 · 짧은 뿔 · 턱수염",
    ...BISON,
  },
];
