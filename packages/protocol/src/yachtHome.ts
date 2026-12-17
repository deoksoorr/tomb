import { SEA_HEIGHT, SEA_WIDTH } from "./sea";
import type { YachtDeckTier, YachtGeom } from "./yachtDeck";
import { seaFarmRectHit } from "./seaFarm";
import { isDinghyBeachBerth } from "./seaMarina";
import { YACHT_NO_GO, YACHT_QUICK_LANE_Y, YACHT_SAIL_SPEED, YACHT_SWIM_EDGE_Y, YACHT_VY_MUL, yachtCoastBoxNoGo, yachtCoastStart, yachtHullRect, yachtWetRect, yachtOpenBerth, yachtQuickRoute, yachtBerthsUnder, yachtSailSpeed, yachtWetObstacleAt, type YachtPose } from "./yachtSail";
import type { YachtFace } from "./yachtView";

// 12/10 운영자 「연안에서 귀항하기를 누르면 부둣가로 천천히 가게 해 줘, 순간이동하지 말고. 맵에서 위치를 그쪽으로 배만 이동하게」
// 연안 [귀항] = 자동 항해 (서버·화면·테스트 공통 순수 함수 — 실시간 서버 yachts.ts가 몰고, 화면은 받은 자리를 그린다):
//  1) 물 위 격자 길찾기(A*, 8px 칸 · 옆모습/앞모습/뒷모습 3방향 상태)로 지금 자리 → 마리나 들어가는 자리(칸마다 — 4~6번은 연안 시작 자리, 1~3번은 마리나 아래 물길 동쪽 끝).
//     바위·부표·양식장·부두·마리나·큰 배 길 등 운전 때와 같은 금지(yachtCoastOk)를 선체 상자로 피한다 (위·아래로 가는 구간은 앞·뒷모습 상자, 도는 자리는 두 상자 다 비어야).
//  2) 그다음은 기존 마리나 물길(빠른 출항 길 yachtQuickRoute를 거꾸로)로 칸까지 — 물길 안은 금지 검사 없이(마리나 안 길), 칸에 들어갈 땐 뒤로(고물부터) 천천히.
//  3) 빠르기는 보통 운전 속도(단계별 YACHT_SAIL_SPEED · 위아래는 YACHT_VY_MUL) — 천천히 붙고, 꺾이거나 도는 곳·끝에서 줄인다 (거리만큼 시간이 걸린다).

/** 길찾기 칸 (px) */
export const YACHT_NAV_CELL = 8;
/** 붙는 가속 · 서는 감속 (px/s²) */
export const YACHT_NAV_ACCEL = 60;
export const YACHT_NAV_DECEL = 45;
/** 도는(옆 ↔ 앞·뒤) 곳·뱃머리를 바꾸는 곳에서 줄이는 빠르기 (px/s — 돌기 그림 0.4초 동안 거의 선다) */
export const YACHT_NAV_TURN_V = 8;
/** 칸에 뒤로 들어갈 때 빠르기 몫 */
export const YACHT_NAV_BACK_MUL = 0.65;
/** 길에 다른 배가 끼어 기다린 지 이만큼이면 그 배를 피해 길을 다시 찾는다 (ms) · 이만큼 못 가면 기존 빠른 물길로 (ms) */
export const YACHT_NAV_REPLAN_MS = 2_500;
export const YACHT_NAV_STUCK_MS = 30_000;
/** 다른 배를 피해 다시 찾을 때 그 배 몸통 둘레 여유 (px) */
export const YACHT_NAV_BOAT_PAD = 12;

type Rect = { x: number; y: number; w: number; h: number };
type Orient = 0 | YachtFace;
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const poseOf = (x: number, y: number, o: Orient, f: 1 | -1 = 1): YachtPose => (o ? { x, y, f, o } : { x, y, f });

/** 자동 항해 한 구간: a → b 곧게 · o 방향(0 옆모습) · f 뱃머리 · vmax 그 구간 가장 빠른 빠르기 · dock 마리나 물길 구간 */
export type YachtNavLeg = { ax: number; ay: number; bx: number; by: number; o: Orient; f: 1 | -1; len: number; vmax: number; dock?: true };

/** 마리나 들어가는 자리 (길찾기 목표 — 그 뒤는 기존 마리나 물길): 4~6번 연안 시작 자리 · 1~3번 마리나 아래 물길(YACHT_QUICK_LANE_Y) 동쪽 끝 */
export function yachtHomeEntry(berthN: number): YachtPose {
  const s = yachtCoastStart(berthN);
  // 12/17 해변 쪽배 계류장은 연안 시작 자리에서 바로 물길로 (마리나 아래 물길을 안 쓴다)
  return yachtOpenBerth(berthN) || isDinghyBeachBerth(berthN) ? s : { x: s.x, y: YACHT_QUICK_LANE_Y, f: -1 };
}

/** 그 방향으로 갈 때 가장 빠른 빠르기 (px/s — 운전처럼 옆으로 top, 위아래로 top × YACHT_VY_MUL) */
export function yachtNavVmax(tier: YachtDeckTier, dx: number, dy: number): number {
  const L = Math.hypot(dx, dy);
  if (L < 1e-6) return YACHT_SAIL_SPEED[tier];
  const ux = dx / L;
  const uy = dy / L;
  return YACHT_SAIL_SPEED[tier] / Math.hypot(ux, uy / YACHT_VY_MUL);
}

// ── 길찾기 (A*) ──

const COLS = Math.floor(SEA_WIDTH / YACHT_NAV_CELL) + 1;
const J0 = Math.ceil(YACHT_SWIM_EDGE_Y / YACHT_NAV_CELL);
const J1 = Math.floor(SEA_HEIGHT / YACHT_NAV_CELL);
const ROWS = J1 - J0 + 1;
const TURN_COST = 36;
const CRAB_MUL = 1.7;

/** 작은 최소 힙 (f 값 · 상태 번호) */
class Heap {
  private f: number[] = [];
  private k: number[] = [];
  get size(): number {
    return this.k.length;
  }
  push(f: number, k: number): void {
    const F = this.f;
    const K = this.k;
    let i = K.length;
    F.push(f);
    K.push(k);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (F[p] <= f) break;
      F[i] = F[p];
      K[i] = K[p];
      i = p;
    }
    F[i] = f;
    K[i] = k;
  }
  pop(): number {
    const F = this.f;
    const K = this.k;
    const top = K[0];
    const lf = F.pop()!;
    const lk = K.pop()!;
    const n = K.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && F[c + 1] < F[c]) c++;
        if (F[c] >= lf) break;
        F[i] = F[c];
        K[i] = K[c];
        i = c;
      }
      F[i] = lf;
      K[i] = lk;
    }
    return top;
  }
}

/**
 * 선체 상자 r가 연안 금지(맵 끝·금지 구역·바위·부표·부두 — protocol yachtNoGoAt와 같은 규칙)·피할 다른 배에 안 닿는지.
 * 12/10 berthN = 마리나 안에서 시작한 귀항 (칸에서 바로 몰고 나온 배 — 마리나 안 물을 다니는 연안 운전 판정, protocol yachtCoastBoxNoGo)
 */
function boxOk(r: Rect, avoid: readonly Rect[], berthN?: number, allow?: readonly number[]): boolean {
  // 12/11 자동 항해는 strict — 운전과 달리 다른 칸 물·마리나 몸통 위쪽 물도 피한다 (서버는 주인이 오르지 않은 정박 배를 모른다).
  // 다만 그 물 안에서 시작했으면(운전으로는 들어갈 수 있다) 그 칸은 빠져나가게 (allow)
  if (yachtCoastBoxNoGo(r, berthN, true, allow)) return false;
  return !avoid.some((a) => hit(r, a));
}
const union = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

/** 그 자리·방향에 선체가 들어갈 수 있는지 (연안 금지 + 피할 다른 배 상자) */
export function yachtNavOk(g: YachtGeom, x: number, y: number, o: Orient, avoid: readonly Rect[] = [], berthN?: number, allow?: readonly number[]): boolean {
  const r = yachtHullRect(g, poseOf(x, y, o));
  if (!boxOk(r, avoid, berthN, allow)) return false;
  // 12/11 부표·매어 둔 놀거리는 물에 닿는 선체 그림 상자로 (뱃머리가 어느 쪽이든 — 길 위 자리마다 뱃머리가 다르다). 길찾기는 빨리 — 선체 상자를 물 닿는 선체 최대 여유만큼 넓혀 본다
  // 12/12 둥근 양식장도 물 닿는 선체 상자로 (운전 판정 yachtNoGoAt와 같이 — 뱃머리 난간만큼만 넓힌 상자)
  return !yachtWetObstacleAt(wetPad(r)) && !seaFarmRectHit(farmPad(g, o, r));
}
/**
 * 12/12 양식장용: 선체 상자 → 그 배의 물 닿는 선체 그림 상자(뱃머리 양쪽 다)만큼 넓힌 상자 — 운전 판정(yachtNoGoAt 물 닿는 선체)과 같은 크기.
 * wetPad(모든 배 최대)로 보면 작은 배가 양식장과 바위 사이 물에서 길을 못 찾는다
 */
const farmPadMemo = new WeakMap<YachtGeom, Map<Orient, [number, number, number, number]>>();
function farmPad(g: YachtGeom, o: Orient, r: Rect): Rect {
  let m = farmPadMemo.get(g);
  if (!m) farmPadMemo.set(g, (m = new Map()));
  let d = m.get(o);
  if (!d) {
    const h = yachtHullRect(g, poseOf(0, 0, o));
    d = [0, 0, 0, 0];
    for (const f of [1, -1] as const) {
      const w = yachtWetRect(g, poseOf(0, 0, o, f));
      d = [Math.max(d[0], h.x - w.x), Math.max(d[1], h.y - w.y), Math.max(d[2], w.x + w.w - (h.x + h.w)), Math.max(d[3], w.y + w.h - (h.y + h.h))];
    }
    m.set(o, d);
  }
  return { x: r.x - d[0], y: r.y - d[1], w: r.w + d[0] + d[2], h: r.h + d[1] + d[3] };
}
/** 선체 상자 → 물에 닿는 선체가 들어갈 만큼 넓힌 상자 (5종×3단계 뱃머리 난간·고물 발판 최대 14 · 아래 2 · 앞뒤모습 위 7 — 넉넉히) */
const wetPad = (r: Rect): Rect => ({ x: r.x - 16, y: r.y - 8, w: r.w + 32, h: r.h + 11 });

/**
 * a → b로 곧게 미끄러지는 동안 선체가 지나는 곳이 다 비어 있는지: 4px마다 이웃한 두 자리 선체 상자를 합친 상자로 본다
 * (옆·위아래로 곧게면 지나는 곳 그대로, 비스듬하면 모서리를 조금 넉넉히 — 금지 구역 모서리를 스치며 파고들지 않게)
 */
function sweepOk(g: YachtGeom, ax: number, ay: number, bx: number, by: number, o: Orient, avoid: readonly Rect[], berthN?: number, allow?: readonly number[]): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
  let prev = yachtHullRect(g, poseOf(ax, ay, o));
  for (let i = 1; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const y = ay + ((by - ay) * i) / n;
    const r = yachtHullRect(g, poseOf(x, y, o));
    const u = union(prev, r);
    if (!boxOk(u, avoid, berthN, allow)) return false;
    // 12/11 부표·매어 둔 놀거리는 물에 닿는 선체 그림 상자로 (넓힌 상자)
    if (yachtWetObstacleAt(wetPad(u)) || seaFarmRectHit(farmPad(g, o, u))) return false;
    prev = r;
  }
  return true;
}
type Sweep = (ax: number, ay: number, bx: number, by: number, o: Orient) => boolean;

type Node = { x: number; y: number; o: Orient; f: 1 | -1 };

/**
 * 지금 자리 → 마리나 들어가는 자리 물 위 길 (꺾이는 점들, 점마다 그 점으로 들어올 때 모습 o·뱃머리 f). 못 찾으면 null.
 * 상태 = 칸 × 모습 4가지 (옆모습 동쪽·서쪽 · 앞모습 · 뒷모습) — 도는 곳·뱃머리 바꾸는 곳은 값을 더 쳐서 지그재그로 가지 않는다.
 * avoid = 피할 다른 배 몸통 (길에 낀 배 — 다시 찾을 때)
 */
/** 12/10 berthN = 마리나 안 물도 다니는 판정 (마리나 안에서 시작한 귀항 — 칸 앞까지) */
export function yachtNavPath(g: YachtGeom, from: YachtPose, to: YachtPose, avoid: readonly Rect[] = [], maxNodes = 120_000, berthN?: number): Node[] | null {
  const C = YACHT_NAV_CELL;
  // 12/11 운전으로 다른 칸 물(빈 칸)·몸통 위쪽 물에 들어간 채 [귀항]하면 그 물은 지나가도 된다 (빠져나가는 길)
  const allow = berthN !== undefined ? yachtBerthsUnder(yachtHullRect(g, from), berthN) : undefined;
  const memo = new Int8Array(COLS * ROWS * 3);
  const okCell = (i: number, j: number, o: Orient): boolean => {
    if (i < 0 || i >= COLS || j < J0 || j > J1) return false;
    const k = ((j - J0) * COLS + i) * 3 + (o + 1);
    let v = memo[k];
    if (!v) {
      v = yachtNavOk(g, i * C, j * C, o, avoid, berthN, allow) ? 1 : 2;
      memo[k] = v;
    }
    return v === 1;
  };
  const okXY = (x: number, y: number, o: Orient) => yachtNavOk(g, x, y, o, avoid, berthN, allow);
  const sw: Sweep = (ax, ay, bx, by, o) => sweepOk(g, ax, ay, bx, by, o, avoid, berthN, allow);
  const o0: Orient = from.o ?? 0;
  // 지금 자리 둘레에서 곧게 닿는 빈 칸 (지금 자리가 막혀 있으면 — 고정물에 걸친 채 멈춤 등 — 가장 가까운 빈 칸)
  const snap = (p: { x: number; y: number }, o: Orient, need: boolean, R: number): [number, number] | null => {
    const ci = Math.round(p.x / C);
    const cj = Math.round(p.y / C);
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let r = 0; r <= R && !best; r++)
      for (let dj = -r; dj <= r; dj++)
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = ci + di;
          const j = cj + dj;
          if (!okCell(i, j, o)) continue;
          const d = Math.hypot(i * C - p.x, j * C - p.y);
          if (d >= bd) continue;
          if (need && !sw(p.x, p.y, i * C, j * C, o)) continue;
          best = [i, j];
          bd = d;
        }
    return best;
  };
  const fromFree = okXY(from.x, from.y, o0);
  const R = fromFree ? 4 : 10;
  let sO: Orient = o0;
  let s = snap(from, o0, fromFree, R);
  if (!s && o0) {
    sO = 0;
    s = snap(from, 0, fromFree && okXY(from.x, from.y, 0), R);
  }
  const goal = snap(to, 0, true, 4);
  if (!s || !goal) return null;
  // 상태 모습: 0 옆모습 동쪽 · 1 옆모습 서쪽 · 2 앞모습(아래로) · 3 뒷모습(위로)
  const stOf = (o: Orient, f: 1 | -1) => (o === 1 ? 2 : o === -1 ? 3 : f > 0 ? 0 : 1);
  const oOf = [0, 0, 1, -1] as const;
  const fOf = [1, -1, 1, 1] as const;
  const key = (i: number, j: number, st: number) => ((j - J0) * COLS + i) * 4 + st;
  const N = COLS * ROWS * 4;
  const gs = new Float64Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const h = (i: number, j: number) => Math.hypot(i - goal[0], j - goal[1]) * C;
  const start = key(s[0], s[1], stOf(sO, from.f));
  gs[start] = 0;
  const open = new Heap();
  open.push(h(s[0], s[1]), start);
  let found = -1;
  let seen = 0;
  while (open.size) {
    const k = open.pop();
    if (closed[k]) continue;
    closed[k] = 1;
    const st = k % 4;
    const cell = (k - st) / 4;
    const i = cell % COLS;
    const j = (cell - i) / COLS + J0;
    const o = oOf[st];
    if (i === goal[0] && j === goal[1] && o === 0) {
      found = k;
      break;
    }
    if (++seen > maxNodes) break;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        // 가는 방향의 모습: 옆으로 = 옆모습(가는 쪽 뱃머리) · 위아래로 = 앞·뒷모습 (안 되면 옆모습 그대로 — 운전 때 돌린 상자가 걸리면 돌지 않는 것과 같다) · 대각선은 지금 모습
        const side = (di > 0 ? 0 : di < 0 ? 1 : o === 0 ? st : 0) as number;
        const opts: [number, number][] = !dj ? [[side, 1]] : !di ? [[dj > 0 ? 2 : 3, 1], [o === 0 ? st : 0, CRAB_MUL], [o === 0 ? 1 - st : 1, CRAB_MUL]] : o === dj ? [[st, 1]] : [[side, 1]];
        for (const [st2, mul] of opts) {
          const o2 = oOf[st2];
          const ni = i + di;
          const nj = j + dj;
          if (!okCell(ni, nj, o2)) continue;
          if (o2 !== o && !okCell(i, j, o2)) continue;
          // 비스듬한 걸음은 지나는 곳(두 상자를 합친 곳)까지 (옆·위아래 한 칸은 두 끝 상자로 다 덮인다)
          if (di && dj && !sw(i * C, j * C, ni * C, nj * C, o2)) continue;
          const nk = key(ni, nj, st2);
          if (closed[nk]) continue;
          const step = C * Math.hypot(di, dj / YACHT_VY_MUL) * mul + (st2 !== st ? TURN_COST : 0);
          const ng = gs[k] + step;
          if (ng >= gs[nk]) continue;
          gs[nk] = ng;
          came[nk] = k;
          open.push(ng + h(ni, nj) * 1.1, nk);
        }
      }
  }
  if (found < 0) return null;
  const cells: Node[] = [];
  for (let k = found; k >= 0; k = came[k]) {
    const st = k % 4;
    const cell = (k - st) / 4;
    const i = cell % COLS;
    const j = (cell - i) / COLS + J0;
    cells.push({ x: i * C, y: j * C, o: oOf[st], f: fOf[st] });
  }
  cells.reverse();
  // 처음 점 = 지금 자리 (그다음 칸으로 들어가는 모습은 그 칸의 것) · 끝 점 = 들어가는 자리 (옆모습)
  const nodes: Node[] = [{ x: from.x, y: from.y, o: o0, f: from.f }, ...cells];
  const end = cells.at(-1)!;
  if (Math.hypot(to.x - end.x, to.y - end.y) > 0.5) nodes.push({ x: to.x, y: to.y, o: 0, f: end.f });
  return smooth(nodes, sw);
}

/** 같은 모습 구간 안에서 곧게 갈 수 있으면 점을 줄인다 (옆모습은 뱃머리 쪽으로, 앞·뒷모습은 그 위아래로) */
function smooth(n: Node[], sw: Sweep): Node[] {
  const out: Node[] = [n[0]];
  let a = 0;
  const same = (p: Node, q: Node) => p.o === q.o && (p.o !== 0 || p.f === q.f);
  while (a < n.length - 1) {
    const ref = n[a + 1];
    let best = a + 1;
    let end = a + 1;
    while (end + 1 < n.length && same(n[end + 1], ref)) end++;
    // 가장 먼 점부터 (곧게 갈 수 있는 첫 점)
    for (let j = end; j >= a + 2; j--) {
      const dx = n[j].x - n[a].x;
      const dy = n[j].y - n[a].y;
      const dirOk = ref.o === 0 ? Math.abs(dx) < 0.5 || Math.sign(dx) === ref.f : Math.abs(dx) <= Math.abs(dy) + 0.5 && Math.sign(dy) === ref.o;
      if (dirOk && sw(n[a].x, n[a].y, n[j].x, n[j].y, ref.o)) {
        best = j;
        break;
      }
    }
    out.push({ ...n[best], o: ref.o, f: ref.f });
    a = best;
  }
  return out;
}

/** 꺾은선 → 구간 (뱃머리: 옆모습 구간은 가는 쪽, 앞·뒷모습은 앞 구간 것 그대로) */
function legsOf(pts: Node[], f0: 1 | -1, tier: YachtDeckTier): YachtNavLeg[] {
  const out: YachtNavLeg[] = [];
  let f = f0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    if (b.o === 0) f = b.f;
    out.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, o: b.o, f, len, vmax: yachtNavVmax(tier, dx, dy) });
  }
  return out;
}

/**
 * 마리나 물길 구간 (들어가는 자리 → 칸): 기존 빠른 출항 길을 거꾸로. 마리나 아래 물길은 가는 쪽을 보고(1~3번),
 * 칸 사이 물길을 위로 올라갈 땐 뒷모습, 칸에 들어갈 때(4~6번은 칸 줄 전체)는 칸 자리 뱃머리 그대로 뒤로(고물부터) 천천히
 */
export function yachtDockLegs(home: YachtPose, berthN: number, tier: YachtDeckTier, f0: 1 | -1): YachtNavLeg[] {
  const back = [...yachtQuickRoute(home, berthN)].reverse();
  const entry = yachtHomeEntry(berthN);
  const at = back.findIndex((p) => Math.abs(p.x - entry.x) < 0.5 && Math.abs(p.y - entry.y) < 0.5);
  const pts = back.slice(Math.max(0, at));
  const out: YachtNavLeg[] = [];
  let f = f0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    const last = i === pts.length - 1;
    // 칸으로 들어가는 마지막 구간(4~6번은 칸 줄 그대로 서쪽으로)은 칸 자리 뱃머리로 뒤로
    const slot = last || (yachtOpenBerth(berthN) && Math.abs(dy) < 0.5);
    let o: Orient = 0;
    if (slot) f = home.f;
    else if (Math.abs(dy) > Math.abs(dx)) o = dy > 0 ? 1 : -1;
    else if (Math.abs(dx) > 0.5) f = dx > 0 ? 1 : -1;
    const backing = o === 0 && Math.abs(dx) > 0.5 && Math.sign(dx) !== f;
    out.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, o, f, len, vmax: yachtNavVmax(tier, dx, dy) * (backing ? YACHT_NAV_BACK_MUL : 1), dock: true });
  }
  return out;
}

/** 귀항 자동 항해 길 전체 (물 위 길 + 마리나 물길). 물 위 길을 못 찾으면 null (그때는 기존 빠른 물길) */
export function yachtHomePlan(g: YachtGeom, from: YachtPose, home: YachtPose, berthN: number, tier: YachtDeckTier, avoid: readonly Rect[] = []): YachtNavLeg[] | null {
  const legs = homePlan(g, from, home, berthN, tier, avoid);
  // 12/17 쪽배는 자동 귀항도 노 젓는 빠르기 (yachtSailSpeed — DINGHY_SAIL_SPEED 기준으로 줄인다)
  const k = yachtSailSpeed(tier, g) / YACHT_SAIL_SPEED[tier];
  return legs && k !== 1 ? legs.map((l) => ({ ...l, vmax: l.vmax * k })) : legs;
}
function homePlan(g: YachtGeom, from: YachtPose, home: YachtPose, berthN: number, tier: YachtDeckTier, avoid: readonly Rect[]): YachtNavLeg[] | null {
  const entry = yachtHomeEntry(berthN);
  // 12/17 해변 쪽배 계류장: 마리나 금지 구역 상자가 계류장 앞바다까지 덮어서, 내 칸 판정(마리나 안 물도 다닌다)으로 연안 시작 자리까지 → 출항 길을 거꾸로
  if (isDinghyBeachBerth(berthN)) {
    const path = yachtNavPath(g, from, entry, avoid, undefined, berthN);
    if (!path) return null;
    const sea = legsOf(path, from.f, tier);
    return turnAround(g, [...sea, ...yachtDockLegs(home, berthN, tier, sea.at(-1)?.f ?? from.f)]);
  }
  // 12/10 칸에서 바로 몰고 나온 배가 아직 마리나 안이면: 마리나 안 물로 칸 앞까지 (그 뒤 칸에 들어가는 마지막 구간은 그대로)
  if (yachtInMarina(g, from)) {
    const inner = innerPlan(g, from, home, berthN, tier, avoid);
    if (inner) return inner;
  }
  // 2026-12-10 3차 QA: 1~3번은 마리나 아래 물길 위·서쪽 근처에서 [귀항]하면 물길 동쪽 끝(들어가는 자리)까지 거꾸로 갔다가 되돌아왔다
  // (물길 한가운데서 [귀항 그만두기] 뒤 다시 [귀항] — 400px 앞에서 2,000px 넘게). 들어가는 자리보다 서쪽이면 물길에서 가장 가까운 자리로 들어간다
  if (!yachtOpenBerth(berthN)) {
    const dock = yachtDockLegs(home, berthN, tier, -1);
    const lane = dock[0];
    if (lane && lane.o === 0 && Math.abs(lane.by - lane.ay) < 0.5) {
      const jx = Math.max(Math.min(lane.ax, lane.bx), Math.min(Math.max(lane.ax, lane.bx), from.x));
      if (jx < entry.x - YACHT_NAV_CELL) {
        const path = yachtNavPath(g, from, { x: jx, y: lane.ay, f: lane.f }, avoid);
        if (path) {
          const sea = legsOf(path, from.f, tier);
          const rest = yachtDockLegs(home, berthN, tier, sea.at(-1)?.f ?? from.f);
          const first = rest[0];
          const len = Math.abs(first.bx - jx);
          const joined = len < 0.5 ? rest.slice(1) : [{ ...first, ax: jx, len }, ...rest.slice(1)];
          return turnAround(g, [...sea, ...joined]);
        }
      }
    }
  }
  const path = yachtNavPath(g, from, entry, avoid);
  if (!path) return null;
  const sea = legsOf(path, from.f, tier);
  const fEnd = sea.at(-1)?.f ?? from.f;
  return turnAround(g, [...sea, ...yachtDockLegs(home, berthN, tier, fEnd)]);
}

/** 12/10 선체가 마리나(옛 금지 구역 「다른 배 칸」 둘레)에 걸친 자리인지 — 칸에서 바로 몰고 나와 아직 마리나 안 */
const MARINA_ZONE = YACHT_NO_GO.find((z) => z.id === "marina")!.r;
export function yachtInMarina(g: YachtGeom, p: YachtPose): boolean {
  return hit(yachtHullRect(g, p), MARINA_ZONE);
}

/**
 * 마리나 안에서 시작한 귀항: 마리나 안 물(내 칸 기준 연안 운전 판정)로 칸 앞까지 길찾기 → 칸에 들어가는 마지막 구간은 기존 마리나 물길 그대로.
 *  - 1~3번: 칸 앞(빠른 출항 길의 첫 꺾임 — 뱃머리 쪽 24px)까지 → 고물부터 칸으로.
 *  - 4~6번: 칸 줄(동쪽으로 트인 물길) 위 가장 가까운 자리까지 → 칸 줄을 따라 고물부터 칸으로.
 */
function innerPlan(g: YachtGeom, from: YachtPose, home: YachtPose, berthN: number, tier: YachtDeckTier, avoid: readonly Rect[]): YachtNavLeg[] | null {
  const free = (x: number, y: number) => yachtNavOk(g, x, y, 0, avoid, berthN);
  let target: { x: number; y: number } | null = null;
  let rest: YachtNavLeg[] = [];
  const dock = yachtDockLegs(home, berthN, tier, home.f);
  if (!yachtOpenBerth(berthN)) {
    const last = dock.at(-1);
    if (!last) return null;
    // 칸 앞 자리가 막히면(맵 서쪽 끝 등) 칸 쪽으로 조금씩 당긴다
    for (let k = 0; k <= 6 && !target; k++) {
      const u = k / 6;
      const x = last.ax + (home.x - last.ax) * u;
      if (free(x, last.ay)) target = { x, y: last.ay };
    }
    if (!target) return null;
    const len = Math.abs(home.x - target.x);
    rest = len < 0.5 ? [] : [{ ...last, ax: target.x, len }];
  } else {
    const row = dock[0];
    if (!row || row.o !== 0) return null;
    const lo = Math.min(row.ax, row.bx);
    const hi = Math.max(row.ax, row.bx);
    // 칸 줄 밖(손가락 서쪽 물 등)에서 오면 칸 줄 동쪽 24px 앞에서 줄에 들어선다 (고물부터 칸으로 들어가게)
    const onRow = Math.abs(from.y - row.ay) <= YACHT_NAV_CELL && from.x >= lo;
    const jx = Math.max(onRow ? lo : Math.min(hi, lo + 24), Math.min(hi, from.x));
    if (!free(jx, row.ay)) return null;
    target = { x: jx, y: row.ay };
    const len = Math.abs(row.bx - jx);
    rest = len < 0.5 ? dock.slice(1) : [{ ...row, ax: jx, len }, ...dock.slice(1)];
  }
  const path = yachtNavPath(g, from, { x: target.x, y: target.y, f: home.f }, avoid, 120_000, berthN);
  if (!path) return null;
  const sea = legsOf(path, from.f, tier);
  // 칸으로 들어가는 구간은 마리나 물길 (dock) — 바다 길이 끝난 뱃머리에서 칸 자리 뱃머리로 돌아선다
  const legs = turnAround(g, [...sea, ...rest.map((L) => ({ ...L, dock: true as const }))], berthN);
  return legs.length ? legs : null;
}

/** 뱃머리를 반대로 돌리는 곳 (옆모습 → 옆모습 반대쪽): 앞모습(안 되면 뒷모습)을 거쳐 돈다 — 그 자리에서 3px 나갔다 돌아오는 짧은 두 구간 (화면이 돌기 그림으로 돈다) */
export const YACHT_NAV_TURN_PX = 3;
function turnAround(g: YachtGeom, legs: YachtNavLeg[], berthN?: number): YachtNavLeg[] {
  const out: YachtNavLeg[] = [];
  for (let i = 0; i < legs.length; i++) {
    const a = legs[i - 1];
    const b = legs[i];
    if (a && a.o === 0 && b.o === 0 && a.f !== b.f) {
      const x = a.bx;
      const y = a.by;
      const d = YACHT_NAV_TURN_PX;
      const ok = (yy: number, o: YachtFace) => yachtNavOk(g, x, yy, o, [], berthN);
      const o: YachtFace | null = ok(y, 1) && ok(y + d, 1) ? 1 : ok(y, -1) && ok(y - d, -1) ? -1 : a.dock ? 1 : null;
      if (o) {
        const v = yachtNavVmax(1, 0, 1);
        const dock = b.dock ? { dock: true as const } : {};
        out.push({ ax: x, ay: y, bx: x, by: y + o * d, o, f: a.f, len: d, vmax: v, ...dock }, { ax: x, ay: y + o * d, bx: x, by: y, o, f: b.f, len: d, vmax: v, ...dock });
      }
    }
    out.push(b);
  }
  return out;
}

// ── 따라가기 (서버가 틱마다 — 화면은 받은 자리를 그린다) ──

/** 자동 항해 진행: k 지금 구간 · s 구간 안 거리 · v 빠르기 · wait 다른 배 때문에 못 간 시간(ms — 움직이면 0) */
export type YachtNavRun = { legs: YachtNavLeg[]; k: number; s: number; v: number; wait: number };

/** 구간 사이 꺾이는 곳에서 줄일 빠르기 (도는 곳·뱃머리 바꾸는 곳은 거의 서고, 꺾인 각만큼) */
function cornerV(a: YachtNavLeg, b: YachtNavLeg): number {
  if (a.o !== b.o || a.f !== b.f) return YACHT_NAV_TURN_V;
  const ux = (a.bx - a.ax) / a.len;
  const uy = (a.by - a.ay) / a.len;
  const vx = (b.bx - b.ax) / b.len;
  const vy = (b.by - b.ay) / b.len;
  const c = ux * vx + uy * vy;
  return Math.max(YACHT_NAV_TURN_V, Math.min(a.vmax, b.vmax) * Math.max(0.25, (1 + c) / 2));
}

/** 지금 자리 (구간 k의 s) */
export function yachtNavPose(r: Pick<YachtNavRun, "legs" | "k" | "s">): YachtPose {
  const L = r.legs[Math.min(r.k, r.legs.length - 1)];
  if (!L) return { x: 0, y: 0, f: 1 };
  const u = Math.max(0, Math.min(1, r.s / L.len));
  return poseOf(L.ax + (L.bx - L.ax) * u, L.ay + (L.by - L.ay) * u, L.o, L.f);
}

/** 남은 거리 (px) */
export function yachtNavLeft(r: Pick<YachtNavRun, "legs" | "k" | "s">): number {
  let d = 0;
  for (let i = r.k; i < r.legs.length; i++) d += r.legs[i].len;
  return Math.max(0, d - r.s);
}

/** 이 빠르기로 낼 수 있는 가장 큰 빠르기 (앞으로 꺾이는 곳·끝에서 멈출 수 있게) */
function allowedV(r: YachtNavRun): number {
  const L = r.legs[r.k];
  let v = L.vmax;
  let d = L.len - r.s;
  for (let i = r.k; i < r.legs.length; i++) {
    const end = i === r.legs.length - 1 ? 0 : cornerV(r.legs[i], r.legs[i + 1]);
    v = Math.min(v, Math.sqrt(end * end + 2 * YACHT_NAV_DECEL * Math.max(0, d)));
    if (i + 1 < r.legs.length) {
      d += r.legs[i + 1].len;
      if (d > 400) break;
    }
  }
  return v;
}

/**
 * 한 걸음 (dtMs). blocked(p) = 그 자리가 다른 배에 닿는지 (닿으면 그 자리에 서서 기다린다 — 배끼리 튕기지 않게).
 * 돌려줌: 지금 자리 · done = 칸에 닿음
 */
export function yachtNavStep(r: YachtNavRun, dtMs: number, blocked?: (p: YachtPose) => boolean): { pose: YachtPose; done: boolean } {
  const dt = Math.max(0, Math.min(200, dtMs)) / 1000;
  if (r.k >= r.legs.length) return { pose: yachtNavPose({ ...r, k: r.legs.length - 1, s: r.legs.at(-1)?.len ?? 0 }), done: true };
  const want = allowedV(r);
  let v = r.v < want ? Math.min(want, r.v + YACHT_NAV_ACCEL * dt) : want;
  // 끝 바로 앞에서 멈춰 버리지 않게 아주 조금은 간다
  v = Math.max(v, Math.min(4, yachtNavLeft(r) / Math.max(dt, 1e-3)));
  let k = r.k;
  let s = r.s + v * dt;
  while (k < r.legs.length && s >= r.legs[k].len) {
    if (k === r.legs.length - 1) {
      s = r.legs[k].len;
      break;
    }
    s -= r.legs[k].len;
    k++;
  }
  const next = yachtNavPose({ legs: r.legs, k, s });
  if (blocked && v > 0 && blocked(next)) {
    r.v = 0;
    r.wait += dtMs;
    return { pose: yachtNavPose(r), done: false };
  }
  r.k = k;
  r.s = s;
  r.v = v;
  r.wait = 0;
  const done = k === r.legs.length - 1 && s >= r.legs[k].len - 1e-6;
  if (done) r.k = r.legs.length;
  return { pose: next, done };
}

/** 물 위 길 구간인지 (마리나 물길 전 — 다시 찾기는 여기서만) */
export const yachtNavAtSea = (r: Pick<YachtNavRun, "legs" | "k">): boolean => r.k < r.legs.length && !r.legs[r.k].dock;

/** 다 가는 데 걸리는 시간 (초 — 멈추지 않을 때, 시험·안내용) */
export function yachtNavDuration(legs: YachtNavLeg[], stepMs = 50): number {
  const r: YachtNavRun = { legs, k: 0, s: 0, v: 0, wait: 0 };
  let t = 0;
  for (let i = 0; i < 200_000; i++) {
    t += stepMs;
    if (yachtNavStep(r, stepMs).done) break;
  }
  return t / 1000;
}
