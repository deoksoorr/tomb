import type { GearM, GearView } from "./avatarGear";
import { Grid, mix, type Color } from "./pixel";
import { DEEP_GEAR_DYES, type DeepDyeTone } from "@/lib/deep/gearDye";
import { bodyTier } from "@tomb/protocol";
import { bigBody, eyes, FIT_X0, FIT_X1, FIT_Y1, objectBody, safe, SAFE_TOP, type SsItem } from "./seasonSetKit";

// 12/5 달물결 심해 2단계 「심해 출장 패키지」 잠수 장비의 사냥 중 착용 그림 — 놋쇠 잠수모(머리) · 달물결 상사 잠수복(갑옷).
// 시안(~/Desktop/목요일작업/심해시안/v3/work_gear dvBase.ts · gear_sheet·gear_clipcheck·gear_dye)의 그리는 코드를 그대로 옮겼다.
// 사냥 장비 표시(sgw.h.4? · sgw.a.4? — lib/rpg/huntGear)가 착용 목록에 있으면 seasonSetGear seasonGearOf가 dv_helmet·dv_suit로 바꿔
// 계절 꾸미기 자리(목 깃 → 몸판 → 머리)에 그린다 (setGearWear는 이 세트의 몸통·머리를 칠하지 않는다 — 자리만 차지).
// 도우미(torso·span·bigPaint·collarRow·adapt)는 겨울 출근룩(officeWearGear)과 같은 규칙: 칸(20×28) 밖·가장자리 1px에 닿으면 한 단계씩 줄여 다시 그린다.
// 천은 4톤(잠수복 심해 청록 · 잠수모 놋쇠 — DV_TONES). 반사띠·로고·납 벨트·리벳·유리창은 다른 색 계열이라 염색 밖.
// 잘림 검사: deepDiveGear.test.ts (칸 둘레 지킴 끔 · 17몸 × 4방향 × 28열).

type V = GearView;
type FB = string;
type T = { hi: Color; c: Color; lo: Color; deep: Color };

/** 잘림 검사용: 칸 밖이라 버려진 칠 */
export const CLIP = { drops: [] as [number, number][], viol: 0, soft: 0 };
/** 지금 그리는 프레임의 동작 묶음 (officeWearBeginFrame이 프레임마다 정한다) */
export const CTX = { group: "" };
let BIG = false;
let KING = false;
let TIER = 0;
const shearAt = (y: number) => (BIG && CTX.group === "act" ? Math.round(Math.max(0, 26 - y) / 8) : 0) + (KING && y >= 18 ? 4 : 0) + TIER;
const ring = (x: number, y: number) => x <= FIT_X0 + 1 + shearAt(y) || x >= FIT_X1 - 1 - shearAt(y) || y >= FIT_Y1 - 1;
/** 지금 그리는 꾸미기의 줄임 단계 (0 = 원래 크기) */
let SH = 0;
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
function adapt<A extends unknown[]>(fn: (...a: A) => void, key = "", opt: { layer?: boolean } = {}): (...a: A) => void {
  return (...a: A) => {
    const body =
      (a
        .slice(4)
        .filter((x) => typeof x === "string")
        .pop() as string) ?? "";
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
const brush = (g: Grid) => fit(safe(g));
/** 작은 장식용 붓: 칸 끝·가장자리 빈 칸이면 그 한 점만 조용히 뺀다 */
function soft(g: Grid): Grid {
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
function row(g: Grid, y: number, x0: number, x1: number, col: (x: number, a: number, b: number) => Color | null): void {
  for (let x = Math.max(1, x0); x <= Math.min(18, x1); x++) {
    if (ring(x, y) && !g.filled(x, y)) continue;
    const c = col(x, x0, x1);
    if (c !== null) g.set(x, y, c);
  }
}
/** 문자 그림 찍기 ('.' 투명) */
type W = { v: V; m: GearM; fb: FB; body: string; sit: number };
function torsoTB(w: W, long = 0): { top: number; bot: number } {
  const tall = w.fb === "tall";
  const sitDrop = w.sit === 1 ? 3 : w.sit === 2 ? 2 : 0;
  const top = w.body === "suit" ? w.m.neck : (tall ? 13 : 18) + sitDrop;
  const bot = Math.min(26, (w.sit === 1 ? 26 : 24 + (w.sit === 2 ? 1 : 0)) + (w.sit ? 0 : long));
  return { top, bot };
}
function span(w: W, y: number): [number, number] {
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
function inBall(w: W, x: number, y: number): boolean {
  const ry = w.sit ? 5.5 : 6;
  return ((x + 0.5 - w.m.cx) / 6.5) ** 2 + ((y + 0.5 - w.m.hy) / ry) ** 2 <= 1;
}
const bigTop = (w: W) => Math.round(w.m.hy) + (w.fb === "round" ? 2 : 4);
const neckY = (m: GearM, fb: FB) => (fb === "round" ? Math.round(m.hy) + 2 : fb === "sheet" ? Math.round(m.hy) + 4 : m.neck);
/** 큰 몸(동글이·이불)의 줄마다 [왼, 오른] (이미 칠한 칸 기준) */
function bigRows(g: Grid, w: W, top: number): Map<number, [number, number]> {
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
/** 이 프레임의 아바타 외곽선 색 (빈칸과 맞닿은 칠한 칸 중 가장 많은 색) */

// ── 공용 장식 색 (염색 밖) ──

/** 두건·키다리 기본 목도리 늘어진 끝(포인트 색 두 점)을 옷 색으로 */
function hideScarfTail(g: Grid, v: V, m: GearM, body: string, c: () => Color): void {
  if (body !== "hood" && body !== "tall") return;
  const { cx, neck } = m;
  const pts: [number, number][] =
    v === "down"
      ? [
          [cx + 2, neck + 1],
          [cx + 2, neck + 2],
        ]
      : v === "up"
        ? [
            [cx - 2, neck + 1],
            [cx - 2, neck + 2],
          ]
        : [
            [cx - (body === "tall" ? 3 : 4), neck + 1],
            [cx - (body === "tall" ? 3 : 4), neck],
          ];
  for (const [x, y] of pts) if (g.filled(x, y)) g.set(x, y, c());
}
const half = (fb: FB, body: string) => (fb === "tall" ? 3 : 4) + (objectBody(body) ? 1 : 0);
/** 기본 명암: 왼쪽 빛 한 칸 · 오른쪽 그늘 두 칸 */
const edge =
  (t: T, c: Color = t.c) =>
  (x: number, a: number, b: number): Color =>
    x === a ? t.hi : x === b ? t.deep : x === b - 1 ? t.lo : c;

/** 몸판 칠 (작은 몸): y0..low 줄 — pad로 양옆을 넓힌다 */
function torso(
  g: Grid,
  w: W,
  y0: number,
  low: number,
  cell: (x: number, y: number, a: number, b: number) => Color | null,
  pad: (y: number) => number = () => 0,
): void {
  const { bot } = torsoTB(w);
  for (let y = y0; y <= low; y++) {
    const [l, r0] = span(w, Math.min(y, bot));
    const p = pad(y);
    const L = l - (w.v === "side" ? Math.min(p, 1) : p);
    const R = r0 - 1 + p;
    row(g, y, L, R, (x, a, b) => cell(x, y, a, b));
  }
}
/** 발(짙은 외곽선 칸)인지 — 무릎 코트 밑단은 발을 남기고 그 둘레만 덮는다 */
/** 큰 몸(동글이·이불): 이미 칠한 칸만 (top 줄부터) */
function bigPaint(
  g: Grid,
  w: W,
  top: number,
  cell: (x: number, y: number, a: number, b: number, k: number, last: number) => Color | null,
): { L: Map<number, [number, number]>; last: number } {
  const L = bigRows(g, w, top);
  const ys = [...L.keys()];
  const last = ys.length ? Math.max(...ys) : top;
  for (const [y, [l, r]] of L)
    for (let x = l; x <= r; x++) {
      if (!g.filled(x, y)) continue;
      const c = cell(x, y, l, r, y - top, last);
      if (c !== null) g.set(x, y, c);
    }
  return { L, last };
}
/** 목 줄 (몸 기본 목도리 줄을 옷 깃으로 덮는다) */
function collarRow(
  g: Grid,
  v: V,
  m: GearM,
  fb: FB,
  body: string,
  cell: (x: number, a: number, b: number) => Color | null,
  extra = 0,
): { y: number; x0: number; x1: number } {
  const h = half(fb, body) + extra;
  const x0 = v === "side" ? m.cx - h + 1 : m.cx - h;
  const x1 = m.cx + h - 1;
  const y = neckY(m, fb);
  row(g, y, x0, x1, cell);
  return { y, x0, x1 };
}

// ── 심해 출장 패키지 ──
type T4 = T;
export const DV = {
  suit: { hi: 0x5fb4d2, c: 0x2f7fa0, lo: 0x22607c, deep: 0x163e54 } as T4,
  brass: { hi: 0xf8dc84, c: 0xd6a43c, lo: 0xa2721e, deep: 0x684412 } as T4,
};
const SUIT0 = { ...DV.suit };
const BRASS0 = { ...DV.brass };
/** 잠수복·잠수모 4톤 바꾸기 (null = 기본) — 염색 번호별 그림(dyed)이 그리는 동안만 쓴다 */
export function setDvDye(suit: T4 | null, brass: T4 | null): void {
  Object.assign(DV.suit, suit ?? SUIT0);
  Object.assign(DV.brass, brass ?? BRASS0);
}
// 염색 밖 장식: 형광 주황 반사띠 · 회사 로고(흰 바탕 + 빨간 달 도장) · 납 벨트 · 은 리벳 · 유리
const ORG = 0xff8a2a,
  ORG_LO = 0xc85a14;
const LOGO_W = 0xf4f6fa,
  LOGO_R = 0xd8323c;
const BELT = 0x34343e,
  BELT_HI = 0x5a5a68,
  BUCK = 0xd8dce6;
const RIV = 0xe8ecf2,
  RIV_LO = 0x9aa2b0;
const GLASS = 0x9adcf2;
const BOOT = 0x26222a,
  BOOT_HI = 0x4a4452;

function dvSuitBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const S = DV.suit;
  const g = brush(g0);
  const s = soft(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  if (bigBody(fb)) {
    const top = bigTop(w);
    const { L, last } = bigPaint(g, w, top, (x, y, l, r, k, lastY) => {
      if (y === lastY) return x === l ? BOOT_HI : BOOT;
      if (y === lastY - 2) return x === l ? BELT_HI : v === "down" && x === cx ? BUCK : BELT;
      if (k === 2) return x === l || x >= r - 1 ? (x === l ? S.hi : S.deep) : x % 2 ? ORG : ORG_LO;
      return edge(S)(x, l, r);
    });
    if (v === "down") {
      const q = L.get(top + 1);
      if (q && q[1] - 3 > cx) {
        s.set(q[1] - 3, top + 1, LOGO_W);
        s.set(q[1] - 2, top + 1, LOGO_R);
      }
    } else if (v === "up") for (let y = top; y < last - 2; y++) g.set(cx - 1, y, S.deep);
    return;
  }
  const n = neckY(m, fb);
  const { bot } = torsoTB(w);
  const low = bot;
  const beltY = Math.max(n + 3, low - 2);
  const stripeY = n + 2;
  torso(g, w, n + 1, low, (x, y, a, b) => {
    if (y === low) return x === a ? BOOT_HI : BOOT; // 무거운 장화
    if (y === beltY) return x === a ? BELT_HI : v === "down" && (x === cx - 1 || x === cx) ? BUCK : (x - a) % 3 === 1 ? BELT_HI : BELT; // 납 벨트
    if (y === stripeY && stripeY < beltY && (x === a || x === b)) return x === a ? ORG : ORG_LO; // 소매 반사띠 (양 끝만 — 작은 몸은 천이 보이게)
    return edge(S)(x, a, b);
  });
  if (v === "down") {
    // 왼가슴(보는 쪽 오른편) 회사 로고: 흰 바탕 + 빨간 달 도장
    const [, r0] = span(w, n + 1);
    if (r0 - 3 > cx) {
      s.set(r0 - 3, n + 1, LOGO_W);
      s.set(r0 - 2, n + 1, LOGO_R);
    }
    // 가운데 지퍼
    for (let y = n + 1; y < beltY; y++) if (y !== stripeY) g.set(cx - 1, y, S.lo);
  } else if (v === "side") {
    const [l0] = span(w, n + 1);
    s.set(l0 + 1, n + 1, LOGO_W);
    s.set(l0 + 2, n + 1, LOGO_R);
  } else {
    // 등: 산소 호스 자리 두 고리
    s.set(cx - 2, n + 1, RIV);
    s.set(cx + 1, n + 1, RIV);
    for (let y = n + 1; y < beltY; y++) if (y !== stripeY) g.set(cx - 1, y, S.deep);
  }
}
function dvSuitNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  if (bigBody(fb) && !objectBody(body)) return;
  if (objectBody(body)) return;
  hideScarfTail(g, v, m, body, () => DV.suit.c);
  collarRow(g, v, m, fb, body, (x, a, b) => (x === a ? DV.suit.c : x >= b - 1 ? DV.suit.deep : DV.suit.lo));
}

/** 놋쇠 잠수모: 머리보다 한 칸 큰 둥근 투구 + 앞 둥근 유리창(얼굴이 비친다) + 정수리 공기 밸브 + 목 둘레 놋쇠 깃(은 리벳) */
function dvHelmetHead(g0: Grid, v: V, m: GearM, fb: FB): void {
  const B = DV.brass;
  const before = g0.px.slice();
  const g = brush(g0);
  const s = soft(g0);
  const { cx, hy } = m;
  const big = bigBody(fb);
  const wet = CTX.group === "water";
  const grow = wet ? 0 : Math.max(0, 1 - SH);
  const rx = m.rx + grow;
  const ry = m.ry + grow;
  const yTop = Math.ceil(hy - ry);
  const yBot = (big ? Math.round(hy) + 1 : m.neck - 1) - (wet ? 2 : 0);
  const rows = new Map<number, [number, number]>();
  for (let y = yTop; y <= yBot; y++) {
    const d = (y + 0.5 - hy) / ry;
    const ad = Math.abs(d);
    const h = ad >= 1 ? (y > hy ? rx * 0.75 : 0) : rx * Math.pow(1 - Math.pow(ad, 2.6), 1 / 2.6); // 둥근 돔 (위가 뾰족하지 않게)
    if (h < 0.6) continue;
    // 12/5 게임 옮김: 두 단계 넘게 줄여야 하는 몸(왕관 외형 담비털 망토 자리·컵·튜브·동글이 큰 동작)은 투구를 한 칸씩 더 좁힌다 (아래쪽 줄 먼저)
    const cut = SH > 1 ? (y > hy ? SH - 1 : Math.ceil((SH - 1) / 2)) : 0;
    const a = Math.round(cx - h) + cut,
      b = Math.round(cx + h) - 1 - cut;
    rows.set(y, [a, b]);
    for (let x = a; x <= b; x++) {
      const lx = (x + 0.5 - cx) / rx,
        ly = (y + 0.5 - hy) / ry;
      const l = -lx * 0.6 - ly * 0.8;
      let c = l > 0.5 ? B.hi : l > -0.15 ? B.c : l > -0.6 ? B.lo : B.deep;
      if (x === b || y === yBot) c = B.deep;
      if (wet && !g0.filled(x, y)) continue; // 물속: 머리 실루엣 안만 칠한다 (테두리·등급 테가 그대로)
      g.set(x, y, c);
    }
  }
  // 정수리 밸브 (두 칸) — 칸 위 여백이 없으면 soft가 조용히 뺀다
  s.set(cx - 1, yTop - 1, RIV);
  s.set(cx, yTop - 1, RIV_LO);
  // 목 깃: 머리보다 한 칸 넓게, 은 리벳 한 칸 건너
  const cy = wet ? -99 : big ? yBot + 1 : m.neck;
  const ch = (big ? 3 : half(fb, "hood")) + 1 - SH;
  const ca = v === "side" ? cx - ch + 1 : cx - ch;
  const cb = cx + ch - 1;
  for (let x = ca; x <= cb; x++) g.set(x, cy, x === ca ? B.hi : x >= cb - 1 ? B.deep : (x - ca) % 2 === 1 ? RIV : B.lo);
  const orig = (x: number, y: number) => {
    const p = before[y * g0.w + x];
    return p & 255 ? p >>> 8 : B.deep;
  };
  // 12/5 게임 옮김: 유리창 테·유리는 이미 칠한 칸(투구·머리) 위에만 — 물속(투구를 머리 실루엣 안만 칠할 때)·컵·튜브 몸에서 창 테가 칸 가장자리 빈칸으로 새지 않게
  const glass = (x: number, y: number, k = 0.5) => g0.filled(x, y) && g.set(x, y, mix(orig(x, y), GLASS, k));
  const rim = (x: number, y: number, c: Color) => g0.filled(x, y) && g.set(x, y, c);
  if (v === "up") {
    // 뒤: 세로 이음매 + 공기 호스 꼭지 두 개
    for (let y = yTop + 1; y < yBot; y++) g.set(cx - 1, y, B.lo);
    const hy2 = Math.round(hy);
    s.set(cx - 3, hy2, RIV);
    s.set(cx + 2, hy2, RIV);
    s.set(cx - 3, hy2 + 1, RIV_LO);
    s.set(cx + 2, hy2 + 1, RIV_LO);
    return;
  }
  const e = eyes(fb, v, m);
  if (v === "side") {
    const ex = e.xs[0];
    const l = ex - 2,
      r = Math.min(ex + 1, (rows.get(e.y)?.[1] ?? ex + 1) - 1);
    for (let y = e.y - 2; y <= e.y + 2; y++)
      for (let x = l - 1; x <= r + 1; x++) {
        const inside = x >= l && x <= r && y >= e.y - 1 && y <= e.y + 1;
        const corner = (x === l - 1 || x === r + 1) && (y === e.y - 2 || y === e.y + 2);
        if (corner) continue;
        if (inside) glass(x, y);
        else rim(x, y, x === r + 1 || y === e.y + 2 ? B.deep : B.lo);
      }
    g.set(l, e.y - 1, 0xffffff);
    return;
  }
  const [a0, b0] = [e.xs[0], e.xs[e.xs.length - 1]];
  const l = a0 - 1,
    r = b0 + 1;
  for (let y = e.y - 2; y <= e.y + 2; y++)
    for (let x = l - 1; x <= r + 1; x++) {
      const inside = x >= l && x <= r && y >= e.y - 1 && y <= e.y + 1;
      const corner = (x === l - 1 || x === r + 1) && (y === e.y - 2 || y === e.y + 2);
      if (corner) continue;
      if (inside) glass(x, y);
      else rim(x, y, y === e.y - 2 && x === l ? B.hi : x === r + 1 || y === e.y + 2 ? B.deep : B.lo);
    }
  g.set(l, e.y - 1, 0xffffff);
  g.set(l + 1, e.y - 1, mix(0xffffff, GLASS, 0.5));
  // 창 양옆 볼트
  for (const bx of [l - 2, r + 2]) if ((g0.get(bx, e.y) & 255) === 255) s.set(bx, e.y, RIV); // 투구 칠 위에만 (등급 테·외곽선 칸은 건드리지 않는다)
}

const DV_BASE: Record<"dv_suit" | "dv_helmet", SsItem> = {
  dv_suit: { back: dvSuitBack, neck: dvSuitNeck },
  dv_helmet: { covers: true, hidesEars: true, head: dvHelmetHead },
};
const t4 = (c: DeepDyeTone): T4 => ({ hi: c[0], c: c[1], lo: c[2], deep: c[3] });
/** 염색 번호 n(1..3)이면 그리는 동안만 천·놋쇠 4톤을 바꾼다 (0 = 기본 그대로) */
function dyed<A extends unknown[]>(n: number, fn: ((...a: A) => void) | undefined): ((...a: A) => void) | undefined {
  if (!fn || !n) return fn;
  const d = DEEP_GEAR_DYES[n];
  return (...a: A) => {
    setDvDye(t4(d.suit), t4(d.brass));
    try {
      fn(...a);
    } finally {
      setDvDye(null, null);
    }
  };
}
/** 12/5 염색 번호별 그림 id: dv_suit·dv_helmet (0 기본) · dv_suit_1..3 · dv_helmet_1..3 (lib/deep/gearDye DEEP_GEAR_DYES) */
export const dvDyeId = (base: "dv_suit" | "dv_helmet", n: number) => (n > 0 ? `${base}_${n}` : base);
const DV_RAW: Record<string, SsItem> = {};
for (let n = 0; n < DEEP_GEAR_DYES.length; n++)
  for (const [id, it] of Object.entries(DV_BASE) as ["dv_suit" | "dv_helmet", SsItem][])
    DV_RAW[dvDyeId(id, n)] = {
      ...it,
      ...(it.back ? { back: dyed(n, it.back) } : {}),
      ...(it.neck ? { neck: dyed(n, it.neck) } : {}),
      ...(it.head ? { head: dyed(n, it.head) } : {}),
    };
export const DV_ITEMS: Readonly<Record<string, SsItem>> = Object.fromEntries(
  // 줄임 단계(STICKY)는 염색 번호와 상관없이 같은 그림끼리 나눠 쓴다 (색만 바꿔도 모양이 같게)
  Object.entries(DV_RAW).map(([id, it]) => [
    id,
    {
      ...it,
      ...(it.neck ? { neck: adapt(it.neck, `${id.replace(/_\d$/, "")}.neck`) } : {}),
      ...(it.back ? { back: adapt(it.back, `${id.replace(/_\d$/, "")}.back`) } : {}),
      ...(it.head ? { head: adapt(it.head, `${id.replace(/_\d$/, "")}.head`) } : {}),
    },
  ]),
);
export function dvBeginFrame(group: string): void {
  CTX.group = group;
}

/** 염색 묶음 (4톤 [빛, 바탕, 그늘, 가장 짙은 선]): 잠수복 천 · 잠수모 놋쇠 — 시안 gear_dye */
export const DV_TONES: Readonly<Record<"dv_suit" | "dv_helmet", readonly [Color, Color, Color, Color]>> = {
  dv_suit: [DV.suit.hi, DV.suit.c, DV.suit.lo, DV.suit.deep],
  dv_helmet: [DV.brass.hi, DV.brass.c, DV.brass.lo, DV.brass.deep],
};

// ── 아이콘 16×16 (시안 gear_icons 그대로 — 테두리는 시안처럼 이웃 색을 어둡게 한 외곽선) ──

export type DvPiece = "weapon" | "armor" | "head" | "acc1" | "acc2";
const DK = 0x16121a;
/** 시안 lib.js outline: 빈 칸 중 이웃(위아래좌우)에 칠이 있으면 그중 가장 어두운 색을 k만큼 검게 + 보라 검정 30% */
export function dvOutline(g: Grid, k = 0.5): Grid {
  const W = g.w;
  const H = g.h;
  const src = g.px.slice();
  const lum = (c: Color) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15;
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
      ] as const) {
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
      g.set(x, y, mix(mix(best, 0, k), DK, 0.3), 254);
    }
  return g;
}
/** 둥근 판 (ramp = 왼쪽 위 빛 → 오른쪽 아래 그늘 4톤) */
function circ(g: Grid, cx: number, cy: number, r: number, c: Color, ramp?: readonly Color[]): void {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > r) continue;
      if (ramp) {
        const l = ((x - cx) * -0.6 + (y - cy) * -0.8) / r;
        const k = l > 0.45 ? 0 : l > -0.1 ? 1 : l > -0.6 ? 2 : 3;
        g.set(x, y, ramp[Math.min(ramp.length - 1, k)]);
      } else g.set(x, y, c);
    }
}
function ell(g: Grid, cx: number, cy: number, rx: number, ry: number, c: Color): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) g.set(x, y, c);
}
function seg(g: Grid, x0: number, y0: number, x1: number, y1: number, c: Color): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0 || 1;
  for (let i = 0; i <= n; i++) g.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
}
const ICON_PAINT: Record<DvPiece, (g: Grid) => void> = {
  /** 결재용 작살: 나무 자루 + 손잡이 감개 + 쇠 작살촉·미늘 + 결재 서류 꼬리표(빨간 도장) */
  weapon(g) {
    const wood = 0x9a6234,
      woodL = 0xc88a50,
      woodD = 0x6a3e1e,
      st = 0xc8d0dc,
      stL = 0xf4f8fc,
      stD = 0x7a8496;
    for (let i = 0; i < 9; i++) {
      g.set(2 + i, 13 - i, i % 3 === 0 ? woodD : wood);
      g.set(3 + i, 13 - i, woodL);
    }
    g.set(1, 14, 0x3a2a3a);
    g.set(2, 14, 0x3a2a3a);
    g.set(1, 13, 0x5a4058);
    g.set(2, 12, 0x5a4058);
    g.set(12, 3, st);
    g.set(11, 4, st);
    g.set(12, 4, stD);
    g.set(13, 2, stL);
    g.set(14, 1, stL);
    g.set(13, 3, st);
    g.set(12, 2, stL);
    g.set(14, 2, st);
    g.set(13, 1, stL);
    g.set(10, 3, stD);
    g.set(9, 2, st);
    g.set(13, 5, stD);
    g.set(14, 6, st);
    g.rect(4, 4, 4, 5, 0xf4f0e4);
    g.hline(4, 7, 4, 0xffffff);
    g.set(5, 6, 0xd8323c);
    g.set(6, 6, 0xd8323c);
    g.set(5, 7, 0xd8323c);
    g.set(6, 7, 0xa8202a);
    g.hline(4, 7, 8, 0xc8c0aa);
    g.set(7, 9, 0xb8b0a0);
    g.set(8, 10, 0xb8b0a0);
  },
  /** 달물결 상사 잠수복: 심해 청록 천 + 주황 반사띠 + 가슴 로고 + 납 벨트 + 장화 */
  armor(g) {
    const S = DV_TONES.dv_suit;
    const [hi, c, lo, deep] = S;
    g.rect(4, 2, 8, 2, c);
    g.rect(2, 3, 12, 6, c);
    g.rect(4, 8, 8, 5, c);
    g.rect(4, 13, 3, 2, c);
    g.rect(9, 13, 3, 2, c);
    for (let y = 3; y < 15; y++)
      for (let x = 1; x < 15; x++) {
        if (!g.filled(x, y)) continue;
        if (!g.filled(x - 1, y)) g.set(x, y, hi);
        else if (!g.filled(x + 1, y) || !g.filled(x + 2, y)) g.set(x, y, lo);
      }
    g.rect(6, 2, 4, 1, deep);
    g.vline(7, 4, 10, lo);
    for (let x = 2; x < 14; x++) if (g.filled(x, 5)) g.set(x, 5, x % 2 ? 0xff8a2a : 0xc85a14);
    g.set(9, 3, 0xf4f6fa);
    g.set(10, 3, 0xd8323c);
    for (let x = 4; x < 12; x++) g.set(x, 10, x === 7 || x === 8 ? 0xd8dce6 : 0x34343e);
    g.hline(4, 6, 14, 0x26222a);
    g.hline(9, 11, 14, 0x26222a);
    g.set(2, 8, 0xff8a2a);
    g.set(13, 8, 0xc85a14);
  },
  /** 놋쇠 잠수모: 둥근 놋쇠 투구 + 둥근 유리창 + 리벳 깃 + 정수리 밸브 */
  head(g) {
    const [hi, c, lo, deep] = DV_TONES.dv_helmet;
    circ(g, 8, 7.5, 6.4, 0, [hi, c, lo, deep]);
    g.rect(2, 12, 12, 3, lo);
    g.hline(2, 13, 12, c);
    for (let x = 3; x < 14; x += 2) g.set(x, 13, 0xe8ecf2);
    g.hline(2, 13, 14, deep);
    ell(g, 8, 7.5, 3.2, 3.0, 0x6aa8c0);
    ell(g, 8, 7.5, 2.4, 2.2, 0x9adcf2);
    g.set(6, 6, 0xffffff);
    g.set(7, 5, 0xffffff);
    g.set(9, 9, 0x5a90a8);
    for (const [x, y] of [
      [4, 4],
      [12, 4],
      [3, 8],
      [13, 8],
    ] as const)
      g.set(x, y, 0xe8ecf2);
    g.set(7, 0, 0xc4cad6);
    g.set(8, 0, 0x8e96a6);
  },
  /** 출장용 산소통: 노란 쌍둥이 통 + 은 밸브 + 끈·버클 + 회사 스티커 */
  acc1(g) {
    const Y = 0xf2c43a,
      YL = 0xfde28a,
      YD = 0xb88a1a,
      YDD = 0x7a5a12;
    for (const ox of [3, 8]) {
      g.rect(ox, 4, 5, 10, Y);
      g.vline(ox, 4, 13, YL);
      g.vline(ox + 3, 4, 13, YD);
      g.vline(ox + 4, 4, 13, YDD);
      g.hline(ox + 1, ox + 3, 3, Y);
      g.hline(ox, ox + 4, 14, YD);
      g.hline(ox + 1, ox + 3, 15, YDD);
      g.set(ox + 1, 5, 0xffffff);
    }
    g.rect(6, 1, 4, 2, 0xc4cad6);
    g.hline(6, 9, 1, 0xf4f6fa);
    g.set(5, 2, 0x8e96a6);
    g.set(10, 2, 0x8e96a6);
    g.hline(3, 12, 8, 0x3a3a48);
    g.hline(3, 12, 9, 0x2a2a34);
    g.set(7, 8, 0xd8dce6);
    g.set(8, 8, 0xd8dce6);
    g.rect(9, 10, 2, 2, 0xf4f6fa);
    g.set(10, 11, 0xd8323c);
  },
  /** 야근 수심계: 손목 줄 + 은 테 + 남색 판 + 빨간 칸(야근)을 가리키는 바늘 */
  acc2(g) {
    const strap = 0x3a3a48,
      strapL = 0x5a5a68;
    g.rect(6, 0, 4, 4, strap);
    g.rect(6, 12, 4, 4, strap);
    g.vline(6, 0, 3, strapL);
    g.vline(6, 12, 15, strapL);
    g.set(7, 14, 0x9aa2b0);
    circ(g, 8, 8, 5.4, 0, [0xf4f6fa, 0xc4cad6, 0x8e96a6, 0x5a606e]);
    circ(g, 8, 8, 4.2, 0x14304a);
    ell(g, 8, 8, 3.4, 3.4, 0x1c4a6a);
    for (const [x, y] of [
      [8, 4],
      [11, 8],
      [8, 11],
      [4, 8],
    ] as const)
      g.set(x, y, 0x9adcf2);
    g.set(10, 10, 0xff4a3a);
    g.set(11, 9, 0xff4a3a);
    g.set(10, 11, 0xd8323c);
    seg(g, 8, 8, 6, 5, 0xffe07a);
    g.set(8, 8, 0xffffff);
    g.set(13, 7, 0xd6a43c);
    g.set(14, 7, 0xa2721e);
  },
};
/** 아이콘 칠만 (외곽선 없이 — 사냥 장비창 인형이 무기를 손에 쥘 때 쓴다) */
export function dvIconRaw(piece: DvPiece): Grid {
  const g = new Grid(16, 16);
  ICON_PAINT[piece](g);
  return g;
}
/** 결재용 작살 손잡이 자리 (인형 손에 맞춘다) */
export const DV_WEAPON_GRIP: [number, number] = [2, 13];
/** 가방·장비 칸 아이콘 16×16 (외곽선까지) */
export function dvIconGrid(piece: DvPiece): Grid {
  return dvOutline(dvIconRaw(piece));
}
