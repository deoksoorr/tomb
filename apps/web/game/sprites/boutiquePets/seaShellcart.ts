// B안: 해마 조개 마차 (루돌프 썰매처럼 넓은 탈것 — 폭 40, 앞에 작은 해마 둘, 뒤에 가리비 조개 마차, 바퀴 대신 물결 거품)
// 옆 덧그림(sideOver) = 조개 옆판 (탄 사람 다리를 가린다). 앞 덧그림 = 해마 둘 + 조개 앞판, 뒤 덧그림 = 조개 등판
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

const W = 40;
const PAL: Pal = {
  c: 0xfff0e0, p: 0xf8b4c4, r: 0xe08aa0, d: 0xe8cdb8, i: 0xffd8e0, g: 0xf8c858, j: 0xffe8a0,
  s: 0x6cc8d0, a: 0xa8e8ec, b: 0x3a90a0,
  l: 0xb49ae0, m: 0xd8c8f8, n: 0x8070b8,
  e: 0x2a1418, w: 0xffffff, h: 0xff9ab0, t: 0xd86070,
  x: [0xd8f4ff, 210], z: [0x9ad8ff, 160], q: [0xffffff, 235], v: [0xd0b0ff, 190],
};
const LINE = 0x5a3048;
const SEAT = 14;
const SHIFT = 10;

type Col = { s: string; a: string; b: string };
const AQUA: Col = { s: "s", a: "a", b: "b" };
const LILAC: Col = { s: "l", a: "m", b: "n" };

/** 작은 해마 옆모습 (오른쪽을 본다) — 왼쪽 위 (ox, oy), 키 14줄 */
function seahorseSide(g: CG, ox: number, oy: number, c: Col, o: { blink?: boolean; nod?: boolean; tight?: boolean } = {}): void {
  const ny = o.nod ? 1 : 0;
  g.poly([[ox + 2, oy + 8], [ox + 4, oy + 8], [ox + 5, oy + 11], [ox + 3, oy + 11]], c.s);
  g.ell(ox + 5, oy + 12.2, o.tight ? 1.6 : 1.9, 1.6, c.s);
  g.set(ox + 5, oy + 12, o.tight ? c.b : ".");
  g.ell(ox + 3.6, oy + 6.6, 2.3, 2.8, c.s);
  g.poly([[ox + 2, oy + 4 + ny], [ox + 4, oy + 2 + ny], [ox + 6, oy + 3 + ny], [ox + 5, oy + 6]], c.s);
  g.ell(ox + 5.6, oy + 2.2 + ny, 1.9, 1.5, c.s);
  g.poly([[ox + 6, oy + 2 + ny], [ox + 9, oy + 3 + ny], [ox + 9, oy + 4 + ny], [ox + 6, oy + 3 + ny]], c.s);
  g.set(ox + 9, oy + 4 + ny, "t");
  g.re((x, y, v) => v === c.s && x >= ox + 4 && y >= oy + 5 && y <= oy + 9, (_x, y) => (y % 2 ? "g" : "j"));
  g.re((x, y, v) => v === c.s && g.get(x, y - 1) === ".", c.a);
  g.pts([[ox + 4, oy + ny], [ox + 5, oy + ny], [ox + 3, oy + 1 + ny]], "g");
  g.set(ox + 6, oy + 1 + ny, o.blink ? c.b : "e");
  g.set(ox + 5, oy + 3 + ny, "h");
  g.pts([[ox + 1, oy + 6], [ox + 1, oy + 7], [ox, oy + 7]], "v");
}
/** 작은 해마 앞모습 — 가운데 열 cx, 맨 위 oy, 키 14줄 */
function seahorseFrontS(g: CG, cx: number, oy: number, c: Col, o: { blink?: boolean } = {}): void {
  g.ell(cx + 1.5, oy + 12, 1.7, 1.5, c.s);
  g.set(cx + 2, oy + 12, c.b);
  g.ell(cx + 0.5, oy + 7.6, 2.5, 2.8, c.s);
  g.re((x, y, v) => v === c.s && y >= oy + 6 && y <= oy + 9 && x >= cx - 1 && x <= cx + 1, (_x, y) => (y % 2 ? "g" : "j"));
  g.ell(cx + 0.5, oy + 2.8, 2.3, 2, c.s);
  g.re((x, y, v) => v === c.s && g.get(x, y - 1) === ".", c.a);
  g.pts([[cx, oy + 4], [cx, oy + 5]], c.s);
  g.set(cx, oy + 6, "t");
  g.pts([[cx - 1, oy], [cx, oy], [cx + 1, oy], [cx, oy + 1]], "g");
  g.pts([[cx - 1, oy + 2], [cx + 1, oy + 2]], o.blink ? c.b : "e");
  g.pts([[cx - 2, oy + 3], [cx + 2, oy + 3]], "h");
  g.pts([[cx - 3, oy + 7], [cx + 3, oy + 7]], "v");
}
function bubbles(g: CG, f: number, x0: number, x1: number): void {
  for (let x = x0; x <= x1; x++) {
    const k = (x * 7 + f * 3) % 5;
    g.set(x, 21, k < 3 ? "x" : "z");
    if (k === 0) g.set(x, 20, "z");
  }
  for (const [x, y] of f ? [[x0 + 2, 19], [x0 + 8, 20], [x1 - 1, 19]] : [[x0 + 5, 19], [x1 - 4, 20], [x0, 20]]) g.set(x, y, "q");
  g.set(x0 + 3 + f * 4, 18, "x");
}
type Pose = "walk" | "stand" | "blink" | "nod" | "shine";
function merge(g: CG, t: CG): void {
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) if (t.c[y][x] !== ".") g.c[y][x] = t.c[y][x];
}
function shellSide(g: CG): void {
  // 뒤 부채 (위로 솟은 가리비 등판 — 방사형 줄무늬)
  const t = new CG(W);
  t.ell(8, 11.4, 6, 9.4, "c");
  t.re((x) => x >= 12, ".");
  t.re((x, y, v) => v === "c" && Math.round(Math.atan2(y - 17, x - 9) * 5) % 2 === 0, "p");
  t.re((x, y, v) => (v === "c" || v === "p") && t.get(x, y - 1) === ".", "r");
  merge(g, t);
  // 조개 바닥 그릇 · 앞 입술 · 금 경첩
  g.ell(10, 16.2, 7.4, 2.8, "d");
  g.poly([[15, 12], [17, 12], [17, 16], [15, 17]], "c");
  g.set(16, 12, "g");
  // 안쪽 분홍 (탄 사람 자리)
  g.rect(5, 12, 9, 2, "i");
}
function sideFull(f: number, pose: Pose): CG {
  const g = new CG(W);
  const walk = pose === "walk";
  const nod = pose === "nod";
  // 먼 해마 (라일락, 조금 오른쪽 위) · 가까운 해마 (청록)
  const farY = walk ? (f ? 7 : 8) : 8;
  const nearY = walk ? (f ? 8 : 7) : 8;
  seahorseSide(g, 28, farY - 1, LILAC, { blink: pose === "blink", nod, tight: walk && f === 1 });
  // 끄는 줄 (금 — 조개 앞 입술에서 해마 가슴띠로)
  g.line(17, 14, 28, 14, "g");
  seahorseSide(g, 23, nearY, AQUA, { blink: pose === "blink", nod, tight: walk && f === 0 });
  // 가슴띠
  g.pts([[26, nearY + 5], [27, nearY + 5], [28, nearY + 5]], "r");
  shellSide(g);
  // 조개 옆판 (탄 사람 다리 앞)
  sidePanel(g);
  // 고삐 (해마 주둥이 → 탄 사람 손)
  g.line(26, nearY + 3 + (nod ? 1 : 0), 17, 10, "j");
  bubbles(g, f, 3, 17);
  if (pose === "shine") g.pts([[6, 6], [9, 4], [4, 10], [12, 14]], "q");
  return g;
}
function sidePanel(g: CG): void {
  const t = new CG(W);
  t.ell(9.6, 15, 6.8, 3.6, "c");
  t.re((x, y, v) => v === "c" && y < 13, ".");
  t.re((x, y, v) => v === "c" && y >= 13 && x % 2 === 0, "p");
  t.re((x, y, v) => (v === "c" || v === "p") && y >= 17, "d");
  t.re((x, y, v) => (v === "c" || v === "p") && t.get(x, y - 1) === ".", "g");
  t.pts([[9, 15], [10, 15]], "j");
  merge(g, t);
}
function sideOver(): Art {
  const g = new CG(W);
  sidePanel(g);
  g.line(26, 11, 17, 10, "j");
  g.re((x) => x >= 22, ".");
  return g.art();
}
function front(f: number): Art {
  const g = new CG(W);
  // 조개 등판 (탄 사람 뒤 — 부채)
  g.ell(20, 12.6, 10.6, 10, "c");
  g.re((x, y) => y > 17, ".");
  g.re((x, y, v) => v === "c" && Math.round(Math.atan2(y - 18, x - 20) * 6) % 2 === 0, "p");
  g.re((x, y, v) => (v === "c" || v === "p") && g.get(x, y - 1) === ".", "r");
  g.rect(12, 12, 16, 2, "i");
  // 조개 앞판 (덧그림)
  g.ell(20, 16, 9, 2.6, "c");
  g.re((x, y, v) => v === "c" && y >= 15 && x % 2 === 0, "p");
  g.re((x, y, v) => (v === "c" || v === "p") && g.get(x, y - 1) === ".", "g");
  g.re((x, y, v) => (v === "c" || v === "p") && y >= 18, "d");
  // 앞에 해마 둘 (덧그림, 번갈아 통통)
  seahorseFrontS(g, f ? 13 : 14, 8, AQUA);
  seahorseFrontS(g, f ? 25 : 26, 8, LILAC);
  // 고삐 (해마 → 가운데 탄 사람 손)
  g.line(16, 11, 19, 13, "g");
  g.line(24, 11, 21, 13, "g");
  g.up((x, y, v) => (y >= 13 && "cpgdj".includes(v)) || "slmanbegjhtv".includes(v) && y >= 7);
  bubbles(g, f, 11, 29);
  return g.art();
}
function back(f: number): Art {
  const g = new CG(W);
  // 해마 머리 끝 (탄 사람 너머, 조개 양옆으로 빼꼼)
  g.ell(10.5, 7, 2, 1.7, "s");
  g.pts([[10, 5], [11, 5]], "g");
  g.ell(29.5, 7, 2, 1.7, "l");
  g.pts([[29, 5], [30, 5]], "g");
  g.re((x, y, v) => (v === "s" || v === "l") && g.get(x, y - 1) === ".", (_x, _y, v) => (v === "s" ? "a" : "m"));
  // 조개 등판 (덧그림 — 바깥 볼록면, 방사형 줄무늬 · 금 경첩)
  g.ell(20, 15.2, 9.6, 5.8, "c");
  g.re((x, y) => y > 19, ".");
  g.re((x, y, v) => v === "c" && Math.round(Math.atan2(y - 20, x - 20) * 6) % 2 === 0, "p");
  g.re((x, y, v) => (v === "c" || v === "p") && g.get(x, y - 1) === ".", "r");
  g.rect(18, 18, 4, 2, "g");
  g.pts([[19, 18], [20, 18]], "j");
  g.pts([[17, 19], [22, 19]], "g");
  g.up((x, y, v) => y >= 8 && "cprgj".includes(v));
  bubbles(g, f, 12, 28);
  return g.art();
}
const sheet = mountSheet(
  {
    side: [sideFull(0, "walk").art(), sideFull(1, "walk").art()],
    front: [front(0), front(1)],
    back: [back(0), back(1)],
    rest: [sideFull(0, "stand").art(), sideFull(0, "blink").art(), sideFull(0, "nod").art(), sideFull(0, "shine").art()],
    sideOver: sideOver(),
  },
  PAL,
  LINE,
  "xzqv",
);

export const DEFS: MountDef[] = [
  {
    id: "mr_shellcart", map: "sea", kind: "ride", name: "해마 조개 마차",
    desc: "작은 해마 둘이 고삐를 매고 끄는 가리비 조개 마차예요. 조개 안에 앉으면 물결 거품을 타고 통통 달려요. (타고 다닐 수 있어요)",
    price: 32000, speed: 1.3, seat: SEAT, shift: SHIFT, glide: false, fps: 7, idleFps: 1.5, far: 1.9,
    pose: { idle: [10, 10, 10, 11], act: [12, 13, 12, 13, 12], actMs: 320, every: 7000 },
    look: "크림·분홍 가리비 조개 마차(금 테·경첩), 바퀴 대신 물결 거품, 청록·라일락 작은 해마 둘이 금 고삐로 끈다",
    ...sheet,
  },
];
