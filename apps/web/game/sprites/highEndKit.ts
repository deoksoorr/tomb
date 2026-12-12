// 12/12 하이엔드 코디 (바닷가 「마리나 부티크」 · 캠핑장 「트레일 부티크」 — protocol items.ts hs_*·hc_*) 그림 도구.
// 시안(~/Desktop/목요일작업/하이엔드코디_1212/v2_옷/스크립트 kit.ts·wear2.ts·parts.ts)을 그대로 옮겼다 — 붓·줄임(adapt)·잘림 기록은 겨울 출근룩(officeWearGear)과 같은 규칙.
//  ① 붓: 시트 칸(20×28) 밖·가장자리 1px에 닿으면 adapt가 한 단계씩 줄여 다시 그린다 (줄임 단계는 몸·방향·동작 묶음마다 — highEndBeginFrame의 warm이 미리 정한다)
//  ② 옷(wear2): 머리를 다 그린 뒤 부르는 목 자리(neck)에서 얼굴 구멍만 남기고 머리 아랫부분까지 옷 천으로 덮는다 (후드·퍼널·칼라·라펠·크루),
//     몸판은 목 줄부터 밑단까지, 양옆 소매, 발은 신발 색. 옷의 목 자리는 목 꾸미기보다 먼저 그린다 (seasonSetGear seasonGearOf가 옷을 맨 앞으로)
//  ③ 프리미엄(벌마다 한 점): 그 꾸미기가 칠한 칸에 맞닿은 실루엣 외곽선을 밝은 테두리 빛으로 (외곽선 뒤 glow 자리) + 천 광택 점
// 천은 한 색 계열 4톤(빛·바탕·그늘·가장 짙은 선 — gearDye 염색 묶음), 지퍼·단추·밑창·렌즈·금속·안감·테두리 빛은 다른 색 계열이라 염색 밖.
import type { GearM, GearView } from "./avatarGear";
import { Grid, type Color } from "./pixel";
import { bodyTier } from "@tomb/protocol";
import { bigBody, eyes, FIT_X0, FIT_X1, FIT_Y1, halfAt, objectBody, safe, SAFE_TOP, type SsItem } from "./seasonSetKit";

export type V = GearView;
export type FB = string;
export type T = { hi: Color; c: Color; lo: Color; deep: Color };
export { bigBody, objectBody, SAFE_TOP, Grid };
export type { GearM, Color, SsItem };
// 겨울 출근룩 시안 그림 도우미 (게임 raftGear.ts의 붓·줄임 규칙을 그대로 옮겼다 — 저장소로 옮길 때 같은 꼴로 들어간다)


/** 잘림 검사용: 칸 밖이라 버려진 칠 */
export const CLIP = { drops: [] as [number, number][], viol: 0, soft: 0 };
/** 지금 그리는 프레임의 동작 묶음 + 방향 (lib가 프레임마다 정한다) */
export const CTX = { group: "", view: "" };
let BIG = false;
let KING = false;
let TIER = 0;
export const shearAt = (y: number) => (BIG && CTX.group === "act" ? Math.round(Math.max(0, 26 - y) / 8) : 0) + (KING && y >= 18 ? 4 : 0) + TIER;
export const ring = (x: number, y: number) => x <= FIT_X0 + 1 + shearAt(y) || x >= FIT_X1 - 1 - shearAt(y) || y >= FIT_Y1 - 1;
/** 지금 그리는 꾸미기의 줄임 단계 (0 = 원래 크기) */
export let SH = 0;
export const sh = () => SH;
function fit(g: Grid, edge = true): Grid {
  const set = g.set.bind(g);
  return Object.assign(Object.create(g) as Grid, {
    set: (x: number, y: number, c: Color, a?: number) => {
      x |= 0;
      y |= 0;
      if (x >= FIT_X0 && x <= FIT_X1 && y <= FIT_Y1 && y >= SAFE_TOP) {
        if (edge && ring(x, y) && !g.filled(x, y)) {
          CLIP.drops.push([x, y]);
          CLIP.viol++;
          return;
        }
        return set(x, y, c, a);
      }
      CLIP.drops.push([x, y]);
      CLIP.viol++;
    },
  });
}
export const STICKY = new Map<string, number>();
/** 칸 밖·가장자리에 닿으면 처음 상태로 되돌리고 한 단계 줄여 다시 (raftGear adapt와 같다) */
export function adapt<A extends unknown[]>(fn: (...a: A) => void, key = "", opt: { layer?: boolean } = {}): (...a: A) => void {
  return (...a: A) => {
    const body = (a.slice(4).filter((x) => typeof x === "string").pop() as string) ?? "";
    const sk = `${key}|${body}|${a[1]}|${a[4] === "back" || a[4] === "front" ? a[4] : ""}|${CTX.group}`;
    const g = a[0] as Grid;
    const snap = g.px.slice();
    const d0 = CLIP.drops.length;
    BIG = bigBody(a[3] as string);
    // 손 칸 그림은 빈 레이어에 맨 나중에 그려 얹는다 → 왕관 외형 담비털 망토(나중에 퍼지는 몸통 덧그림)와 상관없다
    KING = !opt.layer && a.includes("king");
    TIER = a.some((v) => typeof v === "string" && bodyTier(v) !== null) ? 1 : 0;
    for (let s = STICKY.get(sk) ?? 0; s <= 10; s++) {
      g.px.set(snap);
      CLIP.drops.length = d0;
      const v0 = CLIP.viol;
      SH = s;
      fn(...a);
      if (CLIP.viol === v0) break;
    }
    if (SH > (STICKY.get(sk) ?? 0)) STICKY.set(sk, SH);
    SH = 0;
    BIG = false;
    KING = false;
    TIER = 0;
  };
}
/** 몸 뒤 빈칸에만 (칸 밖 칠은 CLIP에 남긴다) */
export function behindRec(g: Grid, draw: (t: Grid) => void): void {
  const t = new Grid(g.w, g.h);
  draw(fit(t, false));
  for (let y = SAFE_TOP; y <= FIT_Y1; y++)
    for (let x = FIT_X0; x <= FIT_X1; x++) {
      const v = t.get(x, y);
      if (!(v & 255) || g.filled(x, y)) continue;
      if (ring(x, y)) {
        CLIP.drops.push([x, y]);
        CLIP.viol++;
        continue;
      }
      g.set(x, y, v >>> 8, v & 255);
    }
}
export const brush = (g: Grid) => fit(safe(g));
/** 작은 장식용 붓: 칸 끝·가장자리 빈 칸이면 그 한 점만 조용히 뺀다 */
export function soft(g: Grid): Grid {
  const set = g.set.bind(g);
  return Object.assign(Object.create(g) as Grid, {
    set: (x: number, y: number, c: Color, a?: number) => {
      x |= 0;
      y |= 0;
      if (x < FIT_X0 || x > FIT_X1 || y > FIT_Y1 || y < SAFE_TOP || (ring(x, y) && !g.filled(x, y))) {
        CLIP.soft++;
        return;
      }
      set(x, y, c, a);
    },
  });
}
/** 이미 칠한 칸만 (몸·옷 위에만 칠한다 — 몸 밖으로 안 나간다) */
export function onBody(g: Grid): Grid {
  const set = g.set.bind(g);
  return Object.assign(Object.create(g) as Grid, {
    set: (x: number, y: number, c: Color, a?: number) => (g.filled(x | 0, y | 0) ? set(x, y, c, a) : undefined),
  });
}
export const put = (g: Grid, pts: readonly (readonly [number, number])[], c: Color, ox = 0, oy = 0) => {
  for (const [x, y] of pts) g.set(ox + x, oy + y, c);
};
/** 천을 몸에 맞게 펴는 줄: 칸 가장자리 빈 칸은 조용히 건너뛴다 */
export function row(g: Grid, y: number, x0: number, x1: number, col: (x: number, a: number, b: number) => Color | null): void {
  for (let x = Math.max(1, x0); x <= Math.min(18, x1); x++) {
    if (ring(x, y) && !g.filled(x, y)) continue;
    const c = col(x, x0, x1);
    if (c !== null) g.set(x, y, c);
  }
}
/** 문자 그림 찍기 ('.' 투명) */
export function stamp(g: Grid, art: readonly string[], pal: Readonly<Record<string, Color>>, ox: number, oy: number, flip = false): void {
  const w = Math.max(...art.map((r) => r.length));
  art.forEach((r, y) =>
    [...r].forEach((ch, x) => {
      const c = pal[ch];
      if (ch === "." || c === undefined) return;
      g.set(ox + (flip ? w - 1 - x : x), oy + y, c);
    }),
  );
}

// ── 몸통 자리 (raftGear·bungeoGear와 같은 사다리꼴) ──
export type W = { v: V; m: GearM; fb: FB; body: string; sit: number };
export function torsoTB(w: W, long = 0): { top: number; bot: number } {
  const tall = w.fb === "tall";
  const sitDrop = w.sit === 1 ? 3 : w.sit === 2 ? 2 : 0;
  const top = w.body === "suit" ? w.m.neck : (tall ? 13 : 18) + sitDrop;
  const bot = Math.min(26, (w.sit === 1 ? 26 : 24 + (w.sit === 2 ? 1 : 0)) + (w.sit ? 0 : long));
  return { top, bot };
}
export function span(w: W, y: number): [number, number] {
  const { cx } = w.m;
  if (w.body === "suit") {
    const half = w.v === "side" ? 4 : 5;
    return [cx - half, cx + half];
  }
  const tall = w.fb === "tall";
  const sitDrop = w.sit === 1 ? 3 : w.sit === 2 ? 2 : 0;
  const top = (tall ? 13 : 18) + sitDrop;
  const spread = w.sit === 1 ? (tall ? 0.55 : 0.75) : tall ? 0.3 : 0.5;
  const hw = (tall ? 2.5 : 3) + (Math.max(y, top) - top) * spread;
  return [Math.floor(cx - hw), Math.ceil(cx + hw)];
}
export function inBall(w: W, x: number, y: number): boolean {
  const ry = w.sit ? 5.5 : 6;
  return ((x + 0.5 - w.m.cx) / 6.5) ** 2 + ((y + 0.5 - w.m.hy) / ry) ** 2 <= 1;
}
export const bigTop = (w: W) => Math.round(w.m.hy) + (w.fb === "round" ? 2 : 4);
export const neckY = (m: GearM, fb: FB) => (fb === "round" ? Math.round(m.hy) + 2 : fb === "sheet" ? Math.round(m.hy) + 4 : m.neck);
/** 큰 몸(동글이·이불)의 줄마다 [왼, 오른] (이미 칠한 칸 기준) */
export function bigRows(g: Grid, w: W, top: number): Map<number, [number, number]> {
  const L = new Map<number, [number, number]>();
  for (let y = top; y < 27; y++) {
    let l = 99;
    let r = -1;
    for (let x = 1; x <= 18; x++)
      if (g.filled(x, y) && (w.fb === "sheet" || inBall(w, x, y))) {
        l = Math.min(l, x);
        r = Math.max(r, x);
      }
    if (r >= 0) L.set(y, [l, r]);
  }
  return L;
}
// ═══════════════════════ 옷 v2 엔진 (wear2) ═══════════════════════
// 하이엔드 코디 v2 옷 그림 엔진 (게임 소스 아님 — 승인되면 selectGear 꼴로 옮긴다)
// v1 문제: 유령 머리가 칸의 60%라 옷이 몸 아래 4~5줄 색 띠로만 보였다 → v2는
//  ① 머리를 다 그린 뒤 부르는 목 자리(neck)에서 얼굴 구멍만 남기고 머리 아랫부분·옆선까지 옷 천으로 덮는다
//     (후드 = 얼굴을 감싸는 모자, 퍼널 = 턱까지 올라온 두툼한 깃, 칼라·라펠·크루 = 턱 밑 한 줄 + 어깨 비탈)
//  ② 몸판은 목 줄부터 밑단까지 꽉, 양옆에 소매(팔 덩어리 + 소맷단), 발은 신발 색으로
//  ③ 프리미엄은 외곽선 중 그 옷에 닿은 칸을 밝은 테두리 빛으로 (glow 자리 — 외곽선 뒤에 그린다) + 천 광택 두세 점
// 천 4톤(염색 묶음)만 옷 천에, 지퍼·단추·안 셔츠·끈·신발·테두리 빛은 다른 색 계열이라 염색 밖.

export const PLAIN = new Set(["hood", "cat", "bun", "tall", "round", "sheet"]);
const hue = (t: T) => (x: number, a: number, b: number): Color => (x === a ? t.hi : x === b ? t.deep : x === b - 1 ? t.lo : t.c);

// ── 그린 칸 기억 (프리미엄 테두리 빛이 「그 옷에 닿은 외곽선」을 찾는다) ──
const TRACK = new WeakMap<Uint32Array, Map<string, Set<number>>>();
export function track<A extends unknown[]>(id: string, fn: (...a: A) => void): (...a: A) => void {
  return (...a: A) => {
    const g = a[0] as Grid;
    const before = g.px.slice();
    fn(...a);
    let mp = TRACK.get(g.px);
    if (!mp) TRACK.set(g.px, (mp = new Map()));
    let s = mp.get(id);
    if (!s) mp.set(id, (s = new Set()));
    for (let i = 0; i < g.px.length; i++) if (g.px[i] !== before[i] && g.px[i] & 255) s.add(i);
  };
}
/** 프리미엄 테두리 빛: 그 꾸미기가 칠한 칸에 맞닿은 실루엣 외곽선(어두운 칸)을 rim 색으로. 줄마다 두 색을 번갈아 (반짝 결) */
export function rimGlow(id: string, rim: readonly Color[], opt: { yMax?: number; only?: (x: number, y: number) => boolean } = {}) {
  return (g: Grid): void => {
    const s = TRACK.get(g.px)?.get(id);
    if (!s || !s.size) return;
    const W0 = g.w;
    const lum = (v: number) => (((v >>> 24) & 255) * 0.3 + ((v >>> 16) & 255) * 0.59 + ((v >>> 8) & 255) * 0.11) / 255;
    const hit = new Set<number>();
    for (const i of s) {
      if (!(g.px[i] & 255)) continue;
      const x = i % W0, y = (i / W0) | 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
        const qx = x + dx, qy = y + dy;
        if (qx < 1 || qx > W0 - 2 || qy < 1 || qy > Math.min(g.h - 2, opt.yMax ?? 25)) continue;
        const q = qy * W0 + qx;
        if (s.has(q) || hit.has(q)) continue;
        const v = g.px[q];
        if (!(v & 255) || lum(v) > 0.22) continue;
        // 실루엣 외곽선만 (안쪽 선은 그대로): 빈칸과 맞닿은 칸
        if (g.filled(qx - 1, qy) && g.filled(qx + 1, qy) && g.filled(qx, qy - 1) && g.filled(qx, qy + 1)) continue;
        if (opt.only && !opt.only(qx, qy)) continue;
        hit.add(q);
      }
    }
    for (const q of hit) {
      const x = q % W0, y = (q / W0) | 0;
      g.set(x, y, rim[(x + y) % rim.length]);
    }
  };
}

// ── 머리 안·얼굴 구멍 ──
const inEl = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
const inSq = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.abs((x + 0.5 - cx) / rx) ** 4 + Math.abs((y + 0.5 - cy) / ry) ** 4 <= 1;
export function headIn(fb: FB, m: GearM, x: number, y: number): boolean {
  if (fb === "round") return inEl(x, y, m.cx, m.hy, 6.5, 6);
  if (fb === "sheet") return inEl(x, y, m.cx, m.hy, 6, 6) || (y >= m.hy && x >= m.cx - 8 && x <= m.cx + 7);
  return inEl(x, y, m.cx, m.hy, m.rx, m.ry);
}
/** 얼굴 (덮지 않는 칸) */
export function faceAt(fb: FB, v: V, m: GearM, x: number, y: number): boolean {
  if (v === "up") return false;
  const { cx, hy } = m;
  const side = v === "side";
  switch (fb) {
    case "cat":
    case "bun":
      return side ? inSq(x, y, cx + 3, hy + 1.5, 1.9, 2.3) : inSq(x, y, cx, hy + 1.5, 4.2, 2.3);
    case "tall":
      return side ? inEl(x, y, cx + 2, hy + 1, 1.8, 2.3) : inEl(x, y, cx, hy + 1, 2.6, 2.6);
    case "round":
      return side ? inEl(x, y, cx + 3.5, hy - 1.5, 2.2, 2.3) : inEl(x, y, cx, hy - 1.5, 3.2, 2.4);
    case "sheet":
      return side ? inSq(x, y, cx + 3.5, hy + 1.5, 1.4, 2.3) : inSq(x, y, cx, hy + 1, 3.1, 2.0);
    default:
      return side ? inEl(x, y, cx + 2.6, hy + 1.5, 2.2, 2.3) : inEl(x, y, cx, hy + 1.5, 3.2, 2.4);
  }
}
/** 얼굴 바로 아래 첫 줄 (옷이 올라올 수 있는 맨 위 — 턱 밑) */
export const chinY = (fb: FB, m: GearM) => (fb === "round" ? Math.round(m.hy) + 1 : fb === "sheet" ? Math.round(m.hy) + 3 : Math.round(m.hy) + 4);

// ═══════════════════════ 옷 v2 ═══════════════════════
export type Bottom2 = { kind: "pants" | "shorts" | "skirt" | "none"; t: T; cell?: (x: number, y: number, a: number, b: number) => Color };
export type Ctx2 = {
  g: Grid; s: Grid; g0: Grid; v: V; m: GearM; fb: FB; body: string; sit: number;
  n: number; y0: number; hemY: number; bot: number; big: boolean; cx: number;
  at: (y: number) => [number, number];
};
export type Wear2 = {
  T: T;
  /** 몸판 무늬 (k = 몸판 맨 윗줄부터 몇 번째 줄) */
  cell?: (x: number, y: number, a: number, b: number, k: number) => Color | null;
  /** 머리 쪽 실루엣: hood = 얼굴을 감싼 모자 · funnel = 턱까지 두툼한 깃 · collar = 셔츠 깃 · lapel = 열린 앞섶 V · crew = 턱 밑 둥근 목 */
  up: "hood" | "funnel" | "collar" | "lapel" | "crew";
  /** 머리 쪽 천 색 (없으면 T) — 후드 안감·셰르파 깃처럼 몸판과 다른 천 */
  upT?: T;
  inner?: [Color, Color];
  front?: "zip" | "half" | "btn" | "diag" | "open" | "none";
  zip?: Color;
  zipLo?: Color;
  /** 상의 길이 0~1 (목 줄 → 몸 끝). bottom none이면 끝까지 */
  hem: number;
  pad?: number;
  /** 밑으로 갈수록 넓어지는 칸 (판초·롱코트) */
  flare?: number;
  hemCell?: (x: number, a: number, b: number) => Color;
  bottom: Bottom2;
  /** 소매 (false면 민소매). c = 소매 천(없으면 T), cuff = 소맷단 */
  sleeve?: { t?: T; cuff?: Color; len?: number } | false;
  /** 신발 (발 두 줄 = 윗면·밑창). null이면 맨발(유령 발 그대로) */
  shoes?: [Color, Color] | null;
  /** 후드 얼굴 둘레 색 (없으면 T.deep) */
  hoodEdge?: Color;
  /** 후드 끈 (앞 두 가닥) */
  cord?: Color;
  extra?: (c: Ctx2) => void;
  backExtra?: (c: Ctx2) => void;
  /** 머리 쪽 장식 (목 자리에서 칠한 뒤) */
  upExtra?: (g: Grid, v: V, m: GearM, fb: FB, body: string, n: number) => void;
  /** 프리미엄 테두리 빛 (두 색 번갈아) */
  rim?: readonly Color[];
  /** 프리미엄 천 광택 점 (몸판 위 · 이미 칠한 칸에만) */
  sheen?: (c: { v: V; m: GearM; fb: FB; n: number; y0: number }) => [number, number, Color?][];
};

function ctx2(w: Wear2, g0: Grid, v: V, m: GearM, fb: FB, sit: number, body: string): Ctx2 {
  const W: W = { v, m, fb, body, sit };
  const n = neckY(m, fb);
  const { top, bot } = torsoTB(W);
  const long = w.bottom.kind === "none" || w.bottom.kind === "skirt";
  const hemY = long ? bot : Math.min(bot - 1, Math.max(n + 2, Math.round(n + (bot - n) * w.hem)));
  return { g: brush(g0), s: soft(g0), g0, v, m, fb, body, sit, n, y0: Math.min(top, n), hemY, bot, big: bigBody(fb), cx: m.cx, at: (y) => span(W, Math.min(y, bot)) };
}
const botCell = (B: Bottom2, x: number, y: number, a: number, b: number) => (B.cell ? B.cell(x, y, a, b) : hue(B.t)(x, a, b));

export function wear2Back(w: Wear2, g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _h: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const c = ctx2(w, g0, v, m, fb, sit, body);
  const T0 = w.T;
  const cell = w.cell ?? ((x: number, _y: number, a: number, b: number) => hue(T0)(x, a, b));
  const B = w.bottom;
  const { g, cx } = c;
  if (c.big) {
    const top = fb === "round" ? chinY(fb, m) : bigTop({ v, m, fb, body, sit });
    const L = bigRows(g0, { v, m, fb, body, sit }, top);
    const ys = [...L.keys()];
    const last = ys.length ? Math.max(...ys) : top;
    const hemY = B.kind === "none" || B.kind === "skirt" ? last : top + Math.max(2, Math.round((last - top) * Math.min(0.85, w.hem)));
    const shortEnd = B.kind === "shorts" ? Math.min(last, hemY + 1) : last;
    for (const [y, [l, r]] of L)
      for (let x = l; x <= r; x++) {
        if (!g0.filled(x, y)) continue;
        let val: Color | null;
        if (y > hemY) {
          if (y > shortEnd) continue;
          val = v !== "side" && x === cx - 1 && B.kind === "pants" ? B.t.lo : botCell(B, x, y, l, r);
        } else if (y === hemY && w.hemCell && B.kind !== "none") val = w.hemCell(x, l, r);
        else val = cell(x, y, l, r, y - top);
        if (val !== null && val !== undefined) g.set(x, y, val);
      }
    c.y0 = top;
    c.hemY = hemY;
    c.bot = last;
    c.at = (y) => L.get(y) ?? [cx - 3, cx + 3];
    front2(w, c);
    w.extra?.(c);
    if (v === "up") w.backExtra?.(c);
    return;
  }
  const { y0, hemY, bot, n } = c;
  const pad = w.pad ?? 0;
  const flare = w.flare ?? 0;
  const shortEnd = B.kind === "shorts" ? Math.min(bot, hemY + 2) : bot;
  const rows = new Map<number, [number, number]>();
  for (let y = y0; y <= bot; y++) {
    const [l, r0] = c.at(y);
    const up = y <= hemY;
    const fl = flare ? Math.round((flare * Math.max(0, y - n)) / Math.max(1, bot - n)) : 0;
    const pd = (up ? Math.max(0, (y <= n ? pad - 1 : pad)) : 0) + fl;
    const Lx = l - (v === "side" ? Math.min(pd, 1) : pd);
    const R = r0 - 1 + pd;
    rows.set(y, [Lx, R]);
    row(g, y, Lx, R, (x, a, b) => {
      if (y > hemY) {
        if (y > shortEnd) return null;
        if (B.kind === "pants" && v !== "side" && x === cx - 1) return B.t.lo;
        return botCell(B, x, y, a, b);
      }
      if (y === hemY && w.hemCell) return w.hemCell(x, a, b);
      return cell(x, y, a, b, y - y0);
    });
  }
  c.at = (y) => rows.get(y) ?? c.at(y);
  // 소매: 몸판 양옆으로 한 칸씩 (팔 덩어리) + 소맷단
  if (w.sleeve !== false && !c.big) {
    const sl = w.sleeve ?? {};
    const st = sl.t ?? T0;
    const len = Math.min(sl.len ?? 3, hemY - n);
    const s = soft(g0);
    for (let k = 1; k <= len; k++) {
      const y = n + k;
      const cuff = k === len;
      const [a, b] = rows.get(y) ?? c.at(y);
      if (v === "side") {
        // 옆모습: 몸 옆에 붙은 팔 (가운데 세로 두 칸, 소맷단)
        const x = cx - 1;
        if (g0.filled(x, y)) c.g.set(x, y, cuff ? (sl.cuff ?? st.deep) : st.lo);
        if (g0.filled(x + 1, y)) c.g.set(x + 1, y, cuff ? (sl.cuff ?? st.deep) : k === 1 ? st.c : st.lo);
        continue;
      }
      s.set(a - 1, y, cuff ? (sl.cuff ?? st.lo) : k === 1 ? st.c : st.hi);
      s.set(b + 1, y, cuff ? (sl.cuff ?? st.deep) : st.lo);
    }
  }
  // 신발: 유령 발 두 줄을 신발 색으로 (선 자세만 — 앉은 발은 나중에 그려진다)
  if (w.shoes && sit === 0) {
    for (let y = bot + 1; y <= Math.min(26, bot + 3); y++)
      for (let x = 3; x <= 16; x++) if (g0.filled(x, y)) c.g.set(x, y, y === bot + 1 ? w.shoes[0] : w.shoes[1]);
  }
  front2(w, c);
  w.extra?.(c);
  if (v === "up") w.backExtra?.(c);
}
function front2(w: Wear2, c: Ctx2): void {
  const { g, v, cx, hemY } = c;
  const top = c.big ? c.y0 : c.n + 1;
  const zc = w.zip ?? 0xd8dce6;
  const zl = w.zipLo ?? zc;
  if (v !== "down") return;
  const end = w.bottom.kind === "none" || w.bottom.kind === "skirt" ? hemY - 1 : hemY;
  switch (w.front) {
    case "zip":
      for (let y = top; y < end; y++) if (g.filled(cx - 1, y)) g.set(cx - 1, y, (y + 40) % 2 ? zc : zl);
      break;
    case "half":
      for (let y = top; y <= Math.min(end - 1, top + 1); y++) if (g.filled(cx - 1, y)) g.set(cx - 1, y, y === top + 1 ? zl : zc);
      break;
    case "btn":
      for (let y = top + 1; y < end; y += 2) if (g.filled(cx - 1, y)) g.set(cx - 1, y, zc);
      break;
    case "diag":
      for (let k = 0; top + k < end; k++) {
        const x = cx + 1 - Math.round(k * 0.8);
        if (g.filled(x, top + k)) g.set(x, top + k, k % 2 ? zl : zc);
      }
      break;
    case "open":
      if (w.inner)
        for (let y = top; y < end; y++) {
          if (g.filled(cx - 1, y)) g.set(cx - 1, y, w.inner[0]);
          if (g.filled(cx, y)) g.set(cx, y, w.inner[1]);
        }
      break;
  }
}

/** 목 자리 (머리를 그린 뒤): 머리 쪽 실루엣 + 목 줄 */
export function wear2Neck(w: Wear2, g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const T0 = w.T;
  const U = w.upT ?? T0;
  const { cx } = m;
  const n = neckY(m, fb);
  const obj = objectBody(body);
  if (obj || !PLAIN.has(body)) {
    // 상자·머그잔·튜브·특수 외형: 목 줄 깃만 (얼굴·덧그림은 건드리지 않는다)
    if (bigBody(fb) && !obj) return;
    const half = (fb === "tall" ? 3 : 4) + (obj ? 1 : 0);
    const x0 = v === "side" ? cx - half + 1 : cx - half;
    const x1 = cx + half - 1;
    for (let x = x0; x <= x1; x++) g.set(x, n, x === x0 ? U.hi : x >= x1 - 1 ? U.lo : U.c);
    if (obj) row(g, n + 1, x0 - 1, x1 + 1, (x, a, b) => hue(T0)(x, a, b));
    return;
  }
  const big = bigBody(fb);
  const yc = chinY(fb, m);
  const yN = big ? (fb === "round" ? yc : bigTop({ v, m, fb, body, sit: 0 }) - 1) : n - 1;
  const hp = (x: number, y: number) => g0.filled(x, y) && headIn(fb, m, x, y) && !faceAt(fb, v, m, x, y);
  const paint = (x: number, y: number, c: Color) => {
    if (hp(x, y)) g.set(x, y, c);
  };
  const rowSpan = (y: number): [number, number] | null => {
    let l = 99, r = -1;
    for (let x = 1; x <= 18; x++) if (g0.filled(x, y) && headIn(fb, m, x, y)) { l = Math.min(l, x); r = Math.max(r, x); }
    return r < 0 ? null : [l, r];
  };
  const shade = (x: number, y: number, l: number, r: number, t: T): Color => {
    if (x === l) return t.hi;
    if (x === r) return t.deep;
    if (x === r - 1) return t.lo;
    // 머리처럼 왼쪽 위가 밝고 오른쪽이 그늘
    const dx = x + 0.5 - cx, dy = y + 0.5 - m.hy;
    if (dx + dy < -m.rx + 1.5) return t.hi;
    if (dx - dy > m.rx * 0.6) return t.lo;
    return t.c;
  };
  if (w.up === "hood") {
    const yTop = Math.round(m.hy - (fb === "round" ? 7 : m.ry + 1));
    for (let y = yTop; y <= yN; y++) {
      const sp = rowSpan(y);
      if (!sp) continue;
      for (let x = sp[0]; x <= sp[1]; x++) {
        if (!hp(x, y)) continue;
        const nearFace = v !== "up" && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => faceAt(fb, v, m, x + dx, y + dy));
        g.set(x, y, nearFace ? (w.hoodEdge ?? U.deep) : shade(x, y, sp[0], sp[1], U));
      }
    }
    // 두건·키다리 꼭지도 모자 천으로
    const tips: [number, number][] = [];
    if (body === "hood") {
      const d = v === "down" ? 1 : -1;
      tips.push([cx + 2 * d - (d < 0 ? 1 : 0), m.hy - 5], [cx + 3 * d - (d < 0 ? 1 : 0), m.hy - 6], [cx + 4 * d - (d < 0 ? 1 : 0), m.hy - 6], [cx + 5 * d - (d < 0 ? 1 : 0), m.hy - 5]);
    } else if (body === "tall") {
      const d = v === "down" ? 1 : -1;
      tips.push([cx - 1, m.hy - 6], [cx, m.hy - 6], [cx - 1, m.hy - 5], [cx, m.hy - 5], [cx - 1 + (d > 0 ? 1 : 0), m.hy - 7], [cx + d, m.hy - 8]);
    }
    // 이미 칠한 꼭지 칸의 색만 바꾼다 (새 칸 아님 — 칸 위 안전선 위라도 잘림 아님)
    for (const [x, y] of tips) if (g0.filled(x, y) && !headIn(fb, m, x, y)) g0.set(x, y, y <= m.hy - 6 ? U.hi : U.c);
    if (v === "up") for (let y = Math.round(m.hy - m.ry + 2); y <= yN - 1; y++) if (hp(cx - 1, y)) g.set(cx - 1, y, U.lo);
    if (v === "down" && w.cord !== undefined) {
      const s = soft(g0);
      const cy = big ? yN : n;
      s.set(cx - 3, cy, w.cord);
      s.set(cx + 2, cy, w.cord);
      s.set(cx - 3, cy + 1, w.cord);
    }
  } else {
    // 턱 밑부터 (funnel은 두 줄 더 위로) + 어깨 비탈 (머리 옆 가장자리 한두 칸)
    const yHi = w.up === "funnel" ? yc - 2 : yc;
    for (let y = yc - 3; y <= yN; y++) {
      const sp = rowSpan(y);
      if (!sp) continue;
      for (let x = sp[0]; x <= sp[1]; x++) {
        const edgeDist = Math.min(x - sp[0], sp[1] - x);
        const inBand = y >= yHi;
        const shoulder = !inBand && edgeDist <= (y === yc - 1 ? 1 : 0) && y >= yc - (w.up === "funnel" ? 3 : 2);
        if (!inBand && !shoulder) continue;
        let col = shade(x, y, sp[0], sp[1], U);
        if (w.up === "funnel" && y === yHi && x > sp[0] && x < sp[1] - 1) col = U.hi; // 접어 올린 깃 윗단
        paint(x, y, col);
      }
    }
    if (v === "down" && !big) {
      // 칼라·라펠: 턱 밑 가운데 V (안 셔츠) + 깃 끝
      const inner = w.inner ?? [U.hi, U.c];
      if (w.up === "collar") {
        paint(cx - 1, yc, inner[0]);
        paint(cx, yc, inner[1]);
        paint(cx - 2, yc, U.hi);
        paint(cx + 1, yc, U.hi);
      } else if (w.up === "lapel") {
        paint(cx - 1, yc, inner[0]);
        paint(cx, yc, inner[1]);
        paint(cx - 2, yc, U.hi);
        paint(cx + 1, yc, U.deep);
      }
    }
  }
  // 목 줄 (기본 천 목도리를 덮는다)
  if (!big) {
    const half = fb === "tall" ? 3 : 4;
    const x0 = v === "side" ? cx - half + 1 : cx - half;
    const x1 = cx + half - 1;
    const inner = w.inner ?? [U.hi, U.c];
    for (let x = x0 - 1; x <= x1 + 1; x++) {
      if (!g0.filled(x, n)) continue;
      let col: Color = x <= x0 - 1 + (g0.filled(x0 - 1, n) ? 0 : 1) ? U.hi : x >= x1 ? U.deep : x === x1 - 1 ? U.lo : U.c;
      if (v === "down") {
        if (w.up === "collar") {
          if (x === cx - 1) col = inner[0];
          else if (x === cx) col = inner[1];
          else if (x === cx - 2 || x === cx + 1) col = U.hi;
        } else if (w.up === "lapel") {
          if (x === cx - 1) col = inner[0];
          else if (x === cx) col = inner[1];
          else if (x === cx - 2) col = U.hi;
          else if (x === cx + 1) col = U.deep;
        } else if (w.up === "crew") {
          if (x === cx - 1 || x === cx) col = U.lo;
        }
      }
      g.set(x, n, col);
    }
    // 두건·키다리 기본 목도리 늘어진 끝 덮기
    if (body === "hood" || body === "tall") {
      const fill = (x: number, y: number) => {
        if (g0.filled(x, y)) g.set(x, y, T0.c);
      };
      if (v === "down") { fill(cx + 2, n + 1); fill(cx + 2, n + 2); }
      else if (v === "up") { fill(cx - 2, n + 1); fill(cx - 2, n + 2); }
      else { fill(cx - half, n + 1); fill(cx - half, n); }
    }
    if (v === "down" && (w.front === "zip" || w.front === "half") && w.zip !== undefined && w.up !== "collar" && w.up !== "lapel") {
      g.set(cx - 1, n, w.zip);
      if (w.up === "funnel" || w.up === "hood") paint(cx - 1, yc, w.zipLo ?? w.zip);
    }
  }
  w.upExtra?.(g, v, m, fb, body, n);
}
export function wear2Glow(id: string, w: Wear2) {
  const rim = w.rim ? rimGlow(id, w.rim) : null;
  return (g0: Grid, v: V, m: GearM, fb: FB, _top: number, body: string): void => {
    if (objectBody(body)) return;
    rim?.(g0);
    if (w.sheen) {
      const n = neckY(m, fb);
      const s = soft(g0);
      for (const [x, y, c] of w.sheen({ v, m, fb, n, y0: chinY(fb, m) })) if (g0.filled(x, y)) s.set(x, y, c ?? 0xffffff);
    }
  };
}
export function wear2(id: string, w: Wear2) {
  return {
    back: (g: Grid, v: V, m: GearM, fb: FB, l: "back" | "front", h: number, si: number, b: string) => wear2Back(w, g, v, m, fb, l, h, si, b),
    neck: (g: Grid, v: V, m: GearM, fb: FB, b: string) => wear2Neck(w, g, v, m, fb, b),
    ...(w.rim || w.sheen ? { glow: wear2Glow(id, w) } : {}),
  };
}

// ═══════════════════════ 모자·목·손·등 부품 (parts) ═══════════════════════
// 하이엔드 코디 시안 공용 그림 엔진 (게임 소스 아님 — 승인되면 selectGear.ts 꼴로 옮긴다)
// 옷·모자·목·손·등을 「모양 + 색 + 고유 장식」으로 조립한다. 붓·줄임(adapt)·잘림 기록은 kit.ts (selectGear와 같은 규칙).
// 천은 한 색 계열 4톤(빛·바탕·그늘·가장 짙은 선 — 염색 묶음), 지퍼·단추·밑창·렌즈·금속·안감은 다른 색 계열(염색 밖).

export const SHINE = 0xffffff;
export const tone = (hi: Color, c: Color, lo: Color, deep: Color): T => ({ hi, c, lo, deep });
export const edge = (t: T, c: Color = t.c) => (x: number, a: number, b: number): Color => (x === a ? t.hi : x === b ? t.deep : x === b - 1 ? t.lo : c);

/** 두건·키다리 기본 목도리 늘어진 끝을 덮는다 */
export function hideTail(g: Grid, v: V, m: GearM, body: string, c: Color): void {
  if (body !== "hood" && body !== "tall") return;
  const { cx, neck } = m;
  if (v === "down") {
    if (g.filled(cx + 2, neck + 1)) g.set(cx + 2, neck + 1, c);
    if (g.filled(cx + 2, neck + 2)) g.set(cx + 2, neck + 2, c);
  } else if (v === "up") {
    if (g.filled(cx - 2, neck + 1)) g.set(cx - 2, neck + 1, c);
    if (g.filled(cx - 2, neck + 2)) g.set(cx - 2, neck + 2, c);
  } else {
    const half = body === "tall" ? 3 : 4;
    if (g.filled(cx - half, neck + 1)) g.set(cx - half, neck + 1, c);
    if (g.filled(cx - half, neck)) g.set(cx - half, neck, c);
  }
}

// ═══════════════════════ 머리 ═══════════════════════
/** 정수리를 감싸는 천 (셀렉트숍 headCover와 같다) */
export function headCover(g0: Grid, m: GearM, top: number, y1: number, crown: number, cell: (x: number, y: number, l: number, r: number) => Color, extra = 0): void {
  const g = brush(g0);
  const S = sh();
  const y0 = Math.max(SAFE_TOP, top - Math.max(0, crown - S));
  for (let y = y0; y <= y1; y++) {
    const h = Math.max(1, (y < top ? Math.round(halfAt(m, top)) - (top - y) : Math.round(halfAt(m, y) + 0.3)) - S + extra);
    const l = m.cx - h;
    const r = m.cx + h - 1;
    for (let x = l; x <= r; x++) g.set(x, y, cell(x, y, l, r));
  }
}
export type HatCfg = {
  T: T;
  /** 띠 색 (염색 밖) */
  band?: Color;
  bandHi?: Color;
  /** 크라운 무늬 */
  cell?: (x: number, y: number, l: number, r: number) => Color;
  /** 앞 장식 점 [dx, dy, color] (크라운 기준 가운데) */
  badge?: [number, number, Color][];
  /** 챙 색 (없으면 천) */
  brim?: T;
  cord?: Color;
};
const H_of = (m: GearM) => Math.max(3, Math.round(m.rx));
/** 버킷햇: 둥근 크라운(두 줄) + 띠 + 아래로 처진 챙 (wide면 한 칸 더 넓고 끝이 두 칸 처진다) */
export function bucketHat(cfg: HatCfg & { wide?: boolean }) {
  return (g0: Grid, v: V, m: GearM, _fb: FB, top0: number): void => {
    const g = brush(g0);
    const { cx } = m;
    const top = Math.max(top0, SAFE_TOP + 2);
    const H = H_of(m) - Math.max(0, sh() - 3);
    const S = sh();
    const T0 = cfg.T;
    const bt = cfg.brim ?? T0;
    const over = Math.max(0, (cfg.wide ? 3 : 2) - S);
    const nr = Math.max(0, S - (cfg.wide ? 3 : 2));
    const cell = cfg.cell ?? ((x: number, _y: number, l: number, r: number) => edge(T0)(x, l, r));
    // 크라운
    for (let k = 0; k < 2; k++) {
      const y = top - 2 + k;
      if (y < SAFE_TOP) continue;
      const l = cx - H + 2 - k + nr;
      const r = cx + H - 3 + k - nr;
      for (let x = l; x <= r; x++) g.set(x, y, k === 0 && x === l ? T0.c : cell(x, y, l, r));
    }
    // 띠
    {
      const l = cx - H + nr;
      const r = cx + H - 1 - nr;
      for (let x = l; x <= r; x++) g.set(x, top, cfg.band !== undefined ? (x === l ? (cfg.bandHi ?? cfg.band) : cfg.band) : x === l ? T0.hi : x >= r - 1 ? T0.deep : T0.lo);
    }
    // 챙: 머리보다 over칸 넓게, 끝은 한 줄 아래로
    const l = cx - H - over + nr;
    const r = cx + H - 1 + over - nr;
    for (let x = l; x <= r; x++) g.set(x, top + 1, x === l ? bt.c : x === r ? bt.deep : x < cx ? bt.hi : bt.c);
    const droop = cfg.wide ? 2 : 1;
    for (let d = 0; d < droop; d++) {
      g.set(l + d, top + 2, bt.lo);
      g.set(r - d, top + 2, bt.deep);
    }
    if (v === "side") {
      // 옆: 앞쪽 챙이 조금 더 길다
      g.set(r + 1 - nr, top + 1, bt.lo);
    }
    if (cfg.badge && v === "down") for (const [dx, dy, c] of cfg.badge) g.set(cx + dx, top + dy, c);
    if (cfg.cord !== undefined && v !== "up") {
      // 턱끈 (양옆으로 늘어진 끈 + 토글)
      const s = soft(g0);
      const x = v === "side" ? cx + 1 : cx - H;
      s.set(x, top + 3, cfg.cord);
      if (v === "down") s.set(cx + H - 1, top + 3, cfg.cord);
    }
  };
}
/** 볼캡·러닝캡: 크라운 + 앞으로 뻗은 챙 */
export function capHat(cfg: HatCfg & { soft?: boolean; flat?: boolean }) {
  return (g0: Grid, v: V, m: GearM, _fb: FB, top0: number): void => {
    const g = brush(g0);
    const { cx } = m;
    const top = Math.max(top0, SAFE_TOP + 2);
    const H = H_of(m);
    const S = sh();
    const T0 = cfg.T;
    const bt = cfg.brim ?? T0;
    const nr = Math.max(0, S - 1);
    const lean = v === "side" ? 1 : 0;
    const cell = cfg.cell ?? ((x: number, _y: number, l: number, r: number) => edge(T0)(x, l, r));
    const rows: [number, number, number][] = [
      [top - 2, cx - H + 2 + nr + lean, cx + H - 3 - nr + lean],
      [top - 1, cx - H + 1 + nr + lean, cx + H - 2 - nr + lean],
      [top, cx - H + nr, cx + H - 1 - nr],
    ];
    for (const [y, x0, x1] of rows) {
      if (y < SAFE_TOP || (S >= 4 && y === top - 2)) continue;
      for (let x = x0; x <= x1; x++) g.set(x, y, y === top && cfg.band !== undefined ? (x === x0 ? (cfg.bandHi ?? cfg.band) : cfg.band) : cell(x, y, x0, x1));
    }
    if (v === "down") {
      // 가운데 솔기 + 꼭지 단추
      if (top - 2 >= SAFE_TOP) g.set(cx - 1, top - 2, T0.lo);
      g.set(cx - 1, top - 1, T0.lo);
      const v0 = cx - H + 1 + nr;
      const v1 = cx + H - 2 - nr;
      for (let x = v0; x <= v1; x++) g.set(x, top + 1, x === v0 ? bt.hi : x >= v1 - 1 ? bt.deep : cfg.flat ? bt.c : bt.lo);
      if (cfg.badge) for (const [dx, dy, c] of cfg.badge) g.set(cx + dx, top + dy, c);
      return;
    }
    if (v === "side") {
      const fx = cx + H - 2 - nr;
      const tip = fx + 3 - Math.min(S, 2);
      for (let x = fx - 1; x <= tip; x++) g.set(x, top + 1, x === fx - 1 ? bt.hi : x === tip ? bt.deep : bt.c);
      if (!cfg.flat) g.set(tip, top + 2, bt.deep);
      if (cfg.badge) g.set(fx - 1, top - 1, cfg.badge[0][2]);
      return;
    }
    // 뒤: 조절 끈 트임
    g.set(cx - 1, top, cfg.band ?? T0.deep);
    g.set(cx, top, cfg.cord ?? T0.deep);
  };
}
/** 비니 (짧은 피셔맨 · 골지) — 접은 단 + 정수리 */
export function beanieHat(cfg: HatCfg & { tall?: number; pom?: Color }) {
  return (g0: Grid, v: V, m: GearM, _fb: FB, top0: number): void => {
    const top = Math.max(top0, SAFE_TOP + 1);
    const T0 = cfg.T;
    const y1 = top + 2;
    headCover(g0, m, top, y1, cfg.tall ?? 0, (x, y, l, r) => {
      if (x >= r) return T0.lo;
      if (y === y1) return x === l ? T0.hi : (x + 40) % 2 ? T0.lo : T0.c;
      if (cfg.cell) return cfg.cell(x, y, l, r);
      if (x === l) return T0.hi;
      return (x - m.cx + 40) % 2 === 0 ? T0.hi : T0.c;
    });
    const gs = soft(g0);
    if (top - 1 >= SAFE_TOP && sh() < 2) {
      const h = Math.max(2, Math.round(halfAt(m, top)) - 2 - sh());
      for (let x = m.cx - h; x <= m.cx + h - 1; x++) gs.set(x, top - 1, x === m.cx - h ? T0.hi : x >= m.cx + h - 2 ? T0.lo : (x - m.cx + 40) % 2 ? T0.c : T0.hi);
    }
    if (cfg.badge && v === "down") for (const [dx, dy, c] of cfg.badge) gs.set(m.cx + dx, top + dy, c);
    if (cfg.badge && v === "side") gs.set(m.cx + Math.round(m.rx) - 2, top + cfg.badge[0][1], cfg.badge[0][2]);
  };
}
/** 선바이저 (크라운 없음): 머리띠 + 앞 챙 */
export function visorHat(cfg: HatCfg) {
  return (g0: Grid, v: V, m: GearM, _fb: FB, top0: number): void => {
    const g = brush(g0);
    const { cx } = m;
    const top = Math.max(top0, SAFE_TOP + 1);
    const H = H_of(m);
    const S = sh();
    const T0 = cfg.T;
    const nr = S;
    const y = top + 1;
    for (let x = cx - H + nr; x <= cx + H - 1 - nr; x++) g.set(x, y, x === cx - H + nr ? T0.hi : x >= cx + H - 2 - nr ? T0.lo : (x + 40) % 2 ? T0.c : T0.hi);
    if (cfg.band !== undefined) for (let x = cx - H + 1 + nr; x <= cx + H - 2 - nr; x++) g.set(x, y - 1, x === cx - H + 1 + nr ? (cfg.bandHi ?? cfg.band) : cfg.band);
    if (v === "down") {
      for (let x = cx - H + 1 + nr; x <= cx + H - 2 - nr; x++) g.set(x, y + 1, x <= cx - H + 2 + nr ? T0.hi : x >= cx + H - 3 - nr ? T0.deep : T0.lo);
      if (cfg.badge) for (const [dx, dy, c] of cfg.badge) g.set(cx + dx, top + dy, c);
    } else if (v === "side") {
      const fx = cx + H - 2 - nr;
      for (let x = fx - 1; x <= fx + 3 - nr; x++) g.set(x, y + 1, x === fx + 3 - nr ? T0.deep : T0.lo);
      g.set(fx + 3 - nr, y, T0.c);
    } else {
      g.set(cx - 1, y, cfg.band ?? T0.deep);
    }
  };
}
/** 쉴드 선글라스: 눈 위로 한 장 이어진 렌즈 (그라데이션 미러) + 테 (머리띠는 없다) */
export function shieldShades(cfg: { T: T; mirror: readonly Color[] }) {
  return (g0: Grid, v: V, m: GearM, fb: FB): void => {
    if (fb === "sheet" && v === "up") return;
    const g = onBody(brush(g0));
    const e = eyes(fb, v, m);
    const y = e.y;
    const { cx } = m;
    const rx = Math.round(m.rx);
    const F = cfg.T;
    const M = cfg.mirror;
    if (v === "up") {
      // 뒤: 다리 둘 (머리 양옆)
      g.set(cx - rx, y - 1, F.c);
      g.set(cx + rx - 1, y - 1, F.lo);
      return;
    }
    if (v === "side") {
      const ex = e.xs[0];
      const l = ex - 2;
      const r = ex + 1;
      for (let x = cx - rx; x < l; x++) g.set(x, y - 1, F.c);
      for (let x = l; x <= r; x++) {
        g.set(x, y - 2, x === r ? F.lo : F.hi);
        g.set(x, y - 1, M[Math.min(M.length - 1, x - l)]);
        g.set(x, y, M[Math.min(M.length - 1, x - l + 1)]);
      }
      g.set(r + 1, y - 1, F.deep);
      g.set(l + 1, y - 1, SHINE);
      return;
    }
    const [a, b] = e.xs;
    const l = a - 2;
    const r = b + 2;
    for (let x = l - 1; x <= r + 1; x++) g.set(x, y - 2, x === l - 1 ? F.hi : x >= r ? F.lo : F.c);
    for (let dy = -1; dy <= 0; dy++)
      for (let x = l; x <= r; x++) {
        const k = Math.floor(((x - l) / Math.max(1, r - l)) * (M.length - 1) + dy * 0.7 + 0.5);
        g.set(x, y + dy, M[Math.max(0, Math.min(M.length - 1, k))]);
      }
    // 코받침 파임 + 아래 테 끝
    const mid = Math.floor((l + r + 1) / 2);
    g.set(mid - 1, y, F.deep);
    g.set(mid, y, F.deep);
    g.set(l - 1, y - 1, F.c);
    g.set(r + 1, y - 1, F.lo);
    g.set(l + 1, y - 1, SHINE);
  };
}

// ═══════════════════════ 목 ═══════════════════════
export const neckSpan = (v: V, m: GearM, fb: FB, body: string) => {
  const big = bigBody(fb) && !objectBody(body);
  const half = big ? 5 : (fb === "tall" ? 3 : 4) + (objectBody(body) ? 1 : 0);
  return { n: neckY(m, fb), x0: v === "side" ? m.cx - half + 1 : m.cx - half, x1: m.cx + half - 1, half, big };
};
/** 목걸이 U자 (줄마다 [dx0, dx1] 가운데 기준) */
export function loopNeck(cfg: { c: Color; lo: Color; hi?: Color; depth?: number; width?: number; pendant?: (g: Grid, x: number, y: number) => void; alt?: Color; second?: { c: Color; lo: Color; alt?: Color } }) {
  return (g0: Grid, v: V, m: GearM, fb: FB, body: string): void => {
    const g = brush(g0);
    const { n, x0, x1, big } = neckSpan(v, m, fb, body);
    const { cx } = m;
    const ok = (x: number, y: number) => !(ring(x, y) && !g0.filled(x, y));
    const strand = (dep: number, c: Color, lo: Color, alt: Color | undefined, wid: number) => {
      if (v === "up") {
        for (let x = x0 + 1; x <= x1 - 1; x++) if (ok(x, n)) g.set(x, n, (x + 40) % 2 ? c : lo);
        return;
      }
      if (v === "side") {
        const fx = x1 - 1;
        for (let k = 0; k <= dep; k++) if (ok(fx - k + 1, n + k)) g.set(fx - k + 1, n + k, k % 2 ? lo : c);
        for (let x = x0 + 1; x < fx; x++) if (ok(x, n)) g.set(x, n, lo);
        return;
      }
      const w0 = Math.min(wid, (big ? 5 : x1 - cx) + 0);
      const pts: [number, number][] = [];
      for (let k = 0; k <= dep; k++) {
        const hw = Math.max(1, Math.round(w0 * (1 - (k / Math.max(1, dep)) ** 2 * 0.75)));
        pts.push([cx - hw, n + k], [cx + hw - 1, n + k]);
      }
      for (let x = cx - Math.max(1, Math.round(w0 * 0.25)); x <= cx + Math.max(1, Math.round(w0 * 0.25)) - 1; x++) pts.push([x, n + dep]);
      const seen = new Set<string>();
      for (const [x, y] of pts) {
        const key = `${x},${y}`;
        if (seen.has(key) || !ok(x, y)) continue;
        seen.add(key);
        g.set(x, y, alt !== undefined && (x + y) % 3 === 0 ? alt : (x + y) % 2 ? c : lo);
      }
    };
    const dep = Math.max(1, (cfg.depth ?? 2) - (big ? 0 : 0) - Math.min(sh(), 1));
    strand(dep, cfg.c, cfg.lo, cfg.alt, cfg.width ?? 3);
    if (cfg.second) strand(dep + 1, cfg.second.c, cfg.second.lo, cfg.second.alt, (cfg.width ?? 3) + 1);
    if (cfg.pendant && v === "down") cfg.pendant(g, cx - 1, n + dep + (cfg.second ? 2 : 1));
    if (cfg.pendant && v === "side") cfg.pendant(g, x1 - 1 - dep, n + dep + 1);
  };
}
/** 목을 감싸는 두툼한 띠 (넥 게이터·워머 — 두 줄) */
export function gaiterNeck(cfg: { T: T; stripe?: Color; tall?: boolean }) {
  return (g0: Grid, v: V, m: GearM, fb: FB, body: string): void => {
    const g = brush(g0);
    const { n, x0, x1 } = neckSpan(v, m, fb, body);
    const T0 = cfg.T;
    for (const [y, k] of [[n - 1, 0], [n, 1]] as const) {
      const a = k === 0 ? x0 + 1 : x0;
      const b = k === 0 ? x1 - 1 : x1;
      for (let x = a; x <= b; x++) {
        if (k === 0 && !g0.filled(x, y)) continue;
        let c = x === a ? T0.hi : x >= b - 1 ? T0.lo : k === 0 ? T0.hi : T0.c;
        if (cfg.stripe !== undefined && k === 1 && (x + 40) % 4 === 0) c = cfg.stripe;
        g.set(x, y, c);
      }
    }
    if (cfg.tall) row(g, n + 1, x0 + 1, x1 - 1, (x, a, b) => (x === a ? T0.c : x >= b - 1 ? T0.deep : T0.lo));
    if (!objectBody(body)) hideTail(g, v, m, body, T0.lo);
  };
}
/** 대각선 끈 (왼 어깨 → 오른 허리) + 끝 주머니 */
export function strapNeck(cfg: { strap: Color; strapLo: Color; bag?: (g: Grid, x: number, y: number, v: V) => void; bagT?: T }) {
  return (g0: Grid, v: V, m: GearM, fb: FB, body: string): void => {
    const g = brush(g0);
    const { n, x0, x1, big } = neckSpan(v, m, fb, body);
    const { cx } = m;
    const len = Math.max(2, Math.min((big ? 4 : fb === "tall" ? 6 : 5) - Math.min(sh(), 2), 22 - n));
    if (v === "down") {
      for (let k = 0; k <= len; k++) {
        const x = x0 + 1 + Math.round(k * ((x1 - 1 - (x0 + 1)) / len));
        if (g0.filled(x, n + k)) g.set(x, n + k, k % 2 ? cfg.strapLo : cfg.strap);
      }
      cfg.bag?.(onBody(g), x1 - 2, n + len - 1, v);
    } else if (v === "up") {
      for (let k = 0; k <= len; k++) {
        const x = x1 - 1 - Math.round(k * ((x1 - 1 - (x0 + 1)) / len));
        if (g0.filled(x, n + k)) g.set(x, n + k, k % 2 ? cfg.strapLo : cfg.strap);
      }
    } else {
      for (let k = 0; k <= len; k++) {
        const x = cx - 1 + (k > len / 2 ? 1 : 0);
        if (g0.filled(x, n + k)) g.set(x, n + k, k % 2 ? cfg.strapLo : cfg.strap);
      }
      cfg.bag?.(onBody(g), cx, n + len - 1, v);
    }
  };
}

// 손 칸 그림은 heldGear.ts (HELD_ART — 손 꾸미기 크기 규칙·자리 잡기·외곽선·뒷모습을 같이 쓴다)

// ═══════════════════════ 등 (pack) ═══════════════════════
/** 긴 물건을 등에 비스듬히 (보드·파라솔·패들): cells(u) = 길이 비율 u(0 아래 → 1 위)의 [두께 칸 색들] */
export function longPack(cfg: { len?: number; cols: (u: number, k: number, y: number) => (Color | null)[]; strap?: Color; lean?: number }) {
  // 칠은 늘 왼쪽으로 (cols[0]이 바깥 = 왼쪽 끝). 앞: 머리 왼쪽 옆으로 비껴 선 보드 · 옆: 등 뒤 · 뒤: 등을 비스듬히 가로지른다
  const draw = (g: Grid, v: V, m: GearM, fb: FB, mode: "down" | "up" | "side") => {
    const { cx, shY } = m;
    const rx = Math.round(m.rx);
    const S = sh();
    const big = bigBody(fb);
    const top = Math.max(SAFE_TOP + 1, (big ? Math.round(m.hy) - 8 : shY - (cfg.len ?? 11)) + Math.max(0, S - 1));
    const bottom = Math.min(24, (big ? Math.round(m.hy) + 7 : shY + 6) - Math.min(S, 2));
    let bx0: number, bx1: number;
    // 12/12 뒤: 줄일 때 아래 끝도 안쪽으로 (전설 등급 큰 몸 — 서핑 해달이 손 흔들기·환호로 기울 때 칸 가장자리에 걸리지 않게)
    if (mode === "up") [bx0, bx1] = [cx - 1 + Math.min(S, 4), cx + rx - 1 - S];
    else if (mode === "down") [bx0, bx1] = [cx - rx + 3 + S, cx - rx + 2 + S];
    else [bx0, bx1] = [cx - rx + 3 + S, cx - rx + 2 + S];
    for (let y = top; y <= bottom; y++) {
      const u = (bottom - y) / Math.max(1, bottom - top);
      const x = Math.round(bx0 + (bx1 - bx0) * u);
      const cs = cfg.cols(u, y - top, y);
      const n = cs.length;
      cs.forEach((c, i) => {
        if (c !== null) g.set(x - (n - 1 - i), y, c);
      });
    }
  };
  return {
    headWorn: false,
    back: (g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _h: number, _s: number, body: string) => {
      if (body === "king" && layer === "back") return;
      if (v === "down" && layer === "back") behindRec(g0, (t) => draw(t, v, m, fb, "down"));
      else if (v === "side" && layer === "back") behindRec(g0, (t) => draw(t, v, m, fb, "side"));
      else if (v === "down" && layer === "front" && cfg.strap !== undefined && !objectBody(body)) {
        const n = neckY(m, fb);
        const s = soft(g0);
        const x = bigBody(fb) ? m.cx + 2 : m.shR - 1;
        for (let y = n + 1; y <= n + 3; y++) if (g0.filled(x - (y - n - 1), y)) s.set(x - (y - n - 1), y, cfg.strap);
      }
    },
    head: (g0: Grid, v: V, m: GearM, fb: FB) => {
      if (v !== "up") return;
      draw(brush(g0), v, m, fb, "up");
    },
  };
}
/** 등에 멘 상자꼴 (배낭·쿨러·롤탑): box(x0,x1,y0,y1) 칠 함수 + 앞 어깨끈 색 */
export function boxPack(cfg: { w?: number; h?: number; paint: (g: Grid, x0: number, x1: number, y0: number, y1: number, v: V) => void; strap: Color; strapLo?: Color; chest?: Color; topper?: (g: Grid, x0: number, x1: number, y0: number, v: V) => void }) {
  const box = (v: V, m: GearM, fb: FB) => {
    const { cx, shY } = m;
    const big = bigBody(fb);
    const S = sh();
    const H = (cfg.h ?? 7) - (S >= 3 ? 1 : 0);
    if (v === "side") {
      const y1 = Math.min(23, (big ? Math.round(m.hy) - 3 : shY - 1) + (S >= 2 ? 1 : 0) + H - 1);
      return { x0: Math.max(CTX.group === "water" ? 5 : 3, cx - 7 + S), x1: cx - 4, y0: y1 - H + 1, y1 };
    }
    const w = Math.max(4, (cfg.w ?? (fb === "tall" ? 6 : big ? 8 : 7)) - S);
    const x0 = Math.round(cx - w / 2);
    if (v === "up") {
      const y1 = Math.min(23, (big ? Math.round(m.hy) + 3 : shY + 5) - (S >= 3 ? 1 : 0));
      return { x0, x1: x0 + w - 1, y0: y1 - H + 1, y1 };
    }
    const y1 = Math.min(23, (big ? Math.round(m.hy) - 3 : shY - 1) + (S >= 3 ? 1 : 0) + H - 1);
    return { x0, x1: x0 + w - 1, y0: y1 - H + 1, y1 };
  };
  return {
    headWorn: false,
    back: (g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _h: number, _s: number, body: string) => {
      if (body === "king" && layer === "back") return;
      const g = brush(g0);
      const b = box(v, m, fb);
      if (v === "up") return;
      if (layer === "back") {
        if (v === "down") {
          // v2: 앞모습에서도 배낭이 어깨 양옆·머리 뒤로 삐져나와 보이게 (넓게 · 위로 3칸)
          const big = bigBody(fb);
          const S = sh();
          const x0 = big ? b.x0 - 1 : Math.max(3 + S, m.cx - 6 + S);
          const x1 = big ? b.x1 + 1 : Math.min(16 - S, m.cx + 5 - S);
          const y0 = big ? b.y0 : Math.max(SAFE_TOP + 1, b.y0 - 3 + Math.min(S, 2));
          behindRec(g0, (t) => { cfg.paint(t, x0, x1, y0, b.y1, v); cfg.topper?.(t, x0, x1, y0, v); });
        }
        else behindRec(g0, (t) => { cfg.paint(t, b.x0, b.x1, b.y0, b.y1, v); cfg.topper?.(t, b.x0, b.x1, b.y0, v); });
        return;
      }
      if (v === "down" && !objectBody(body)) {
        const n = neckY(m, fb);
        const s = soft(g0);
        const ys = bigBody(fb) ? [n, n + 1, n + 2] : [n + 1, n + 2, n + 3];
        const l = bigBody(fb) ? m.cx - 4 : m.shL + 1;
        const r = bigBody(fb) ? m.cx + 3 : m.shR - 1;
        ys.forEach((y, i) => {
          if (!g0.filled(l, y) || !g0.filled(r, y)) return;
          s.set(l, y, i % 2 && cfg.strapLo !== undefined ? cfg.strapLo : cfg.strap);
          s.set(r, y, i % 2 && cfg.strapLo !== undefined ? cfg.strapLo : cfg.strap);
        });
        if (cfg.chest !== undefined) {
          const y = ys[1];
          for (let x = l + 1; x < r; x++) if (g0.filled(x, y)) s.set(x, y, cfg.chest);
        }
      } else if (v === "side" && !objectBody(body)) {
        const n = neckY(m, fb);
        for (let y = n; y <= n + 3; y++) if (g0.filled(m.cx - 1, y)) g.set(m.cx - 1, y, cfg.strap);
      }
    },
    head: (g0: Grid, v: V, m: GearM, fb: FB) => {
      if (v !== "up") return;
      const g = brush(g0);
      const b = box(v, m, fb);
      cfg.paint(g, b.x0, b.x1, b.y0, b.y1, v);
      cfg.topper?.(g, b.x0, b.x1, b.y0, v);
    },
  };
}
/** 어깨 너머로 가로로 멘 원통 (타월 롤·침낭·매트) */
export function rollPack(cfg: { T: T; band?: Color; ends?: Color; strap?: Color; stripe?: Color }) {
  const paint = (g: Grid, x0: number, x1: number, y0: number) => {
    const T0 = cfg.T;
    for (let x = x0; x <= x1; x++) {
      const st = cfg.stripe !== undefined && (x - x0) % 3 === 1;
      g.set(x, y0, x === x0 || x === x1 ? (cfg.ends ?? T0.lo) : st ? cfg.stripe! : T0.hi);
      g.set(x, y0 + 1, x === x0 || x === x1 ? (cfg.ends ?? T0.deep) : st ? cfg.stripe! : T0.c);
      g.set(x, y0 + 2, x === x0 || x === x1 ? (cfg.ends ?? T0.deep) : T0.lo);
    }
    if (cfg.band !== undefined) for (const x of [x0 + 2, x1 - 2]) for (let y = y0; y <= y0 + 2; y++) g.set(x, y, cfg.band);
  };
  const at = (v: V, m: GearM, fb: FB) => {
    const big = bigBody(fb);
    const S = sh();
    const y0 = Math.max(SAFE_TOP, (big ? Math.round(m.hy) - 5 : m.shY - 3) + Math.min(S, 2));
    const hw = (big ? 7 : fb === "tall" ? 5 : 6) - S;
    return { x0: m.cx - hw, x1: m.cx + hw - 1, y0 };
  };
  return {
    headWorn: false,
    back: (g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _h: number, _s: number, body: string) => {
      if (body === "king" && layer === "back") return;
      if (layer === "back" && v !== "up") {
        const { x0, x1, y0 } = at(v, m, fb);
        if (v === "side") behindRec(g0, (t) => paint(t, m.cx - 7 + sh(), m.cx - 2, y0));
        else behindRec(g0, (t) => paint(t, x0, x1, y0));
      } else if (layer === "front" && v === "down" && cfg.strap !== undefined && !objectBody(body)) {
        const n = neckY(m, fb);
        const s = soft(g0);
        const l = bigBody(fb) ? m.cx - 3 : m.shL + 1;
        const r = bigBody(fb) ? m.cx + 2 : m.shR - 1;
        for (const y of [n + 1, n + 2]) {
          if (g0.filled(l, y)) s.set(l, y, cfg.strap);
          if (g0.filled(r, y)) s.set(r, y, cfg.strap);
        }
      }
    },
    head: (g0: Grid, v: V, m: GearM, fb: FB) => {
      if (v !== "up") return;
      const { x0, x1, y0 } = at(v, m, fb);
      paint(brush(g0), x0, x1, y0 + 1);
    },
  };
}
/** 몸 옆에 매단 가방 (한쪽 어깨에 멘 토트·슬링) */
export function sidePack(cfg: { art: readonly string[]; pal: Record<string, Color>; strap: Color; strapLo?: Color; backArt?: readonly string[] }) {
  return {
    headWorn: false,
    back: (g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _h: number, _s: number, body: string) => {
      if (body === "king" && layer === "back") return;
      const g = brush(g0);
      const n = neckY(m, fb);
      const big = bigBody(fb);
      const w = Math.max(...cfg.art.map((r) => r.length));
      const h = cfg.art.length;
      const S = sh();
      if (v === "down") {
        if (layer === "back") return;
        if (objectBody(body) || body === "king") return;
        // 끈: 오른 어깨(보는 사람 왼쪽)에서 반대 허리로 → 가방은 보는 사람 오른쪽 허리 옆
        // 손 칸(보는 사람 오른쪽)과 겹치지 않게 가방은 보는 사람 왼쪽 허리 옆, 끈은 반대 어깨에서
        const x0 = big ? m.cx + 3 : m.shR - 1;
        const yb = Math.min(24 - h + 1, (big ? Math.round(m.hy) + 2 : n + 4) - Math.min(S, 1));
        const bx = Math.max(3 + S, (big ? m.cx - 4 : m.shL + 1) - w + 2);
        const steps = Math.max(1, yb - (n + 1));
        for (let k = 0; k <= steps; k++) {
          const x = Math.round(x0 + ((bx + w - 2 - x0) * k) / steps);
          const y = n + 1 + k;
          if (g0.filled(x, y)) g.set(x, y, k % 2 && cfg.strapLo !== undefined ? cfg.strapLo : cfg.strap);
        }
        stamp(g, cfg.art, cfg.pal, bx, yb);
      } else if (v === "side") {
        if (layer !== "back") {
          for (let y = n; y <= n + 3; y++) if (g0.filled(m.cx - 1, y)) g.set(m.cx - 1, y, cfg.strap);
          return;
        }
        const yb = Math.min(24 - h + 1, (big ? Math.round(m.hy) + 1 : n + 3));
        behindRec(g0, (t) => stamp(t, cfg.art, cfg.pal, Math.max(2 + S, m.cx - 5 - w + 2), yb));
      } else if (layer === "front" && body !== "king") {
        const x0 = big ? m.cx + 3 : m.shR - 1;
        const art = cfg.backArt ?? cfg.art;
        const yb = Math.min(24 - art.length + 1, (big ? Math.round(m.hy) + 2 : n + 3));
        const bx = Math.max(2 + S, (big ? m.cx - 5 : m.shL) - 1);
        const steps = Math.max(1, yb - (n + 1));
        for (let k = 0; k <= steps; k++) {
          const x = Math.round(x0 + ((bx + 1 - x0) * k) / steps);
          if (g0.filled(x, n + 1 + k)) g.set(x, n + 1 + k, cfg.strap);
        }
        stamp(g, art, cfg.pal, bx, yb);
      }
    },
  };
}

/** 모든 자리 그리기를 adapt로 감싼다 (칸 밖·가장자리면 한 단계씩 줄여 다시). 손은 빈 레이어 */
export function wrap(id: string, it: SsItem): SsItem {
  return {
    ...it,
    ...(it.head ? { head: track(id, adapt(it.head, `${id}.head`)) } : {}),
    ...(it.neck ? { neck: track(id, adapt(it.neck, `${id}.neck`)) } : {}),
    ...(it.back ? { back: track(id, adapt(it.back, `${id}.back`)) } : {}),
    ...(it.hand ? { hand: adapt(it.hand, `${id}.hand`, { layer: true }) } : {}),
    ...(it.glow ? { glow: adapt(it.glow, `${id}.glow`) } : {}),
  };
}

/** 목 꾸미기 문자 그림: down·side·up 그림 첫 줄 = 목 줄. 몸 위에만 칠한다 (몸 밖·가장자리는 조용히 뺀다) */
export function artNeck(cfg: { down: readonly string[]; side: readonly string[]; up: readonly string[]; pal: Record<string, Color>; dy?: number; free?: string }) {
  return (g0: Grid, v: V, m: GearM, fb: FB, body: string): void => {
    const g = brush(g0);
    const { n, x0, x1 } = neckSpan(v, m, fb, body);
    const art = v === "down" ? cfg.down : v === "side" ? cfg.side : cfg.up;
    const w = Math.max(...art.map((r) => r.length));
    const ox = v === "side" ? x1 - w + 2 : m.cx - Math.floor(w / 2);
    const oy = n + (cfg.dy ?? 0);
    const S = sh();
    art.forEach((r, j) => {
      if (S >= 2 && j >= art.length - 1 && art.length > 3) return;
      [...r].forEach((ch, i) => {
        const c = cfg.pal[ch];
        if (ch === "." || c === undefined) return;
        const x = ox + i, y = oy + j;
        if (y > 24 || x < 3 || x > 16) return;
        const free = cfg.free?.includes(ch);
        if (!free && !g0.filled(x, y)) return;
        if (ring(x, y) && !g0.filled(x, y)) return;
        g.set(x, y, c);
      });
    });
    if (!objectBody(body) && v !== "side") void x0;
  };
}
