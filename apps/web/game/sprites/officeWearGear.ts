import type { GearM, GearView } from "./avatarGear";
import { Grid, type Color } from "./pixel";
import { bodyTier } from "@tomb/protocol";
import { bigBody, FIT_X0, FIT_X1, FIT_Y1, iconOf, NB_NUDGES, nbArgs, nudgeM, objectBody, safe, SAFE_TOP, type SsItem } from "./seasonSetKit";

// 11/29 잡화점 「옷」 겨울 출근룩 여섯 벌 (protocol items.ts wo_* — 일반 상점 24시간·영구 ×4, 능력치 없음, 염색 기본).
// 시안(~/Desktop/목요일작업/겨울출근룩시안 00~08, 검사스크립트/gear.ts)을 그대로 옮겼다 — 운영자 11/29 그대로 승인.
// 옷 칸은 몸 아래 몇 줄에만 보여서 (두건 = 목 줄 + 네 줄) 벌마다 윤곽·무늬가 다른 큰 특징 하나씩:
//  wo_vest    판교 패딩 조끼      = 양옆 흰 셔츠 소매 + 조끼 밑으로 나온 셔츠 자락 + 납작한 가로 누빔 + 은 지퍼
//  wo_cardi   야근 꽈배기 가디건   = 겨자색 세로 꽈배기 줄 + 열린 앞섶(셔츠·느슨한 넥타이) + 갈색 단추 + 소매 끝 파란 볼펜 점
//  wo_duffle  퇴근길 더플코트     = 크림 토글 단추 줄 + 등에 늘어진 모자 + 빨간 체크 머플러 (앞으로 늘어진 끝)
//  wo_chester 출장 체스터 코트    = 무릎 길이 웜그레이 울 + 노치 깃 V(셔츠·넥타이) + 어깨에서 허리로 비스듬한 가방 끈 자국 + 뒤트임
//  wo_turtle  임원 회의 터틀넥    = 검정 골지 목 + 숯색 초크 스트라이프 블레이저(은단추 하나) + 검정 바지
//  wo_ceo     대표님 캐시미어 코트 = 발목까지 내려와 발을 덮는 낙타색 롱코트를 앞을 열어 입은 모습 (짙은 정장·와인 넥타이) + 금단추 두 줄
// 천은 한 색 계열 4톤 (빛·바탕·그늘·가장 짙은 선 — gearDye GEAR_DYE_REGIONS는 OFFICE_WEAR_TONES와 같아야 한다: officeWearGear.test).
// 셔츠·넥타이·토글·머플러·터틀넥·바지·금단추·볼펜 자국은 다른 색 계열이라 염색 밖.
// 규칙은 selectGear와 같다: 시트 칸(20×28) 밖·가장자리 1px에 닿으면 adapt가 한 단계씩 줄여 다시 그리고(이 여섯 벌은 지금 모든 몸·동작에서 줄일 일이 없다),
// 큰 칠은 row()가 가장자리 빈칸을 건너뛴다. 잘림 검사: officeWearGear.test.ts (칸 둘레 지킴 끔 · 17몸 × 4방향 × 28열).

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
    const body = (a.slice(4).filter((x) => typeof x === "string").pop() as string) ?? "";
    const sk = `${key}|${body}|${a[1]}|${a[4] === "back" || a[4] === "front" ? a[4] : ""}|${CTX.group}`;
    const g = a[0] as Grid;
    const snap = g.px.slice();
    const d0 = CLIP.drops.length;
    BIG = bigBody(a[3] as string);
    // 손 칸 그림은 빈 레이어에 맨 나중에 그려 얹는다 → 왕관 외형 담비털 망토(나중에 퍼지는 몸통 덧그림)와 상관없다
    KING = !opt.layer && a.includes("king");
    TIER = a.some((v) => typeof v === "string" && bodyTier(v) !== null) ? 1 : 0;
    const s0 = CLIP.soft;
    let ok = false;
    for (let s = STICKY.get(sk) ?? 0; s <= 10; s++) {
      g.px.set(snap);
      CLIP.drops.length = d0;
      CLIP.soft = s0;
      const v0 = CLIP.viol;
      SH = s;
      fn(...a);
      if (CLIP.viol === v0) {
        ok = true;
        break;
      }
    }
    if (SH > (STICKY.get(sk) ?? 0)) STICKY.set(sk, SH);
    // 12/12 하이엔드 외형: 줄여도 걸리거나 작은 장식 한 점이 칸 끝 빈칸이라 빠지면 그 프레임만 1px 옮겨 다시 (seasonSetKit NB_NUDGES).
    //  옮겨도 안 되면 줄인 그림 그대로
    if ((!ok || CLIP.soft > s0) && nbArgs(a)) {
      const keep = { px: g.px.slice(), drops: CLIP.drops.slice(d0), soft: CLIP.soft, sh: SH, viol: CLIP.viol };
      let hit = false;
      for (const [dx, dy] of NB_NUDGES) {
        if (hit) break;
        const b = [...a] as unknown as A;
        (b as unknown[])[2] = nudgeM(a[2] as GearM, dx, dy);
        for (let s = 0; s <= 10 && !hit; s++) {
          g.px.set(snap);
          CLIP.drops.length = d0;
          CLIP.soft = s0;
          const v0 = CLIP.viol;
          SH = s;
          fn(...b);
          hit = CLIP.viol === v0 && CLIP.soft === s0;
        }
      }
      if (hit) CLIP.viol = keep.viol;
      else if (ok) {
        g.px.set(keep.px);
        CLIP.drops.length = d0;
        CLIP.drops.push(...keep.drops);
        CLIP.soft = keep.soft;
        SH = keep.sh;
        CLIP.viol = keep.viol;
      }
    }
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
const SHIRT: T = { hi: 0xf8f9fc, c: 0xe4e8f0, lo: 0xbcc3d2, deep: 0x9098ac };
const GOLD = 0xf2c64a;
const GOLD_LO = 0xb8861c;

/** 두건·키다리 기본 목도리 늘어진 끝(포인트 색 두 점)을 옷 색으로 */
function hideScarfTail(g: Grid, v: V, m: GearM, body: string, c: () => Color): void {
  if (body !== "hood" && body !== "tall") return;
  const { cx, neck } = m;
  const pts: [number, number][] = v === "down" ? [[cx + 2, neck + 1], [cx + 2, neck + 2]] : v === "up" ? [[cx - 2, neck + 1], [cx - 2, neck + 2]] : [[cx - (body === "tall" ? 3 : 4), neck + 1], [cx - (body === "tall" ? 3 : 4), neck]];
  for (const [x, y] of pts) if (g.filled(x, y)) g.set(x, y, c());
}
const half = (fb: FB, body: string) => (fb === "tall" ? 3 : 4) + (objectBody(body) ? 1 : 0);
/** 기본 명암: 왼쪽 빛 한 칸 · 오른쪽 그늘 두 칸 */
const edge = (t: T, c: Color = t.c) => (x: number, a: number, b: number): Color => (x === a ? t.hi : x === b ? t.deep : x === b - 1 ? t.lo : c);

/** 몸판 칠 (작은 몸): y0..low 줄 — pad로 양옆을 넓힌다 */
function torso(g: Grid, w: W, y0: number, low: number, cell: (x: number, y: number, a: number, b: number) => Color | null, pad: (y: number) => number = () => 0): void {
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
const isFoot = (g: Grid, x: number, y: number) => {
  const v = g.get(x, y);
  if (!(v & 255)) return false;
  const c = v >>> 8;
  return ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255) < 200;
};
/** 큰 몸(동글이·이불): 이미 칠한 칸만 (top 줄부터) */
function bigPaint(g: Grid, w: W, top: number, cell: (x: number, y: number, a: number, b: number, k: number, last: number) => Color | null): { L: Map<number, [number, number]>; last: number } {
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
function collarRow(g: Grid, v: V, m: GearM, fb: FB, body: string, cell: (x: number, a: number, b: number) => Color | null, extra = 0): { y: number; x0: number; x1: number } {
  const h = half(fb, body) + extra;
  const x0 = v === "side" ? m.cx - h + 1 : m.cx - h;
  const x1 = m.cx + h - 1;
  const y = neckY(m, fb);
  row(g, y, x0, x1, cell);
  return { y, x0, x1 };
}

// ═════════ 1. 판교 패딩 조끼 (2,400P) ═════════
export const VEST: T = { hi: 0x6a90d6, c: 0x3e64ac, lo: 0x2c4a88, deep: 0x1c3062 };
const ZIP = 0xd8dce6;
const TIE_V = 0xc23a4a;
const TIE_V_LO = 0x8a2232;
function vestBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const s = soft(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  if (bigBody(fb)) {
    const top = bigTop(w);
    const { L } = bigPaint(g, w, top, (x, y, l, r, k, lastY) => {
      if (y === lastY) return x === l ? SHIRT.c : x >= r - 1 ? SHIRT.lo : SHIRT.hi; // 셔츠 자락
      if (k <= 1 && (x === l || x === r)) return x === l ? SHIRT.hi : SHIRT.lo; // 소매
      if (k > 0 && k % 2 === 0) return x >= r - 1 ? VEST.deep : VEST.lo; // 누빔선
      if (v === "down" && x === cx) return ZIP;
      return edge(VEST)(x, l, r);
    });
    if (v === "down") {
      s.set(cx - 1, top, SHIRT.hi);
      s.set(cx, top, TIE_V);
      const q = L.get(top + 1);
      if (q && q[1] - 2 > cx + 1) s.set(q[1] - 2, top + 1, SHIRT.hi);
    }
    return;
  }
  const n = neckY(m, fb);
  const { bot } = torsoTB(w);
  const low = bot;
  const arm = n + 2; // 소매가 보이는 마지막 줄
  torso(g, w, n + 1, low, (x, y, a, b) => {
    if (y === low) return x === a ? SHIRT.c : x >= b - 1 ? SHIRT.lo : SHIRT.hi; // 셔츠 자락
    if (v !== "side" && y <= arm && (x === a || x === b)) return x === a ? SHIRT.hi : SHIRT.lo; // 양옆 셔츠 소매
    if (v === "side" && y <= arm && x === a) return SHIRT.c;
    if (y === low - 1) return x >= b - 1 ? VEST.deep : x === a ? VEST.c : VEST.lo; // 조끼 밑단
    const k = y - (n + 1);
    if (k > 0 && k % 2 === 0) return x >= b - 1 ? VEST.deep : VEST.lo; // 납작한 누빔 박음선
    return edge(VEST)(x, a, b);
  });
  if (v === "down") {
    // V 목선 안 셔츠 + 넥타이 → 은 지퍼
    g.set(cx - 1, n + 1, SHIRT.hi);
    g.set(cx, n + 1, TIE_V);
    for (let y = n + 2; y < low - 1; y++) g.set(cx, y, y === n + 2 ? TIE_V_LO : ZIP);
    g.set(cx - 1, n + 2, VEST.hi);
    // 왼가슴 작은 상표
    const [, r0] = span(w, n + 2);
    if (r0 - 3 > cx + 1) s.set(r0 - 3, n + 2, SHIRT.hi);
  } else if (v === "side") {
    for (let y = n + 2; y < low - 1; y++) s.set(span(w, y)[1] - 2, y, ZIP);
    s.set(span(w, n + 1)[1] - 1, n + 1, SHIRT.hi);
  } else {
    for (let y = n + 2; y < low - 1; y++) g.set(cx - 1, y, VEST.lo);
  }
}
function vestNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  if (bigBody(fb) && !objectBody(body)) return;
  if (!objectBody(body)) hideScarfTail(g, v, m, body, () => VEST.c);
  // 셔츠 깃 (흰) + 조끼 깃 테 (남색)
  const { y } = collarRow(g, v, m, fb, body, (x, a, b) =>
    v === "down" ? (x === cx - 1 || x === cx ? SHIRT.hi : x === cx - 2 || x === cx + 1 ? SHIRT.c : x === a ? VEST.hi : x >= b - 1 ? VEST.lo : VEST.c) : v === "side" ? (x >= b - 1 ? SHIRT.hi : edge(VEST)(x, a, b)) : x >= b - 1 ? VEST.lo : VEST.c,
  );
  if (v === "down") g.set(cx, y, TIE_V);
}

// ═════════ 2. 야근 꽈배기 가디건 (2,800P) ═════════
export const CARD: T = { hi: 0xf2cc6a, c: 0xd8a63a, lo: 0xae7e22, deep: 0x7c5614 };
const BTN = 0x5a3a22;
const INK = 0x2a4ed8;
const TIE_C = 0x3a4a8a;
const TIE_C_LO = 0x26305e;
/** 꽈배기: 세 칸마다 한 줄기 (빛·바탕이 한 줄마다 엇갈려 꼬인다) + 줄기 사이 골 */
function cableCell(x: number, y: number, a: number, b: number): Color {
  if (x === a) return CARD.hi;
  if (x === b) return CARD.deep;
  if (x === b - 1) return CARD.lo;
  const k = (x - a + 40) % 3;
  if (k === 0) return CARD.lo;
  // 두 칸 줄기: 세 줄마다 왼→오른으로 비스듬히 꼬인 빛 (k 1 → 다음 줄 k 2)
  const t = (y + 40) % 3;
  return (k === 1 && t === 0) || (k === 2 && t === 1) ? CARD.hi : CARD.c;
}
function cardBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const s = soft(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  if (bigBody(fb)) {
    const top = bigTop(w);
    const { last } = bigPaint(g, w, top, (x, y, l, r, k, lastY) => {
      if (y === lastY) return (x + 40) % 2 ? CARD.lo : CARD.c; // 골지
      if (v === "down" && (x === cx - 1 || x === cx) && k <= 1) return x === cx - 1 ? SHIRT.hi : k === 0 ? TIE_C : TIE_C_LO;
      return cableCell(x, y, l, r);
    });
    if (v === "down") s.set(cx, Math.min(last - 1, top + 3), BTN);
    return;
  }
  const n = neckY(m, fb);
  const low = torsoTB(w).bot;
  torso(g, w, n + 1, low, (x, y, a, b) => {
    if (y === low) return x === a ? CARD.c : x >= b - 1 ? CARD.deep : (x + 40) % 2 ? CARD.lo : CARD.c; // 골지 밑단
    return cableCell(x, y, a, b);
  });
  const open = Math.min(low - 2, n + 2); // 셔츠가 보이는 마지막 줄
  if (v === "down") {
    // 열린 앞섶: 셔츠 + 느슨하게 풀어 한쪽으로 돌아간 넥타이 → 아래는 앞여밈 + 단추
    for (let y = n + 1; y <= open; y++) {
      g.set(cx - 1, y, SHIRT.hi);
      g.set(cx, y, SHIRT.c);
    }
    g.set(cx - 1, n + 1, TIE_C);
    if (open > n + 1) g.set(cx, open, TIE_C_LO);
    g.set(cx - 2, n + 1, CARD.hi);
    g.set(cx + 1, n + 1, CARD.lo);
    for (let y = open + 1; y < low; y++) g.set(cx, y, CARD.deep);
    for (let y = open + 1; y < low; y += 2) s.set(cx - 1, y, BTN);
    // 처진 주머니 + 소매 끝 볼펜 자국 (보는 사람 왼쪽)
    const py = low - 2;
    if (py > open) {
      const [l0, r0] = span(w, Math.min(py, torsoTB(w).bot));
      s.set(l0 + 2, py, CARD.deep);
      s.set(l0 + 3, py, CARD.deep);
      s.set(r0 - 4, py, CARD.deep);
      s.set(r0 - 3, py, CARD.deep);
      s.set(l0 + 1, py - 1, INK);
      s.set(l0 + 1, py + 1, INK);
    }
  } else if (v === "side") {
    for (let y = n + 1; y <= open; y++) g.set(span(w, y)[1] - 1, y, SHIRT.hi);
    for (let y = open + 1; y < low; y += 2) s.set(span(w, Math.min(y, torsoTB(w).bot))[1] - 2, y, BTN);
    const py = low - 2;
    s.set(cx, py - 1, INK);
    s.set(cx + 1, py, INK);
  }
}
function cardNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  if (bigBody(fb) && !objectBody(body)) return;
  if (!objectBody(body)) hideScarfTail(g, v, m, body, () => CARD.c);
  const { y } = collarRow(g, v, m, fb, body, (x, a, b) =>
    v === "down" ? (x === cx - 1 || x === cx ? SHIRT.hi : x === cx - 2 || x === cx + 1 ? CARD.hi : x === a ? CARD.hi : x >= b - 1 ? CARD.lo : CARD.c) : v === "side" ? (x === b ? SHIRT.hi : x === b - 1 ? CARD.hi : edge(CARD)(x, a, b)) : (x + 40) % 2 ? CARD.c : CARD.hi,
  );
  if (v === "down") g.set(cx - 1, y, TIE_C);
}

// ═════════ 3. 퇴근길 더플코트 (3,200P) ═════════
export const DUF: T = { hi: 0x4e9a72, c: 0x2e7452, lo: 0x1e5a3e, deep: 0x123c28 };
const TOG = 0xf2e4c0;
const TOG_LO = 0xc8b088;
const ROPE = 0x5a3e26;
const MUF = 0xd03a3a;
const MUF_LO = 0x9a2228;
const MUF_X = 0x283258;
const MUF_W = 0xf4e8d0;
const mufCell = (x: number, y: number): Color => ((x + 40) % 3 === 0 ? MUF_X : (y + 40) % 2 === 0 && (x + 40) % 3 === 1 ? MUF_W : (x + y + 40) % 2 ? MUF : MUF_LO);
function dufBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const s = soft(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  if (bigBody(fb)) {
    const top = bigTop(w);
    const { L } = bigPaint(g, w, top, (x, y, l, r) => edge(DUF)(x, l, r));
    if (v === "down") {
      for (const k of [1, 3]) {
        const y = top + k;
        if (!L.has(y)) continue;
        s.set(cx - 1, y, TOG);
        s.set(cx, y, TOG_LO);
        s.set(cx + 1, y, ROPE);
      }
    } else if (v === "up") {
      for (const [dy, a, b] of [[0, -3, 2], [1, -3, 2], [2, -2, 1]] as const)
        for (let x = cx + a; x <= cx + b; x++) if (g0.filled(x, top + dy)) g.set(x, top + dy, dy === 2 ? DUF.deep : x === cx + a || x === cx + b ? DUF.deep : DUF.hi);
    }
    return;
  }
  const n = neckY(m, fb);
  const { bot } = torsoTB(w, 1);
  const low = sit ? torsoTB(w).bot : bot;
  const tb = torsoTB(w).bot;
  torso(g, w, n + 1, low, (x, y, a, b) => (y > tb && isFoot(g0, x, y) ? null : y === low ? (x >= b - 1 ? DUF.deep : DUF.lo) : edge(DUF)(x, a, b)));
  if (v === "down") {
    for (let y = n + 1; y < low; y++) g.set(cx, y, DUF.deep);
    const ys = [n + 1, n + 3, n + 5].filter((y) => y < low - 1);
    for (const y of ys) {
      g.set(cx - 2, y, TOG);
      g.set(cx - 1, y, TOG_LO);
      g.set(cx, y, ROPE);
    }
    const py = low - 2;
    if (py > n + 2) {
      const [l0, r0] = span(w, Math.min(py, torsoTB(w).bot));
      for (const x of [l0 + 1, l0 + 2, r0 - 4, r0 - 3]) s.set(x, py, DUF.deep);
    }
  } else if (v === "side") {
    for (const y of [n + 1, n + 3].filter((y) => y < low - 1)) {
      const r = span(w, y)[1];
      g.set(r - 2, y, TOG);
      g.set(r - 1, y, ROPE);
    }
    const l = span(w, n + 1)[0];
    const hood: [number, number, number][] = [[0, -1, 1], [1, -2, 1], [2, -2, 1], [3, -1, 0]];
    for (const [dy, a, b] of hood)
      for (let x = l + a; x <= l + b; x++) {
        const y = n + dy;
        // 물속에선 몸 밖으로 내밀지 않는다 (물결을 감싼 외형 등급 테가 칸 끝에 닿았다 — 붕어빵 장수·셀렉트숍 주인)
        if ((ring(x, y) || CTX.group === "water") && !g0.filled(x, y)) continue;
        g.set(x, y, x === l + a ? DUF.hi : x === l + b ? DUF.deep : dy === 3 ? DUF.lo : DUF.c);
      }
  } else {
    for (let y = n + 4; y < low; y++) g.set(cx - 1, y, DUF.lo);
    const hood: [number, number, number][] = [[1, -3, 2], [2, -3, 2], [3, -2, 1]];
    for (const [dy, a, b] of hood)
      for (let x = cx + a; x <= cx + b; x++) {
        const y = n + dy;
        if (y >= low) continue;
        const inner = dy === 1 && x > cx + a && x < cx + b;
        g.set(x, y, inner ? DUF.deep : x === cx + a ? DUF.hi : x === cx + b ? DUF.lo : dy === 3 ? DUF.lo : DUF.c);
      }
  }
}
function dufNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const s = soft(g0);
  const { cx } = m;
  const n = neckY(m, fb);
  if (!objectBody(body) && !bigBody(fb)) hideScarfTail(g, v, m, body, () => DUF.c);
  const big = bigBody(fb) && !objectBody(body);
  const yy = big ? bigTop({ v, m, fb, body, sit: 0 }) - 1 : n;
  const h = big ? 4 : half(fb, body);
  const x0 = v === "side" ? cx - h + 1 : cx - h;
  for (let x = x0; x <= cx + h - 1; x++) if (!(ring(x, yy) && !g0.filled(x, yy))) g.set(x, yy, mufCell(x, yy));
  if (v === "down") {
    const tx = cx + 1;
    // 늘어진 끝 (셋째 줄 = 크림 술) — 칸 바닥 가까이면 두 줄로 (끝은 늘 술로 맺는다)
    const len = Math.max(1, Math.min(3, 24 - yy));
    for (let k = 1; k <= len; k++) s.set(tx, yy + k, k === len ? MUF_W : mufCell(tx, yy + k));
    s.set(tx + 1, yy + 1, MUF_LO);
  } else if (v === "side") {
    s.set(x0, yy + 1, mufCell(x0, yy + 1));
    s.set(x0, yy + 2, MUF_W);
  } else {
    s.set(cx + 2, yy + 1, mufCell(cx + 2, yy + 1));
    s.set(cx + 2, yy + 2, MUF_W);
  }
}

// ═════════ 4. 출장 체스터 코트 (3,600P) ═════════
export const CHE: T = { hi: 0xb6b2aa, c: 0x8c8880, lo: 0x68645e, deep: 0x46433f };
const TIE_K = 0x2a3a6a;
const BTN_K = 0x2a2a30;
function cheBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const s = soft(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  const heather = (_x: number, _y: number, c: Color) => c;
  if (bigBody(fb)) {
    const top = bigTop(w);
    bigPaint(g, w, top, (x, y, l, r, k) => {
      if (v === "down" && k <= 1 && (x === cx - 1 || x === cx)) return k === 0 ? (x === cx ? TIE_K : SHIRT.hi) : x === cx ? TIE_K : CHE.deep;
      if (v === "down" && k === 0 && (x === cx - 2 || x === cx + 1)) return x === cx - 2 ? CHE.hi : CHE.deep;
      if (v !== "up" && x - cx === 3 - k && k >= 0 && k <= 5) return CHE.deep;
      return heather(x, y, edge(CHE)(x, l, r));
    });
    return;
  }
  const n = neckY(m, fb);
  const { bot } = torsoTB(w, 1);
  const low = sit ? torsoTB(w).bot : bot;
  const tb = torsoTB(w).bot;
  torso(g, w, n + 1, low, (x, y, a, b) => (y > tb && isFoot(g0, x, y) ? null : y === low ? (x >= b - 1 ? CHE.deep : CHE.lo) : heather(x, y, edge(CHE)(x, a, b))));
  if (v === "down") {
    g.set(cx - 1, n + 1, SHIRT.hi);
    g.set(cx, n + 1, TIE_K);
    g.set(cx - 2, n + 1, CHE.hi);
    g.set(cx + 1, n + 1, CHE.deep);
    g.set(cx - 1, n + 2, CHE.hi);
    g.set(cx, n + 2, CHE.deep);
    for (let y = n + 3; y < low; y++) g.set(cx, y, CHE.deep);
    for (const y of [n + 3, n + 5].filter((y) => y < low - 1)) s.set(cx - 1, y, BTN_K);
    // 가방 끈 자국: 보는 사람 왼쪽 어깨에서 가운데로 비스듬히 눌린 짙은 줄 + 바로 위 눌린 빛
    const sx = span(w, n + 1)[0] + 1;
    for (let k = 0; k < tb - n - 1; k++) {
      const x = sx + k;
      const y = n + 1 + k;
      if (x >= cx - 2) break;
      s.set(x, y, CHE.deep);
      if (g0.filled(x + 1, y) && x + 1 < cx - 2) s.set(x + 1, y, CHE.hi);
    }
    const py = low - 2;
    if (py > n + 3) {
      const [, r0] = span(w, Math.min(py, torsoTB(w).bot));
      s.set(r0 - 4, py, CHE.deep);
      s.set(r0 - 3, py, CHE.deep);
    }
  } else if (v === "side") {
    const r1 = span(w, n + 1)[1];
    g.set(r1 - 1, n + 1, SHIRT.hi);
    g.set(r1 - 2, n + 1, CHE.hi);
    s.set(span(w, n + 3)[1] - 2, n + 3, BTN_K);
    for (let k = 0; k < low - n - 2; k++) s.set(cx - 1 + Math.round(k * 0.7), n + 1 + k, CHE.deep);
  } else {
    // 칸 끝 두 줄(y 25·26)은 몸 위에만 (하이엔드 사슴 외형 그네 자리처럼 몸이 짧으면 앞단 줄 끝 한 칸을 뺀다)
    for (let y = n + 2; y <= low; y++) if ((y <= tb && y < FIT_Y1 - 1) || g0.filled(cx - 1, y)) g.set(cx - 1, y, y >= low - 1 ? CHE.deep : CHE.lo);
    const sx = span(w, n + 1)[1] - 2;
    for (let k = 0; k < low - n - 3; k++) if (sx - k !== cx - 1) s.set(sx - k, n + 1 + k, CHE.deep);
  }
}
function cheNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  if (bigBody(fb) && !objectBody(body)) return;
  if (!objectBody(body)) hideScarfTail(g, v, m, body, () => CHE.c);
  collarRow(g, v, m, fb, body, (x, a, b) => {
    if (v === "down") {
      if (x === cx - 1) return SHIRT.hi;
      if (x === cx) return TIE_K;
      if (x === cx - 2) return CHE.hi;
      if (x === cx + 1) return CHE.lo;
      if (x === cx - 3 || x === cx + 2) return CHE.deep;
      return edge(CHE)(x, a, b);
    }
    if (v === "side") return x === b ? SHIRT.hi : x === b - 1 ? CHE.hi : edge(CHE)(x, a, b);
    return x >= b - 1 ? CHE.lo : CHE.hi;
  });
}

// ═════════ 5. 임원 회의 터틀넥 (4,000P) ═════════
export const EXE: T = { hi: 0x9a9aa6, c: 0x50505a, lo: 0x3c3c46, deep: 0x28282e };
/** 숯색 초크 스트라이프 (세 칸마다 가는 밝은 줄 — 임원 정장 결) */
const exeCell = (x: number, a: number, b: number): Color => (x === a ? EXE.hi : x === b ? EXE.deep : x === b - 1 ? EXE.lo : (x - a + 40) % 3 === 2 ? EXE.hi : EXE.c);
const TN = 0x1a1a20;
const TN_HI = 0x3e3e4a;
const PANT = 0x22222a;
const PANT_HI = 0x3a3a46;
const BTN_E = 0xc8ccd8;
function exeBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const s = soft(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  if (bigBody(fb)) {
    const top = bigTop(w);
    const { last } = bigPaint(g, w, top, (x, y, l, r, k, lastY) => {
      if (y === lastY) return x === l ? PANT_HI : PANT;
      if (v === "down" && (x === cx - 1 || x === cx) && k <= 2) return k === 2 ? EXE.deep : x === cx - 1 ? TN_HI : TN;
      if (v === "down" && k <= 1 && (x === cx - 2 || x === cx + 1)) return x === cx - 2 ? EXE.hi : EXE.deep;
      return exeCell(x, l, r);
    });
    if (v === "down") s.set(cx - 1, Math.min(last - 1, top + 3), BTN_E);
    return;
  }
  const n = neckY(m, fb);
  const { bot } = torsoTB(w);
  const low = bot;
  const hemY = Math.max(n + 3, low - 1);
  torso(g, w, n + 1, low, (x, y, a, b) => {
    if (y > hemY) return v !== "side" && x === cx - 1 ? TN : x === a ? PANT_HI : PANT;
    if (y === hemY) return x >= b - 1 ? EXE.deep : x === a ? EXE.c : EXE.lo;
    return exeCell(x, a, b);
  });
  if (v === "down") {
    g.set(cx - 1, n + 1, TN_HI);
    g.set(cx, n + 1, TN);
    g.set(cx - 2, n + 1, EXE.hi);
    g.set(cx + 1, n + 1, EXE.deep);
    if (n + 2 < hemY) {
      g.set(cx - 1, n + 2, EXE.hi);
      g.set(cx, n + 2, EXE.deep);
    }
    for (let y = n + 3; y < hemY; y++) g.set(cx, y, EXE.deep);
    s.set(cx - 1, Math.min(hemY - 1, n + 3), BTN_E);
    const py = hemY - 1;
    if (py > n + 2) {
      const [l0, r0] = span(w, py);
      s.set(l0 + 1, py, EXE.deep);
      s.set(r0 - 3, py, EXE.deep);
    }
  } else if (v === "side") {
    const r1 = span(w, n + 1)[1];
    g.set(r1 - 1, n + 1, TN);
    g.set(r1 - 2, n + 1, EXE.hi);
    s.set(span(w, n + 3)[1] - 2, Math.min(hemY - 1, n + 3), BTN_E);
  } else {
    for (let y = n + 2; y < hemY; y++) g.set(cx - 1, y, EXE.lo);
  }
}
function exeNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  const big = bigBody(fb) && !objectBody(body);
  if (!objectBody(body) && !big) hideScarfTail(g, v, m, body, () => EXE.c);
  const n = big ? bigTop({ v, m, fb, body, sit: 0 }) : neckY(m, fb);
  const h = big ? 3 : half(fb, body) - 1;
  const x0 = v === "side" ? cx - h + 1 : cx - h;
  const x1 = cx + h - 1;
  // 키다리만 턱밑 한 줄 더 (두건·고양이 등은 바로 위가 얼굴이라 목 줄만 — 얼굴 아래가 검게 늘어나 보였다)
  // 목 줄 한 줄만 (그 위는 얼굴 — 검은 얼굴과 이어져 길게 보였다)
  for (const y of [n]) row(g, y, x0, x1, (x, _a, b) => (x >= b ? TN : (x + 40) % 2 ? TN_HI : TN));
  if (!big && !objectBody(body)) {
    const H = half(fb, body);
    const X0 = v === "side" ? cx - H + 1 : cx - H;
    for (const x of [X0, cx + H - 1]) if (x < x0 || x > x1) g.set(x, n, x === X0 ? EXE.hi : EXE.lo);
  }
}

// ═════════ 6. 대표님 캐시미어 코트 (4,800P) ═════════
export const CSH: T = { hi: 0xf2d4a2, c: 0xd4a870, lo: 0xa87c48, deep: 0x72502c };
const SHOE = 0x1e1a1c;
const SHOE_HI = 0x4a4248;
const INNER = 0x262a40;
const INNER_HI = 0x3a3f5c;
const TIE_W = 0x9a2a40;
const TIE_W_LO = 0x6e1a2c;
function cshCell(x: number, y: number, a: number, b: number): Color {
  if (x === a) return CSH.hi;
  if (x === b) return CSH.deep;
  if (x === b - 1) return CSH.lo;
  if (x === a + 1 && (y + 40) % 4 !== 0) return CSH.hi; // 캐시미어 윤기 (왼쪽 두 번째 줄 — 부드럽게 둥근 결)
  return CSH.c;
}
function cshBack(g0: Grid, v: V, m: GearM, fb: FB, layer: "back" | "front", _hem: number, sit: number, body: string): void {
  if (layer !== "front" || objectBody(body)) return;
  const g = brush(g0);
  const s = soft(g0);
  const w: W = { v, m, fb, body, sit };
  const { cx } = m;
  if (bigBody(fb)) {
    const top = bigTop(w);
    const { L, last } = bigPaint(g, w, top, (x, y, l, r, k) => {
      if (v === "down" && (x === cx - 1 || x === cx)) return k === 0 ? (x === cx - 1 ? SHIRT.hi : TIE_W) : x === cx - 1 ? INNER_HI : INNER;
      if (v === "down" && (x === cx - 2 || x === cx + 1)) return x === cx - 2 ? CSH.hi : CSH.deep;
      if (v === "up" && k > 1 && x === cx - 1) return CSH.lo;
      return cshCell(x, y, l, r);
    });
    if (v === "down")
      for (const k of [2, 4]) {
        const y = top + k;
        if (!L.has(y) || y >= last) continue;
        s.set(cx - 3, y, GOLD);
        s.set(cx + 2, y, GOLD_LO);
      }
    return;
  }
  const n = neckY(m, fb);
  const { bot } = torsoTB(w, 2);
  const low = sit ? torsoTB(w).bot : bot;
  const tb = torsoTB(w).bot;
  torso(
    g,
    w,
    n + 1,
    low,
    (x, y, a, b) => {
      if (y === low) return x === a ? CSH.lo : x >= b - 1 ? CSH.deep : CSH.lo;
      if (v !== "side" && x === cx - 1 && y > n + 2) return v === "up" && y >= low - 2 ? CSH.deep : CSH.lo;
      return cshCell(x, y, a, b);
    },
    (y) => (y > tb ? 1 : 0),
  );
  if (v === "down") {
    // 앞을 열어 입은 코트 (대표님 출근길): 가운데로 짙은 남색 정장 + 흰 셔츠·와인 넥타이가 발목까지 보이고,
    // 양쪽 코트 앞자락 끝은 밝게 접힌 피크 깃 → 아래로 밝은 앞단 · 짙은 앞단, 그 바깥에 금단추 (두 줄)
    for (let y = n + 1; y < low; y++) {
      const k = y - (n + 1);
      if (k === 0) {
        g.set(cx - 3, y, CSH.hi);
        g.set(cx - 2, y, CSH.hi);
        g.set(cx - 1, y, SHIRT.hi);
        g.set(cx, y, TIE_W);
        g.set(cx + 1, y, CSH.deep);
        g.set(cx + 2, y, CSH.lo);
        continue;
      }
      // 발 줄(몸 밑줄 아래)은 이미 칠한 칸에만 (발 사이 빈칸은 비워 둔다)
      const put = (x: number, c: Color) => (y <= tb || g0.filled(x, y) ? g.set(x, y, c) : undefined);
      put(cx - 2, CSH.hi);
      put(cx - 1, k === 1 ? INNER_HI : INNER);
      put(cx, k === 1 ? TIE_W_LO : INNER);
      put(cx + 1, CSH.deep);
    }
    for (const y of [n + 3, n + 5].filter((y) => y < low - 1)) {
      s.set(cx - 3, y, GOLD);
      s.set(cx + 2, y, GOLD_LO);
    }
    if (!sit) {
      // 밑단 아래로 구두 코 (발 줄 가운데 두 점씩)
      for (const [x, c] of [[cx - 3, SHOE_HI], [cx - 2, SHOE], [cx + 1, SHOE_HI], [cx + 2, SHOE]] as const) if (g0.filled(x, low)) g.set(x, low, c);
    }
  } else if (v === "side") {
    const r1 = span(w, n + 1)[1];
    g.set(r1 - 1, n + 1, INNER);
    g.set(r1 - 2, n + 1, CSH.hi);
    g.set(r1 - 3, n + 1, CSH.hi);
    for (const y of [n + 3, n + 5].filter((y) => y < low - 1)) s.set(span(w, Math.min(y, tb))[1] - 2, y, GOLD);
    if (!sit) {
      const fx = span(w, tb)[1] - 1;
      for (const [x, c] of [[fx - 1, SHOE_HI], [fx, SHOE]] as const) if (g0.filled(x, low)) g.set(x, low, c);
    }
  } else {
    const by = Math.min(low - 2, n + 3);
    const [l0, r0] = span(w, Math.min(by, tb));
    for (let x = cx - 3; x <= cx + 2; x++) if (x > l0 && x < r0 - 1) g.set(x, by, x === cx - 3 ? CSH.hi : CSH.deep);
    s.set(cx - 3, by, GOLD);
    s.set(cx + 2, by, GOLD_LO);
  }
}
function cshNeck(g0: Grid, v: V, m: GearM, fb: FB, body: string): void {
  const g = brush(g0);
  const { cx } = m;
  if (bigBody(fb) && !objectBody(body)) return;
  if (!objectBody(body)) hideScarfTail(g, v, m, body, () => CSH.c);
  collarRow(
    g,
    v,
    m,
    fb,
    body,
    (x, a, b) => {
      if (v === "down") {
        if (x === cx - 1) return SHIRT.hi;
        if (x === cx) return SHIRT.c;
        if (x === cx - 2 || x === cx - 3) return CSH.hi;
        if (x === cx + 1) return CSH.deep;
        return edge(CSH)(x, a, b);
      }
      if (v === "side") return x === b ? INNER : x >= b - 2 ? CSH.hi : edge(CSH)(x, a, b);
      return x === a ? CSH.hi : x >= b - 1 ? CSH.lo : CSH.hi;
    },
    objectBody(body) ? 0 : 1,
  );
}


// ── 등록 (seasonSetGear ITEMS·ICONS에 합친다 — 그리는 차례: 옷 몸판 → 깃) ──
const RAW: Record<string, SsItem> = {
  wo_vest: { back: vestBack, neck: vestNeck },
  wo_cardi: { back: cardBack, neck: cardNeck },
  wo_duffle: { back: dufBack, neck: dufNeck },
  wo_chester: { back: cheBack, neck: cheNeck },
  wo_turtle: { back: exeBack, neck: exeNeck },
  wo_ceo: { back: cshBack, neck: cshNeck },
};
export const GEAR9: Readonly<Record<string, SsItem>> = Object.fromEntries(
  Object.entries(RAW).map(([id, it]) => [id, { ...it, ...(it.neck ? { neck: adapt(it.neck, `${id}.neck`) } : {}), ...(it.back ? { back: adapt(it.back, `${id}.back`) } : {}) }]),
);
/** 염색 묶음: 천 4톤 [빛, 바탕, 그늘, 가장 짙은 선], 기준 = 바탕 */
export const OFFICE_WEAR_TONES: Readonly<Record<string, readonly [Color, Color, Color, Color]>> = Object.fromEntries(
  ([["wo_vest", VEST], ["wo_cardi", CARD], ["wo_duffle", DUF], ["wo_chester", CHE], ["wo_turtle", EXE], ["wo_ceo", CSH]] as const).map(([id, t]) => [id, [t.hi, t.c, t.lo, t.deep] as const]),
);

// ── 프레임마다: 동작 묶음 + 처음 그 몸으로 그릴 때 줄임 단계 미리 정하기 (selectGear와 같다) ──
let warmDraw: ((body: string, id: string) => void) | null = null;
export function setOfficeWearWarm(fn: ((body: string, id: string) => void) | null): void {
  warmDraw = fn;
}
const warmed = new Set<string>();
let warming = false;
export function officeWearBeginFrame(body: string, group: string, ids: readonly string[]): void {
  CTX.group = group;
  if (warming || !warmDraw) return;
  for (const id of ids) {
    if (!(id in RAW)) continue;
    const k = `${id}|${body}`;
    if (warmed.has(k)) continue;
    warmed.add(k);
    warming = true;
    try {
      warmDraw(body, id);
    } finally {
      warming = false;
      CTX.group = group;
    }
  }
}

// ── 상점·가방 아이콘 (16×16) ──
export const ICONS9: Readonly<Record<string, () => Grid>> = {
  wo_vest: () =>
    iconOf(
      [
        "....wW..Ww....",
        "..hhcwrRwccld.",
        ".WhccczRzccldW",
        ".WhccccRzccldW",
        ".Wllllllzllld.",
        "..hcccczcccld.",
        "..hcccczcccld.",
        "..llllllzllld.",
        "..hcccczcccld.",
        "..dddddddddd..",
        "..wwwwwwwwwW..",
      ],
      { h: VEST.hi, c: VEST.c, l: VEST.lo, d: VEST.deep, L: VEST.deep, w: SHIRT.hi, W: SHIRT.lo, r: TIE_V, R: TIE_V_LO, z: ZIP },
    ),
  wo_cardi: () =>
    iconOf(
      [
        "...hhw..wcl...",
        "..hcpwTWwpcl..",
        ".hcpcwtWwcpcl.",
        "hcpcp.wW.pcpcd",
        "hpcpcwWwbcpcld",
        "hcpcpcbbcpcpld",
        "hpkkpcbbckkpld",
        "hcpcpc.bcpcpld",
        "hpcpcpbbpcpcld",
        "BqqqqqqqqqqqqL",
      ],
      { h: CARD.hi, c: CARD.c, p: CARD.lo, l: CARD.lo, d: CARD.deep, L: CARD.deep, B: CARD.c, q: CARD.lo, w: SHIRT.hi, W: SHIRT.lo, T: TIE_C, t: TIE_C_LO, b: BTN, k: INK },
    ),
  wo_duffle: () =>
    iconOf(
      [
        "...MmXmMxMm...",
        "..hMmXmMxMcl..",
        ".hccmTXccccld.",
        ".hccMxcccccld.",
        ".hctYrccccccd.",
        ".hcccccccccld.",
        ".hctYrccccccd.",
        ".hcccccccccld.",
        ".hctYrcddcccd.",
        ".hcddccccccld.",
        ".lllllllllllL.",
      ],
      { h: DUF.hi, c: DUF.c, l: DUF.lo, d: DUF.deep, L: DUF.deep, M: MUF, m: MUF_LO, X: MUF_X, x: MUF_W, T: MUF, t: TOG, Y: TOG_LO, r: ROPE },
    ),
  wo_chester: () =>
    iconOf(
      [
        "...hhwkcd.....",
        "..hhcwkcdcl...",
        ".hcchwkdccll..",
        ".hcccdhdcccld.",
        ".hccdchdcccld.",
        ".hcdcchdcbcld.",
        ".hdcccchdccld.",
        ".hcccccbdccld.",
        ".hcddcchdddld.",
        ".hcccccchccld.",
        ".hcccccchccld.",
        ".llllllllllll.",
      ],
      { h: CHE.hi, c: CHE.c, l: CHE.lo, d: CHE.deep, w: SHIRT.hi, k: TIE_K, b: BTN_K },
    ),
  wo_turtle: () =>
    iconOf(
      [
        "....NnNnNn....",
        ".hhcsNnNnNcsl.",
        "hccschnNdcscld",
        "hccschnNdcscld",
        "hccscchndcscld",
        "hccscbchdcscld",
        "hccscchcdcscld",
        "hddsdddddddsld",
        ".PpppP..PpppP.",
      ],
      { h: EXE.hi, c: EXE.c, s: EXE.hi, l: EXE.lo, d: EXE.deep, n: TN, N: 0x5c5c6e, b: BTN_E, p: PANT, P: PANT_HI },
    ),
  wo_ceo: () =>
    iconOf(
      [
        "...HHhwrcdd...",
        "..HHccwrcDdl..",
        ".hccHHiiDccld.",
        ".hccchiidcccd.",
        ".hcgchiidcgcd.",
        ".hccchiidcccd.",
        ".hcgchiidcgcd.",
        ".hccchiidcccd.",
        ".hccchiidcccd.",
        ".hccchiidcccd.",
        "hcccchiidccccd",
        "llllliioollllL",
      ],
      { H: CSH.hi, h: CSH.hi, c: CSH.c, l: CSH.lo, d: CSH.deep, D: CSH.deep, w: SHIRT.hi, r: TIE_W, i: INNER, o: SHOE, g: GOLD },
    ),
};
