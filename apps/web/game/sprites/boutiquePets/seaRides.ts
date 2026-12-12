// 바닷가 탈것 6종 시안 (mountArt 타는 펫 규칙: 높이 22 · 폭 28 · 14장 · 앞·뒤 대문자 = 덧그림)
import { mountSheet, type Art, type MountDef, type Pal } from "./kit";

// ── 글자 격자 (지도를 도형으로 그린 뒤 Art로) ──
class CG {
  c: string[][];
  constructor(
    readonly w: number,
    readonly h = 22,
  ) {
    this.c = Array.from({ length: h }, () => Array(w).fill("."));
  }
  set(x: number, y: number, ch: string): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.c[y][x] = ch;
  }
  get(x: number, y: number): string {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return ".";
    return this.c[y][x];
  }
  pts(list: readonly (readonly [number, number])[], ch: string): void {
    for (const [x, y] of list) this.set(x, y, ch);
  }
  rect(x: number, y: number, w: number, h: number, ch: string): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, ch);
  }
  ell(cx: number, cy: number, rx: number, ry: number, ch: string): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, ch);
      }
  }
  /** 다각형 채우기 (픽셀 가운데가 안에 들면) */
  poly(p: readonly (readonly [number, number])[], ch: string): void {
    const ys = p.map((q) => q[1]);
    const xs = p.map((q) => q[0]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        let inside = false;
        for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
          const [xi, yi] = p[i];
          const [xj, yj] = p[j];
          if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.set(x, y, ch);
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, ch: string): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, ch);
  }
  /** 칠한 칸만 바꾸기 */
  re(test: (x: number, y: number, ch: string) => boolean, ch: string | ((x: number, y: number, ch: string) => string)): void {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const v = this.c[y][x];
        if (v !== "." && test(x, y, v)) this.c[y][x] = typeof ch === "string" ? ch : ch(x, y, v);
      }
  }
  /** 덧그림 표시 (대문자로) */
  up(test: (x: number, y: number, ch: string) => boolean): void {
    this.re(test, (_x, _y, v) => v.toUpperCase());
  }
  /** 좌우 대칭으로 왼쪽 반을 오른쪽에 (가운데 = w/2) */
  mirrorLeft(): void {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w / 2; x++) this.c[y][this.w - 1 - x] = this.c[y][x];
  }
  art(): Art {
    return this.c.map((r) => r.join(""));
  }
}

const W = 28;
const REST_POSE = { idle: [10, 10, 10, 11] as const, act: [12, 13, 12, 13, 12] as const };

// 물결 고리 (발밑, 테 없이 반투명 — 월척 잉어 물결과 같은 색)
const WATER: Pal = { x: [0x8ad0f4, 170], y: [0x4a90c0, 70], z: [0xbfe8fa, 170], q: [0xffffff, 220] };
function water(g: CG, f: number, cx = 14, rx = 11.5): void {
  g.ell(cx, 19.6, rx, 2, "x");
  g.ell(cx, 19.6, rx - 2, 1.2, "y");
  g.ell(cx, 19.8, rx - 5.5, 0.7, "z");
  for (const [x, y] of f ? [[cx - 9, 19], [cx + 7, 20], [cx - 1, 21]] : [[cx - 7, 20], [cx + 5, 19], [cx - 3, 21]]) g.set(x, y, "q");
}

// ════════════ 1 산호 정원 바다거북 (대표) ════════════
const TURTLE_PAL: Pal = {
  s: 0x3a86a6, a: 0x6cb8d0, b: 0x24587a, r: 0x8fd4e0,
  k: 0x58b88e, l: 0x8edcb0, m: 0x3a8a6a, n: 0xd8f4d8,
  c: 0xf4e6b4, d: 0xdcc68a,
  e: 0x1a1418, w: 0xffffff, h: 0xf6a0b0, t: 0xd8606e,
  q: 0x2f7092, p: 0xf2708e, i: 0xffb0c4, o: 0xf8963a, j: 0xffd27a, v: 0x9868d8, u: 0xcaa6f6, y: 0xfff2dc, z: 0xe8a890, f: 0xffd23a, g: 0x3a7ad0,
};
const TURTLE_LINE = 0x183a48;

type TPose = "walk" | "stand" | "blink" | "yawn" | "yawnWide";
function scales(g: CG, test: (x: number, y: number) => boolean): void {
  // 지느러미 비늘: 드문드문 밝은 점 + 아래 가장자리 밝게
  g.re((x, y, v) => (v === "k" || v === "K") && test(x, y) && (x * 5 + y * 3) % 11 === 0, (_x, _y, v) => (v === "K" ? "N" : "n"));
  g.re((x, y, v) => (v === "k" || v === "K") && test(x, y) && g.get(x, y + 1) === ".", (_x, _y, v) => (v === "K" ? "L" : "l"));
}
function coralGarden(g: CG, dx: number, dy: number, fish: number, side: boolean): void {
  // 뒤쪽 분홍 가지 산호
  g.pts([[4, 10], [4, 9], [4, 8], [5, 8], [4, 7], [3, 7], [3, 6], [5, 7], [6, 6], [4, 6], [4, 5], [6, 5]].map(([x, y]) => [x + dx, y + dy] as const), "p");
  g.pts([[3, 5], [4, 4], [6, 4], [5, 6]].map(([x, y]) => [x + dx, y + dy] as const), "i");
  // 보라 말미잘
  g.pts([[7, 8], [8, 8], [9, 8], [7, 7], [9, 7]].map(([x, y]) => [x + dx, y + dy] as const), "v");
  g.pts([[6, 7], [8, 6], [10, 7], [8, 7]].map(([x, y]) => [x + dx, y + dy] as const), "u");
  // 앞쪽 주황 부채 산호
  const fx = side ? 20 : 21;
  g.ell(fx + dx, 6.8 + dy, 1.9, 2.4, "o");
  g.pts([[fx + dx, 5 + dy], [fx - 1 + dx, 6 + dy], [fx + 1 + dx, 7 + dy], [fx + dx, 8 + dy]], "j");
  g.set(fx + dx, 9 + dy, "o");
  // 조개
  g.pts([[16 + dx, 8 + dy], [17 + dx, 8 + dy], [16 + dx, 7 + dy]], "y");
  g.set(17 + dx, 7 + dy, "z");
  // 산호 사이 빼꼼 물고기
  if (fish) {
    const x = fx + 1 + dx + (fish > 1 ? 1 : 0);
    g.pts([[x, 6 + dy], [x + 1, 6 + dy], [x, 7 + dy]], "f");
    g.set(x + 1, 7 + dy, "g");
    if (fish > 1) g.set(x + 2, 6 + dy, "f");
  }
}
function plates(g: CG, top: number, mid: number, bot: number, vx: readonly number[], cx: readonly number[]): void {
  // 벽돌처럼 엇갈린 육각 판: 위 줄 판 경계 vx, 아래 줄 판 경계 cx, 가운데 가로 경계 mid, 테두리 bot부터
  g.re((x, y, v) => v === "s" && y >= bot, (x) => (x % 3 === 0 ? "b" : "r"));
  g.re((x, y, v) => v === "s" && y === mid, "b");
  g.re((x, y, v) => v === "s" && y >= mid + 3 && y < bot, "q");
  g.re((x, y, v) => v === "s" && y < mid && y > top && vx.includes(x), "b");
  g.re((x, y, v) => v === "s" && y > mid && y < bot && cx.includes(x), "b");
  // 판마다 왼쪽 위에 밝은 빛 두 칸
  const lit = (x0: number, x1: number, y: number) => {
    for (const x of [x0 + 1, x0 + 2]) if (x < x1 && g.get(x, y) === "s") g.set(x, y, "a");
  };
  const edges = (xs: readonly number[]) => [0, ...xs, g.w];
  const vv = edges(vx);
  for (let i = 0; i + 1 < vv.length; i++) lit(vv[i], vv[i + 1], top + 2);
  const cc = edges(cx);
  for (let i = 0; i + 1 < cc.length; i++) lit(cc[i], cc[i + 1], mid + 1);
  // 맨 윗줄 빛
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
}
function turtleShellSide(g: CG): void {
  g.ell(12.5, 16, 8.2, 2.6, "c");
  g.re((_x, y) => y >= 18, "d");
  g.ell(12.5, 12.4, 9.6, 6, "s");
  plates(g, 6, 11, 16, [10, 15], [7, 12, 17]);
}
function flipper(g: CG, p: readonly (readonly [number, number])[], ch: string): void {
  g.poly(p, ch);
}
function turtleSide(f: number, pose: TPose): Art {
  const g = new CG(W);
  const walk = pose === "walk";
  const fwd = walk ? f === 0 : null;
  // 먼 쪽 지느러미 (어둡게)
  flipper(g, fwd === null ? [[15, 16], [18, 16], [18, 21], [15, 21]] : fwd ? [[15, 16], [18, 16], [15, 21], [13, 21]] : [[16, 15], [18, 15], [21, 20], [19, 21]], "m");
  flipper(g, fwd === null ? [[7, 16], [10, 16], [10, 21], [8, 21]] : fwd ? [[7, 16], [10, 16], [11, 21], [9, 21]] : [[6, 16], [9, 16], [5, 21], [4, 21]], "m");
  // 꼬리
  g.pts([[3, 16], [2, 17]], "k");
  // 목·머리
  const yawn = pose === "yawn" || pose === "yawnWide";
  const hy = yawn ? -1 : 0;
  g.ell(20.5, 14.6 + hy * 0.5, 2.2, 1.8, "k");
  g.ell(22.9, 12.6 + hy, 3, 2.7, "k");
  g.re((x, y, v) => v === "k" && x >= 20 && y <= 10 + hy, "l");
  g.pts([[21, 10 + hy], [23, 10 + hy]], "n");
  if (pose === "blink" || pose === "yawnWide") g.pts([[23, 13 + hy], [24, 12 + hy]], "e");
  else {
    g.pts([[23, 12 + hy], [24, 12 + hy], [23, 13 + hy], [24, 13 + hy]], "e");
    g.set(23, 12 + hy, "w");
  }
  g.set(22, 14 + hy, "h");
  if (yawn) {
    g.pts([[25, 14 + hy], [24, 14 + hy]], "t");
    if (pose === "yawnWide") g.pts([[25, 15 + hy], [24, 15 + hy], [23, 15 + hy]], "t");
  } else g.pts([[25, 14], [24, 14]], "m");
  // 등껍질 + 정원
  turtleShellSide(g);
  coralGarden(g, 0, 0, pose === "yawn" ? 1 : pose === "yawnWide" ? 2 : 0, true);
  // 가까운 지느러미 (발걸음)
  flipper(g, fwd === null ? [[17, 15], [21, 15], [22, 21], [19, 21]] : fwd ? [[17, 15], [21, 15], [24, 20], [22, 21], [20, 19]] : [[17, 15], [21, 16], [18, 21], [15, 21]], "k");
  flipper(g, fwd === null ? [[5, 16], [8, 16], [7, 21], [4, 21]] : fwd ? [[5, 15], [8, 16], [4, 21], [2, 21]] : [[6, 16], [9, 16], [9, 21], [6, 21]], "k");
  scales(g, (_x, y) => y >= 15);
  return g.art();
}
function turtleShellFront(g: CG): void {
  g.ell(14, 11.4, 11, 6.2, "s");
  plates(g, 5, 10, 15, [9, 18], [6, 11, 16, 21]);
}
function turtleFront(f: number): Art {
  const g = new CG(W);
  // 뒷지느러미 (뒤로 살짝 보임)
  g.poly([[7, 18], [9, 18], [9, 21], [6, 21]], "m");
  g.poly([[19, 18], [21, 18], [22, 21], [19, 21]], "m");
  turtleShellFront(g);
  coralGarden(g, 0, -1, 0, false);
  // 앞지느러미 (양옆으로, 번갈아)
  const L = f === 0 ? [[8, 15], [11, 16], [6, 21], [2, 20]] : [[8, 14], [11, 15], [5, 18], [2, 17]];
  const R = f === 1 ? [[19, 15], [16, 16], [21, 21], [25, 20]] : [[19, 14], [16, 15], [22, 18], [25, 17]];
  g.poly(L as [number, number][], "k");
  g.poly(R as [number, number][], "k");
  // 배딱지
  g.ell(14, 17.5, 5.5, 2.6, "c");
  g.re((_x, y, v) => v === "c" && y >= 19, "d");
  // 목·머리 (덧그림)
  g.rect(12, 16, 4, 2, "k");
  g.ell(14, 13.6, 4.2, 3.3, "k");
  g.re((x, y, v) => v === "k" && y <= 11, "l");
  g.pts([[11, 13], [12, 13], [11, 14], [12, 14], [15, 13], [16, 13], [15, 14], [16, 14]], "e");
  g.pts([[11, 13], [15, 13]], "w");
  g.pts([[10, 15], [17, 15]], "h");
  g.pts([[13, 16], [14, 16]], "m");
  g.pts([[13, 11], [14, 11]], "n");
  scales(g, (_x, y) => y >= 15);
  g.up((x, y, v) => y >= 10 && x >= 9 && x <= 18 && "klmnewh".includes(v) && y <= 18);
  return g.art();
}
function turtleBack(f: number): Art {
  const g = new CG(W);
  turtleShellFront(g);
  g.re((x, y, v) => v === "a" && y >= 11, "s");
  coralGarden(g, 0, -1, 0, false);
  // 앞지느러미 (뒤에서 끝만)
  g.poly(f === 0 ? [[4, 12], [6, 12], [3, 16], [2, 15]] : [[4, 13], [6, 13], [3, 18], [2, 17]], "m");
  g.poly(f === 1 ? [[23, 12], [21, 12], [24, 16], [25, 15]] : [[23, 13], [21, 13], [24, 18], [25, 17]], "m");
  // 뒷지느러미·꼬리 (덧그림)
  g.ell(14, 17, 4.6, 1.4, "d");
  g.poly(f === 0 ? [[8, 16], [11, 17], [9, 21], [5, 21]] : [[8, 16], [11, 17], [8, 20], [5, 19]], "k");
  g.poly(f === 1 ? [[19, 16], [16, 17], [18, 21], [22, 21]] : [[19, 16], [16, 17], [19, 20], [22, 19]], "k");
  g.pts([[13, 18], [14, 18], [13, 19], [14, 19], [14, 20]], "k");
  scales(g, (_x, y) => y >= 16);
  g.up((_x, y, v) => y >= 16 && "kncdlm".includes(v));
  return g.art();
}
const turtleSheet = mountSheet(
  {
    side: [turtleSide(0, "walk"), turtleSide(1, "walk")],
    front: [turtleFront(0), turtleFront(1)],
    back: [turtleBack(0), turtleBack(1)],
    rest: [turtleSide(0, "stand"), turtleSide(0, "blink"), turtleSide(0, "yawn"), turtleSide(0, "yawnWide")],
  },
  TURTLE_PAL,
  TURTLE_LINE,
);


// ════════════ 2 물결 돌고래 / 6 범고래 (물결 위를 미끄러진다 — 몸은 그대로, 꼬리·물결만) ════════════
const DOL_PAL: Pal = {
  s: 0x6a9cc4, a: 0x9ccae8, b: 0x46749c, c: 0xf4f8fb, d: 0xd2e2ee, e: 0x1a1a24, w: 0xffffff, h: 0xf6a8b8, m: 0x34587a,
  ...WATER,
};
const DOL_LINE = 0x24405e;
type DPose = "walk" | "stand" | "blink" | "splash1" | "splash2";
function dolphinSideFull(f: number, pose: DPose): CG {
  const g = new CG(W);
  const tailUp = pose === "walk" ? f === 0 : pose === "splash1" ? true : pose === "splash2" ? false : true;
  const ty = pose === "splash1" ? 7 : pose === "splash2" ? 9 : tailUp ? 11 : 14;
  // 등지느러미 (탄 사람 뒤)
  g.poly([[5, 12], [9, 12], [6, 8], [3, 6]], "s");
  g.pts([[4, 7], [5, 8]], "a");
  // 꼬리자루 → 꼬리
  g.poly([[6, 13], [6, 18], [4, ty + 3], [3, ty + 1]], "s");
  g.pts([[2, ty], [3, ty], [2, ty + 1], [2, ty + 2], [3, ty + 3], [2, ty + 3]], "b");
  // 몸
  g.ell(13.5, 14.6, 10, 4.2, "s");
  g.ell(21, 14, 3.8, 3.3, "s");
  g.pts([[24, 15], [25, 15], [24, 16], [25, 16]], "s");
  // 배 (아래 흰색)
  g.re((x, y, v) => v === "s" && y >= 16 && x >= 6 && x <= 23 && !(y === 16 && x < 10), "c");
  g.re((x, y, v) => v === "c" && y >= 18, "d");
  g.pts([[24, 16], [25, 16]], "c");
  // 등 빛
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === "." && x >= 9, "a");
  // 눈·입·볼
  if (pose === "blink") g.pts([[21, 14], [22, 14]], "e");
  else {
    g.pts([[21, 13], [22, 13], [21, 14], [22, 14]], "e");
    g.set(21, 13, "w");
  }
  g.pts([[22, 16], [23, 16], [24, 17]], "m");
  g.set(20, 16, "h");
  // 가슴지느러미
  g.pts([[14, 17], [15, 18], [16, 18], [14, 18], [17, 19]], "b");
  water(g, f, 13.5, 12);
  // 옆구리 물보라
  g.pts(f ? [[4, 17], [9, 18], [19, 18]] : [[6, 18], [11, 17], [18, 19]], "q");
  if (pose === "splash1" || pose === "splash2") {
    const sp = pose === "splash1" ? [[2, 5], [4, 4], [1, 7]] : [[2, 3], [5, 3], [3, 6], [6, 5]];
    for (const [x, y] of sp) g.set(Math.max(2, x), Math.max(2, y), "q");
  }
  return g;
}
function dolphinSide(f: number, pose: DPose): Art {
  return dolphinSideFull(f, pose).art();
}
/** 옆 덧그림: 가까운 옆구리·가슴지느러미 (탄 사람 다리 앞 — 등에 걸터앉은 깊이) */
function dolphinSideOver(): Art {
  const g = dolphinSideFull(0, "stand");
  g.re((x, y, v) => !(x >= 3 && x <= 19 && y >= 12 && y <= 18 && "sacdb".includes(v)), ".");
  return g.art();
}
function dolphinFront(f: number): Art {
  const g = new CG(W);
  // 등 (탄 사람 아래, 넓게)
  g.ell(14, 14.2, 8.2, 4.4, "s");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
  // 가슴지느러미 (양옆으로 삐죽)
  g.poly(f ? [[8, 15], [8, 17], [4, 19], [3, 18]] : [[8, 15], [8, 17], [4, 17], [3, 16]], "b");
  g.poly(f ? [[19, 15], [19, 17], [24, 17], [25, 16]] : [[19, 15], [19, 17], [24, 19], [25, 18]], "b");
  // 머리 (덧그림)
  g.ell(14, 14.8, 5, 3.5, "s");
  g.re((x, y, v) => v === "s" && y <= 12 && x >= 10 && x <= 17, "a");
  g.rect(11, 17, 6, 2, "c");
  g.re((x, y, v) => v === "s" && y >= 17, "c");
  g.pts([[10, 14], [11, 14], [10, 15], [11, 15], [16, 14], [17, 14], [16, 15], [17, 15]], "e");
  g.pts([[10, 14], [16, 14]], "w");
  g.pts([[9, 16], [18, 16]], "h");
  g.pts([[11, 17], [12, 18], [13, 18], [14, 18], [15, 18], [16, 17]], "m");
  g.up((x, y, v) => y >= 11 && x >= 9 && x <= 18 && "sacewhm".includes(v));
  water(g, f);
  return g.art();
}
function dolphinBack(f: number): Art {
  const g = new CG(W);
  // 가슴지느러미 · 등 (넓게, 가운데 밝은 줄)
  g.poly([[8, 15], [8, 17], [4, 18], [3, 17]], "b");
  g.poly([[19, 15], [19, 17], [24, 18], [25, 17]], "b");
  g.ell(14, 14.2, 7.6, 4.4, "s");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
  g.re((x, y, v) => v === "s" && (x === 13 || x === 14) && y >= 11 && y <= 15, "a");
  // 등지느러미 (덧그림, 뒤로 젖힌 낫 모양)
  g.poly([[12, 13], [16, 13], [15, 9], [13, 6], [12, 8]], "s");
  g.pts([[12, 9], [12, 10], [13, 8]], "a");
  // 꼬리자루 + 가로로 펼친 꼬리지느러미 (덧그림)
  g.rect(12, 15, 4, 2, "s");
  const up = f === 0;
  const fy = 18;
  g.poly([[12, fy - 1], [16, fy - 1], [21, fy - 1], [24, up ? fy - 2 : fy], [23, fy + 1], [16, fy + 1], [14, fy], [12, fy + 1], [5, fy + 1], [4, up ? fy - 2 : fy], [7, fy - 1]], "s");
  g.re((x, y, v) => v === "s" && y === fy + 1, "b");
  g.pts([[8, fy - 1], [9, fy - 1], [18, fy - 1], [19, fy - 1]], "a");
  g.up((x, y, v) => ((y >= 6 && y <= 13 && x >= 12 && x <= 16) || (y >= 15 && x >= 4 && x <= 24 && y <= fy + 1)) && "sab".includes(v));
  water(g, f);
  return g.art();
}
const dolphinSheet = mountSheet(
  {
    side: [dolphinSide(0, "walk"), dolphinSide(1, "walk")],
    front: [dolphinFront(0), dolphinFront(1)],
    back: [dolphinBack(0), dolphinBack(1)],
    rest: [dolphinSide(0, "stand"), dolphinSide(0, "blink"), dolphinSide(0, "splash1"), dolphinSide(1, "splash2")],
    sideOver: dolphinSideOver(),
  },
  DOL_PAL,
  DOL_LINE,
  "xyzq",
);

const ORCA_PAL: Pal = {
  s: 0x22242e, a: 0x3e4252, l: 0x5e7090, b: 0x14151c, c: 0xf6f8fa, d: 0xd4dbe4, g: 0xa8b0be, e: 0x0a0a10, w: 0xffffff, h: 0xf6a8b8, m: 0x4a4e5e,
  ...WATER,
  p: [0xd8f4ff, 200], o: [0xffffff, 230],
};
const ORCA_LINE = 0x0e0f16;
type OPose = "walk" | "stand" | "blink" | "spout1" | "spout2";
function orcaSideFull(f: number, pose: OPose): CG {
  const g = new CG(W);
  const ty = pose === "walk" ? (f ? 13 : 10) : 11;
  // 큰 등지느러미 (탄 사람 뒤)
  g.poly([[3, 11], [8, 11], [6, 7], [4, 3], [3, 4]], "s");
  g.pts([[4, 5], [4, 6], [5, 7]], "a");
  // 꼬리
  g.poly([[7, 11], [7, 17], [4, ty + 2], [3, ty]], "s");
  g.pts([[2, ty - 1], [3, ty - 1], [2, ty], [2, ty + 1], [3, ty + 2], [2, ty + 2]], "b");
  // 몸 (둥근 머리)
  g.ell(13.5, 14, 10, 4.2, "s");
  g.ell(21, 14, 4, 3.6, "s");
  // 흰 배 · 옆구리 흰 무늬 · 회색 안장 무늬
  g.re((x, y, v) => v === "s" && y >= 16 && x >= 13, "c");
  g.re((x, y, v) => v === "s" && y >= 17 && x >= 9, "c");
  g.pts([[9, 16], [10, 16], [10, 15], [11, 15], [12, 16], [11, 16]], "c");
  g.re((x, y, v) => v === "c" && y >= 18, "d");
  g.pts([[9, 10], [10, 10], [11, 10], [12, 10]], "g");
  // 눈 위 흰 무늬
  g.pts([[19, 12], [20, 12], [21, 12], [20, 11]], "c");
  // 등 빛
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === "." && x >= 12, "a");
  if (pose === "blink") g.pts([[22, 14]], "m");
  else g.pts([[22, 14]], "e");
  g.pts([[22, 16], [23, 16], [24, 15]], "m");
  g.set(21, 15, "h");
  // 가슴지느러미 (검정 노)
  g.pts([[14, 17], [15, 18], [16, 18], [14, 18], [17, 19], [15, 19]], "s");
  water(g, f, 13.5, 12);
  g.pts(f ? [[4, 17], [10, 18], [19, 18]] : [[6, 18], [12, 17], [18, 19]], "q");
  // 숨구멍 물뿜기
  if (pose === "spout1") g.pts([[19, 9], [19, 8], [18, 7], [20, 7], [19, 6]], "p");
  if (pose === "spout2") {
    g.pts([[19, 9], [19, 8], [19, 7], [19, 6], [18, 5], [20, 5], [17, 4], [21, 4], [16, 5], [22, 5], [19, 4]], "p");
    g.pts([[17, 3], [21, 3], [15, 4], [23, 4]], "o");
  }
  return g;
}
function orcaSide(f: number, pose: OPose): Art {
  return orcaSideFull(f, pose).art();
}
/** 옆 덧그림: 가까운 옆구리·흰 옆무늬·가슴지느러미 (탄 사람 다리 앞) */
function orcaSideOver(): Art {
  const g = orcaSideFull(0, "stand");
  g.re((x, y, v) => !(x >= 3 && x <= 19 && y >= 11 && y <= 19 && "sacdg".includes(v)), ".");
  return g.art();
}
function orcaFront(f: number): Art {
  const g = new CG(W);
  g.ell(14, 14.4, 8.8, 5, "s");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === "." && y > 8, "l");
  g.poly(f ? [[8, 16], [8, 18], [4, 20], [3, 19]] : [[8, 16], [8, 18], [4, 18], [3, 17]], "s");
  g.poly(f ? [[19, 16], [19, 18], [24, 18], [25, 17]] : [[19, 16], [19, 18], [24, 20], [25, 19]], "s");
  // 머리 (덧그림): 윤기 나는 검은 머리 · 눈 위 큰 흰 무늬 · 흰 턱
  g.ell(14, 14.8, 5.4, 3.8, "s");
  g.re((x, y, v) => v === "s" && y <= 12 && x >= 10 && x <= 17 && g.get(x, y - 1) === ".", "l");
  g.pts([[11, 12], [12, 12], [16, 12]], "l");
  g.re((x, y, v) => v === "s" && y >= 17 && x >= 10 && x <= 17, "c");
  g.pts([[9, 13], [10, 13], [10, 12], [11, 13], [16, 13], [17, 12], [17, 13], [18, 13]], "c");
  g.pts([[10, 15], [17, 15]], "e");
  g.pts([[9, 16], [18, 16]], "h");
  g.pts([[11, 17], [12, 18], [13, 18], [14, 18], [15, 18], [16, 17]], "m");
  g.up((x, y, v) => y >= 11 && x >= 8 && x <= 19 && "slacehm".includes(v));
  water(g, f);
  return g.art();
}
function orcaBack(f: number): Art {
  const g = new CG(W);
  g.poly([[8, 15], [9, 17], [4, 18], [3, 17]], "s");
  g.poly([[20, 15], [19, 17], [24, 18], [25, 17]], "s");
  g.ell(14, 14.2, 7.4, 4.6, "s");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "l");
  g.pts([[9, 12], [10, 12], [17, 12], [18, 12], [9, 13], [18, 13]], "g");
  // 등지느러미 · 꼬리자루 · 넓은 꼬리 (덧그림)
  g.poly([[13, 12], [15, 12], [15, 7], [14, 5], [13, 6]], "s");
  g.set(13, 8, "a");
  g.rect(12, 15, 4, 2, "s");
  const fy = f ? 18 : 17;
  g.poly([[12, fy - 1], [16, fy - 1], [23, fy - (f ? 0 : 1)], [22, fy + 1], [15, fy + 1], [13, fy + 1], [6, fy + 1], [5, fy - (f ? 0 : 1)]], "s");
  g.pts([[8, fy + 1], [9, fy + 1], [10, fy + 1], [18, fy + 1], [19, fy + 1], [20, fy + 1]], "c");
  g.up((x, y, v) => ((y >= 5 && y <= 12 && x >= 13 && x <= 15) || (y >= 15 && x >= 5 && x <= 23)) && "sacg".includes(v));
  water(g, f);
  return g.art();
}
const orcaSheet = mountSheet(
  {
    side: [orcaSide(0, "walk"), orcaSide(1, "walk")],
    front: [orcaFront(0), orcaFront(1)],
    back: [orcaBack(0), orcaBack(1)],
    rest: [orcaSide(0, "stand"), orcaSide(0, "blink"), orcaSide(0, "spout1"), orcaSide(1, "spout2")],
    sideOver: orcaSideOver(),
  },
  ORCA_PAL,
  ORCA_LINE,
  "xyzqpo",
);

// ════════════ 3 별무늬 만타가오리 (낮게 난다 — 맨 아래 그림자) ════════════
const MANTA_PAL: Pal = {
  s: 0x2c3c7c, a: 0x4a64a8, b: 0x1c2654, c: 0xf2f4fa, d: 0xc4cce4, k: 0xffffff, e: 0x0e1020, m: 0x5a6aa8,
  x: [0x10202a, 70], q: [0xfff8d0, 240],
};
const MANTA_LINE = 0x141a3a;
type MPose = "walk" | "stand" | "blink" | "tw1" | "tw2";
function mantaSide(f: number, pose: MPose): Art {
  // 오른쪽 앞에서 본 3/4: 날개를 양옆으로 펼치고 머리(오른쪽)·꼬리(왼쪽 뒤로)
  const g = new CG(W);
  const up = pose === "walk" ? f === 0 : pose === "tw1";
  const down = pose === "walk" ? f === 1 : pose === "tw2";
  const tipL = up ? 7 : down ? 13 : 10;
  const tipR = up ? 8 : down ? 13 : 11;
  g.ell(14, 20.6, 9.5, 1.2, "x");
  // 꼬리 채찍 (몸 뒤로 왼쪽 위)
  g.line(11, 11, 4, 8, "b");
  g.set(3, 8, "b");
  // 먼 날개 (왼쪽, 길게) · 가까운 날개 (오른쪽, 짧게)
  g.poly([[13, 10], [13, 14], [8, 14], [3, tipL + 1], [3, tipL], [8, 11]], "s");
  g.poly([[16, 10], [16, 14], [21, 14], [24, tipR + 1], [24, tipR], [21, 10.5]], "s");
  g.ell(15, 12.2, 5, 3, "s");
  // 날개 아랫단 흰 배 · 등 빛
  g.re((x, y, v) => v === "s" && y >= 13 && (x < 10 || x > 19) && g.get(x, y + 1) === ".", "c");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
  // 머리 (오른쪽 앞): 머리지느러미 두 뿔 · 입 · 눈
  g.pts([[19, 13], [20, 14], [20, 15], [21, 12], [22, 13], [22, 14]], "s");
  g.pts([[20, 15], [22, 14]], "b");
  g.pts([[19, 14], [21, 14]], "c");
  g.set(20, 13, "b");
  if (pose === "blink") g.set(19, 11, "m");
  else g.set(19, 11, "e");
  // 별 무늬
  g.pts([[13, 11], [16, 10], [11, 13], [15, 13], [6, 11], [22, 11], [17, 12]], "k");
  if (pose === "tw1") g.pts([[13, 11], [6, 11], [22, 11]], "q");
  if (pose === "tw2") g.pts([[16, 10], [11, 13], [17, 12]], "q");
  return g.art();
}
function mantaFrontBack(f: number, back: boolean): Art {
  const g = new CG(W);
  const tip = f === 0 ? 8 : 15;
  g.ell(14, 20.6, 10, 1.2, "x");
  // 날개 (양쪽 끝 펄럭)
  g.poly([[14, 10], [14, 15], [8, 14], [2, tip + 1], [2, tip], [8, 11]], "s");
  g.mirrorLeft();
  g.ell(14, 12, 5.2, 3.5, "s");
  if (!back) {
    // 앞: 날개 앞단 아래로 흰 배, 머리지느러미 두 뿔·넓은 입 (덧그림)
    g.re((x, y, v) => v === "s" && y >= 13 && (x < 10 || x > 17), "c");
    g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
    g.pts([[10, 12], [10, 13], [11, 14], [11, 15], [17, 12], [17, 13], [16, 14], [16, 15]], "s");
    g.pts([[12, 15], [13, 15], [14, 15], [15, 15]], "b");
    g.pts([[12, 14], [15, 14]], "c");
    g.pts([[9, 12], [18, 12]], "e");
    g.pts([[12, 11], [15, 11]], "k");
    g.up((x, y, v) => y >= 12 && y <= 15 && x >= 9 && x <= 18 && "sbcek".includes(v));
  } else {
    g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
    g.pts([[6, tip + 2 > 13 ? 13 : 11], [21, tip + 2 > 13 ? 13 : 11], [10, 12], [17, 12], [12, 14], [15, 14]], "k");
    // 꼬리 채찍 (덧그림)
    g.pts([[13, 15], [14, 15], [14, 16], [14, 17], [13, 18], [13, 19]], "b");
    g.up((x, y, v) => y >= 15 && x >= 13 && x <= 14 && v === "b");
  }
  return g.art();
}
const mantaSheet = mountSheet(
  {
    side: [mantaSide(0, "walk"), mantaSide(1, "walk")],
    front: [mantaFrontBack(0, false), mantaFrontBack(1, false)],
    back: [mantaFrontBack(0, true), mantaFrontBack(1, true)],
    rest: [mantaSide(0, "stand"), mantaSide(0, "blink"), mantaSide(0, "tw1"), mantaSide(0, "tw2")],
  },
  MANTA_PAL,
  MANTA_LINE,
  "xq",
);

// ════════════ 4 바다사자 ════════════
const SL_PAL: Pal = {
  s: 0x9a6a44, a: 0xc8946a, b: 0x6e4628, c: 0xdcb48a, n: 0x2a1a14, e: 0x1a1210, w: 0xfff4e8, h: 0xf6a0a8, k: 0xf8ead0,
  r: 0xe8483c, y: 0xf8d048, u: 0x3a8ad8, o: 0xffffff,
};
const SL_LINE = 0x3a2416;
type SPose = "walk" | "stand" | "blink" | "ball1" | "ball2";
function sealionSideFull(f: number, pose: SPose): CG {
  const g = new CG(W);
  const walk = pose === "walk";
  const bob = 0;
  const ball = pose === "ball1" || pose === "ball2";
  // 먼 쪽 앞지느러미
  g.poly(walk && f === 0 ? [[15, 15], [18, 15], [16, 21], [13, 21]] : [[16, 15], [19, 15], [21, 21], [18, 21]], "b");
  // 뒷지느러미 (뒤로 벌린다)
  g.poly(walk && f === 1 ? [[6, 17], [9, 18], [5, 21], [2, 21]] : [[6, 17], [9, 18], [4, 21], [2, 20]], "b");
  // 몸 (뒤는 낮고 가슴은 높다)
  g.ell(11, 16 + bob, 8.4, 4, "s");
  g.poly([[13, 13 + bob], [19, 7 + bob], [22, 9 + bob], [19, 17 + bob], [14, 18 + bob]], "s");
  // 머리
  const hx = ball ? 21 : 21;
  const hy = (ball ? 5 : 6) + bob;
  g.ell(hx, hy, 3.2, 2.6, "s");
  g.pts([[hx + 3, hy + (ball ? -1 : 1)], [hx + 4, hy + (ball ? -1 : 1)], [hx + 3, hy + (ball ? 0 : 2)]], "s");
  // 가슴·배 밝게 · 등 빛
  g.re((x, y, v) => v === "s" && x >= 17 && y >= 9 + bob && y <= 16 + bob && x - y > 4 - bob, "c");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === "." , "a");
  g.re((x, y, v) => v === "s" && y >= 19 + bob, "b");
  // 얼굴
  const ny = hy + (ball ? -1 : 1);
  g.set(hx + 4, ny, "n");
  g.pts([[hx + 2, ny + 1], [hx + 3, ny + 1]], "k");
  g.set(hx - 2, hy - 1, "b"); // 짧은 귀
  if (pose === "blink") g.set(hx + 1, hy - 1, "b");
  else {
    g.set(hx + 1, hy - 1, "e");
  }
  g.set(hx, hy + 1, "h");
  // 가까운 앞지느러미 (성큼)
  g.poly(walk && f === 0 ? [[17, 14 + bob], [20, 14 + bob], [23, 21], [20, 21]] : walk ? [[17, 14 + bob], [20, 14 + bob], [17, 21], [14, 21]] : [[17, 14], [20, 14], [21, 21], [18, 21]], "s");
  g.re((x, y, v) => v === "s" && y >= 20 && x >= 13, "b");
  g.poly(walk && f === 1 ? [[7, 18], [10, 18], [8, 21], [4, 21]] : [[7, 18], [10, 18], [6, 21], [3, 21]], "s");
  g.re((x, y, v) => v === "s" && y >= 20 && x <= 10, "b");
  // 몸 결 빛
  g.pts([[9, 14 + bob], [10, 14 + bob], [11, 14 + bob]], "a");
  // 비치볼
  if (ball) {
    const bx = pose === "ball1" ? 23 : 24;
    g.ell(bx, 2.8 + 0.4, 1.7, 1.6, "r");
    g.pts([[bx - 1, 2], [bx - 1, 3]], "y");
    g.pts([[bx + 1, 3], [bx + 1, 4]], "u");
    g.set(bx, 2, "o");
  }
  return g;
}
function sealionSide(f: number, pose: SPose): Art {
  return sealionSideFull(f, pose).art();
}
/** 옆 덧그림: 가까운 옆구리·어깨·앞지느러미 윗부분 (탄 사람 다리 앞) */
function sealionSideOver(): Art {
  const g = sealionSideFull(0, "stand");
  g.re((x, y, v) => !(x >= 3 && x <= 20 && y >= 11 && y <= 16 && "sacb".includes(v)), ".");
  return g.art();
}
function sealionFront(f: number): Art {
  const g = new CG(W);
  // 뒷지느러미 끝
  g.poly([[7, 19], [10, 19], [9, 21], [5, 21]], "b");
  g.poly([[20, 19], [17, 19], [18, 21], [22, 21]], "b");
  // 몸 (탄 사람 아래 등)
  g.ell(14, 15, 7.4, 5.4, "s");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
  // 앞지느러미 (번갈아)
  g.poly(f === 0 ? [[9, 15], [11, 16], [9, 21], [6, 21]] : [[9, 15], [11, 16], [8, 20], [5, 19]], "s");
  g.poly(f === 1 ? [[18, 15], [16, 16], [18, 21], [21, 21]] : [[18, 15], [16, 16], [19, 20], [22, 19]], "s");
  g.re((x, y, v) => v === "s" && y >= 20, "b");
  // 머리·가슴 (덧그림)
  g.ell(14, 16.6, 3.6, 3.2, "c");
  g.ell(14, 12.2, 3.8, 3.1, "s");
  g.re((x, y, v) => v === "s" && y >= 9 && y <= 12 && x >= 12 && x <= 15, "a");
  g.pts([[10, 11], [17, 11]], "b");
  g.re((x, y, v) => v === "s" && y <= 10 && x >= 11 && x <= 16, "a");
  g.pts([[12, 12], [15, 12]], "e");
  g.pts([[12, 11], [15, 11]], "w");
  g.ell(14, 14.4, 1.8, 1.1, "k");
  g.pts([[13, 13], [14, 13]], "n");
  g.pts([[11, 14], [16, 14]], "h");
  g.up((x, y, v) => y >= 10 && x >= 10 && x <= 17 && "sacbewknh".includes(v) && y <= 19);
  return g.art();
}
function sealionBack(f: number): Art {
  const g = new CG(W);
  // 앞지느러미 끝 (양옆)
  g.poly(f === 0 ? [[7, 14], [9, 15], [5, 18], [3, 17]] : [[7, 14], [9, 15], [5, 17], [3, 15]], "b");
  g.poly(f === 1 ? [[20, 14], [18, 15], [22, 18], [24, 17]] : [[20, 14], [18, 15], [22, 17], [24, 15]], "b");
  // 몸 · 목 · 뒤통수 (짧은 귀)
  g.ell(14, 15, 7.8, 4.9, "s");
  g.rect(12, 9, 4, 3, "s");
  g.ell(14, 8.4, 2.9, 2.2, "s");
  g.pts([[11, 7], [17, 7]], "b");
  // 등 윤기 (위 테두리 + 가운데 등줄기)
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
  g.re((x, y, v) => v === "s" && x === 14 && y >= 11 && y <= 15, "a");
  g.pts([[9, 12], [10, 11], [18, 11], [19, 12]], "a");
  // 엉덩이 · 꼬리 · 부채꼴 뒷지느러미 (덧그림)
  g.ell(14, 18, 5.6, 2.4, "s");
  g.pts([[13, 17], [14, 17], [15, 17]], "a");
  g.pts([[14, 19], [14, 20]], "b");
  const L = f === 0 ? [[12, 19], [13, 20], [9, 21], [6, 21], [7, 20]] : [[12, 19], [13, 20], [10, 21], [7, 20], [8, 19]];
  const R = f === 1 ? [[16, 19], [15, 20], [19, 21], [22, 21], [21, 20]] : [[16, 19], [15, 20], [18, 21], [21, 20], [20, 19]];
  g.poly(L as [number, number][], "b");
  g.poly(R as [number, number][], "b");
  g.re((x, y, v) => v === "b" && y === 21 && x % 2 === 0, "n");
  g.up((_x, y, v) => y >= 16 && "sabn".includes(v));
  return g.art();
}
const sealionSheet = mountSheet(
  {
    side: [sealionSide(0, "walk"), sealionSide(1, "walk")],
    front: [sealionFront(0), sealionFront(1)],
    back: [sealionBack(0), sealionBack(1)],
    rest: [sealionSide(0, "stand"), sealionSide(0, "blink"), sealionSide(0, "ball1"), sealionSide(0, "ball2")],
    sideOver: sealionSideOver(),
  },
  SL_PAL,
  SL_LINE,
);

// ════════════ 5 거대 해마 (말린 꼬리로 통통 튄다) ════════════
const HM_PAL: Pal = {
  s: 0xf2806a, a: 0xffae8c, b: 0xc4504c, g: 0xf8c858, j: 0xffe8a0, e: 0x2a1418, w: 0xffffff, h: 0xff9ab0, t: 0xd86050, k: 0xe0566a, n: 0xff8a98,
  p: [0x9ad8ff, 190], q: [0xd0b0ff, 190], r: [0xffb8e0, 190],
};
const HM_LINE = 0x5a2430;
type HPose = "walk" | "stand" | "blink" | "act1" | "act2";
// A안 (12/12 운영자 「탈 때 얹힌 느낌」): 더 큰 해마, 목 뒤 오목한 곳에 산호빛 안장(금 테) · 고삐, 옆 덧그림(sideOver)으로 목·안장 자락이 다리 앞에.
// 옆 덧그림은 걸음 두 장 공통이라 몸통·목·안장은 프레임마다 그대로 두고 꼬리·지느러미만 움직인다 (통통 튀는 느낌은 탄 사람 출렁 1px)
const HM_SEAT = 10;
const HM_SHIFT = 5;
function seahorseSideFull(f: number, pose: HPose): CG {
  const g = new CG(W);
  const tight = pose === "walk" ? f === 0 : pose === "act2";
  const fl = pose === "act1" ? -1 : pose === "act2" ? 1 : f ? 1 : 0;
  // 꼬리 (몸 아래에서 앞으로 말려 땅을 짚는다)
  g.poly([[8, 15], [13, 15], [13, 18], [10, 19], [8, 18]], "s");
  if (tight) {
    g.ell(13.4, 19, 2.9, 2.5, "s");
    g.ell(13.9, 19, 1.3, 1.1, ".");
    g.set(14, 19, "a");
  } else {
    g.ell(13.8, 18.8, 3.3, 2.8, "s");
    g.ell(14.4, 18.6, 1.6, 1.3, ".");
    g.pts([[11, 21], [12, 21], [17, 21]], "s");
  }
  // 몸통 (등은 왼쪽 둥글게, 배는 오른쪽으로 불룩)
  g.ell(11.5, 12.2, 5.2, 4.8, "s");
  g.ell(14.6, 12.6, 3.4, 4, "s");
  // 굽은 목 (안장 앞에서 위·앞으로 아치)
  g.poly([[11, 9], [13, 6], [16, 3], [19, 3], [21, 6], [18, 9], [16, 12], [12, 12]], "s");
  // 머리 (앞으로 숙여 주둥이가 오른쪽 아래로)
  g.ell(21.2, 4.8, 2.8, 2.3, "s");
  g.poly([[23, 5], [25, 7], [25, 9], [23, 7]], "s");
  g.pts([[25, 8], [25, 9]], "t");
  // 금빛 배 마디 (배 앞쪽)
  g.re((x, y, v) => v === "s" && y >= 9 && y <= 17 && x >= 14 && x - 14 >= Math.abs(y - 13) * 0.55 - 0.5, (_x, y) => (y % 2 ? "g" : "j"));
  // 등 빛 · 등 가시 마디
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
  g.re((x, y, v) => v === "s" && g.get(x - 1, y) === "." && y % 2 === 0 && y > 8, "b");
  g.pts([[15, 4], [14, 5], [13, 7]], "b"); // 목 갈기 마디
  // 왕관 가시
  g.pts([[20, 2], [21, 2], [22, 2], [19, 3]], "g");
  g.set(21, 2, "j");
  // 눈·볼
  if (pose === "blink") g.pts([[22, 5], [23, 5]], "e");
  else {
    g.pts([[22, 4], [23, 4], [22, 5], [23, 5]], "e");
    g.set(22, 4, "w");
  }
  g.set(21, 6, "h");
  // 등지느러미 (무지갯빛)
  g.pts([[5, 12], [4, 12 + fl], [5, 13], [4, 13 + fl], [3, 13 + fl]], "p");
  g.pts([[5, 14], [4, 14 + fl], [3, 14 + fl]], "q");
  g.pts([[5, 11], [4, 11 + fl], [5, 15]], "r");
  // 안장: 뒤 받침(금) · 앉는 자리(산호빛) · 앞 손잡이(금) · 옆 자락(금 테·징)
  g.pts([[5, 7], [5, 8], [6, 8]], "g");
  g.pts([[7, 8], [8, 8], [9, 8], [10, 8], [11, 8]], "n");
  g.pts([[12, 8], [12, 9]], "g");
  g.pts([[7, 9], [8, 9], [9, 9], [10, 9], [11, 9], [8, 10], [9, 10], [10, 10]], "k");
  g.pts([[7, 10], [11, 10], [8, 11], [9, 11], [10, 11]], "g");
  // 고삐 (입가 → 탄 사람 손)
  g.line(23, 7, 13, 8, "g");
  // 가슴지느러미
  g.pts([[18, 10], [19, 10]], pose === "act1" ? "q" : "r");
  return g;
}
function seahorseSide(f: number, pose: HPose): Art {
  return seahorseSideFull(f, pose).art();
}
/** 옆 덧그림: 안장 옆자락 · 앞 손잡이 · 굽은 목 아랫부분 · 고삐 (탄 사람 다리 앞) */
function seahorseSideOver(): Art {
  const g = seahorseSideFull(0, "stand");
  g.re((x, y, v) => {
    // 가까운 옆구리(몸통 윗부분)·안장 자락·목 아랫부분이 탄 사람 엉덩이·다리 앞에
    const flank = y >= 10 && y <= 13 && x >= 4 && x <= 17 && "sagjbkn".includes(v);
    const saddle = "kgjn".includes(v) && y >= 9 && y <= 11 && x >= 6 && x <= 12;
    const neck = x >= 12 && x <= 18 && y >= 8 && y <= 12 && "sagjb".includes(v);
    const rein = v === "g" && y >= 7 && y <= 8 && x >= 13 && x <= 22;
    return !(flank || saddle || neck || rein);
  }, ".");
  return g.art();
}
function seahorseFront(f: number): Art {
  const g = new CG(W);
  // 몸통 (탄 사람 아래, 크게)
  g.ell(14, 11.6, 6.6, 6.4, "s");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
  // 안장 자락 양옆 (금 테)
  g.pts([[7, 9], [7, 10], [7, 11], [20, 9], [20, 10], [20, 11], [8, 9], [19, 9]], "k");
  g.pts([[7, 12], [8, 12], [19, 12], [20, 12], [7, 8], [20, 8]], "g");
  // 옆지느러미 (무지갯빛, 걸음마다 펄럭)
  const u = f ? -1 : 0;
  g.pts([[5, 12 + u], [5, 13 + u], [4, 13 + u], [22, 12 + u], [22, 13 + u], [23, 13 + u]], "p");
  g.pts([[4, 14 + u], [23, 14 + u], [5, 11 + u], [22, 11 + u]], "q");
  // 말린 꼬리 (아래)
  g.rect(13, 17, 2, 2, "s");
  g.ell(15.5, 19.4, 2.6, 2.1, "s");
  g.set(16, 19, "b");
  g.pts([[13, 19], [13, 20], [13, 21], [14, 21]], "s");
  // 머리 (덧그림, 탄 사람 앞 · 가슴 아래 높이): 왕관 · 큰 두 눈 · 정면으로 내민 긴 주둥이 · 고삐
  g.ell(14, 12.4, 3.6, 2.8, "s");
  g.re((x, y, v) => v === "s" && y <= 10 && x >= 11 && x <= 16, "a");
  g.pts([[12, 9], [13, 8], [14, 8], [15, 9], [13, 9], [14, 9]], "g");
  g.pts([[13, 8], [14, 8]], "j");
  for (let y = 14; y <= 16; y++) g.pts([[13, y], [14, y]], "s");
  g.pts([[13, 14], [14, 14]], "a");
  g.pts([[12, 17], [13, 17], [14, 17], [15, 17]], "t");
  g.pts([[11, 11], [12, 11], [11, 12], [12, 12], [15, 11], [16, 11], [15, 12], [16, 12]], "e");
  g.pts([[11, 11], [15, 11]], "w");
  g.pts([[11, 13], [16, 13]], "h");
  g.pts([[10, 13], [9, 12], [17, 13], [18, 12]], "g");
  g.up((x, y, v) => y >= 8 && y <= 17 && x >= 9 && x <= 18 && "sagjewht".includes(v));
  return g.art();
}
function seahorseBack(f: number): Art {
  const g = new CG(W);
  // 머리 꼭대기·왕관 (탄 사람 너머, 몸 그림)
  g.ell(14, 5, 2.6, 2, "s");
  g.pts([[13, 2], [14, 2], [12, 3], [15, 3], [13, 3], [14, 3]], "g");
  g.ell(14, 11.4, 6.6, 6.2, "s");
  g.re((x, y, v) => v === "s" && g.get(x, y - 1) === ".", "a");
  // 안장 뒤판 (덧그림): 탄 사람 엉덩이를 감싼다
  g.rect(10, 8, 8, 2, "k");
  g.pts([[9, 8], [18, 8], [10, 10], [11, 10], [12, 10], [13, 10], [14, 10], [15, 10], [16, 10], [17, 10]], "g");
  // 등 가시 마디 (가운데 줄) + 무지갯빛 갈기 지느러미 (덧그림)
  for (let y = 11; y <= 16; y++) g.pts([[13, y], [14, y]], y % 2 ? "b" : "a");
  const u = f ? 1 : 0;
  for (let y = 11; y <= 15; y++) {
    const w = 1 + Math.floor((y - 11) * 0.6);
    for (let i = 1; i <= w; i++) {
      g.set(12 - i + 1 - (i > 1 ? 0 : 0), y + (i === w ? u : 0), "pqr"[(y + i) % 3]);
      g.set(15 + i - 1, y + (i === w ? u : 0), "pqr"[(y + i + 1) % 3]);
    }
  }
  // 말린 꼬리 (덧그림)
  g.rect(13, 16, 2, 3, "s");
  g.ell(12.5, 19.2, 2.6, 2.2, "s");
  g.set(12, 19, "b");
  g.pts([[14, 19], [14, 20], [14, 21], [13, 21]], "s");
  g.up((x, y, v) => (y >= 8 && y <= 10 && "kg".includes(v)) || (y >= 11 && x >= 13 && x <= 14 && "ab".includes(v)) || (y >= 16 && "sb".includes(v)));
  return g.art();
}
const seahorseSheet = mountSheet(
  {
    side: [seahorseSide(0, "walk"), seahorseSide(1, "walk")],
    front: [seahorseFront(0), seahorseFront(1)],
    back: [seahorseBack(0), seahorseBack(1)],
    rest: [seahorseSide(0, "stand"), seahorseSide(0, "blink"), seahorseSide(0, "act1"), seahorseSide(0, "act2")],
    sideOver: seahorseSideOver(),
  },
  HM_PAL,
  HM_LINE,
  "pqr",
);

export const DEFS: MountDef[] = [
  {
    id: "mr_turtle",
    map: "sea",
    kind: "ride",
    name: "산호 정원 바다거북",
    desc: "등껍질 위에 산호와 말미잘이 자란 커다란 바다거북이에요. 가끔 산호 사이로 작은 물고기가 빼꼼 얼굴을 내밀어요. (타고 다닐 수 있어요)",
    price: 60000,
    speed: 1.35,
    seat: 8,
    shift: 2,
    glide: false,
    fps: 6,
    idleFps: 1.5,
    far: 1.7,
    pose: { ...REST_POSE, actMs: 420, every: 8000 },
    look: "청록 등껍질 위 분홍 가지 산호·주황 부채 산호·보라 말미잘·조개 정원, 초록 비늘 지느러미로 엉금엉금",
    flagship: true,
    ...turtleSheet,
  },
  {
    id: "mr_dolphin", map: "sea", kind: "ride", name: "물결 돌고래",
    desc: "늘 웃는 얼굴의 돌고래예요. 등에 타면 물결 위를 미끄러지듯 달리고, 쉴 때는 꼬리로 물을 튀겨요. (타고 다닐 수 있어요)",
    price: 38000, speed: 1.3, seat: 12, shift: 3, glide: true, fps: 6, idleFps: 1.5, far: 1.7,
    pose: { ...REST_POSE, actMs: 300, every: 7500 },
    look: "하늘빛 회청 등·흰 배·웃는 입, 발밑 반투명 물결 고리, 꼬리 위아래",
    ...dolphinSheet,
  },
  {
    id: "mr_manta", map: "sea", kind: "ride", name: "별무늬 만타가오리",
    desc: "남색 등에 흰 별무늬가 박힌 만타가오리예요. 땅 위를 낮게 날며 넓은 날개를 천천히 펄럭여요. (타고 다닐 수 있어요)",
    price: 45000, speed: 1.35, seat: 10, shift: 1, glide: true, fps: 5, idleFps: 1.5, far: 1.7,
    pose: { ...REST_POSE, actMs: 380, every: 7000 },
    look: "남색 등 흰 별 점·흰 배, 머리지느러미 두 뿔, 바닥에서 떠 있고 발밑 그림자, 날개 끝 펄럭",
    ...mantaSheet,
  },
  {
    id: "mr_sealion", map: "sea", kind: "ride", name: "바다사자",
    desc: "매끈한 갈색 털의 바다사자예요. 앞지느러미로 성큼성큼 달리고, 쉴 때는 코끝에 비치볼을 올려 균형을 잡아요. (타고 다닐 수 있어요)",
    price: 28000, speed: 1.25, seat: 12, shift: 5, glide: false, fps: 7, idleFps: 1.5, far: 1.7,
    pose: { ...REST_POSE, actMs: 360, every: 8000 },
    look: "매끈한 갈색·밝은 가슴, 짧은 귀·수염 주둥이, 앞지느러미 성큼, 코끝 비치볼",
    ...sealionSheet,
  },
  {
    id: "mr_seahorse", map: "sea", kind: "ride", name: "거대 해마",
    desc: "산호빛 몸에 금빛 배 마디를 한 커다란 해마예요. 목 뒤 안장에 앉아 고삐를 잡으면 말린 꼬리로 통통 튀며 달려요. (타고 다닐 수 있어요)",
    price: 32000, speed: 1.3, seat: HM_SEAT, shift: HM_SHIFT, glide: false, fps: 7, idleFps: 1.5, far: 1.7,
    pose: { ...REST_POSE, actMs: 300, every: 7000 },
    look: "산호색 큰 해마·금빛 배 마디·금 왕관, 긴 주둥이, 목 뒤 산호빛 안장(금 테)·금 고삐, 무지갯빛 등지느러미, 말린 꼬리",
    ...seahorseSheet,
  },
  {
    id: "mr_orca", map: "sea", kind: "ride", name: "범고래",
    desc: "까만 몸에 하얀 무늬가 또렷한 범고래예요. 물결 위를 묵직하게 미끄러지고, 쉴 때는 숨구멍으로 물을 뿜어요. (타고 다닐 수 있어요)",
    price: 42000, speed: 1.3, seat: 11, shift: 3, glide: true, fps: 6, idleFps: 1.5, far: 1.7,
    pose: { ...REST_POSE, actMs: 420, every: 8000 },
    look: "검정·흰 대비(눈 위 흰 무늬·흰 배·옆구리 무늬), 탄 사람 뒤 큰 등지느러미, 발밑 물결, 숨구멍 물뿜기",
    ...orcaSheet,
  },
];
