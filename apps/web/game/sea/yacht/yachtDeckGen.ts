import type { YachtGeomRaw } from "@tomb/protocol";
import { DINGHY_ART_DESIGNS, yachtArt, type YachtDesign, type YachtTier } from "./yachtArt";

// 12/9 요트 갑판 자리표 뽑기 (그림 → protocol yachtDeckGeom). 만들기 스크립트(scripts/gen-yacht-deck.ts)와 어긋남 시험(yachtDeck.test.ts)이 같이 쓴다.
// 판매 디자인 5종 × 3단계 + 12/13 어업지도단속선(patrol 1단계) + 12/16 쪽배 3안(skiff·lograft·sloop 1단계). 판(겨울·크리스마스)은 걷는 줄·자리를 바꾸지 않는다 (장식만).

const DESIGNS: readonly YachtDesign[] = ["modern", "runabout", "catamaran", "trawler", "party"];
const FACE = { down: 0, right: 1, up: 2, left: 3 } as const;

type Span = [number, number];

/** 겹치거나 맞닿은 토막을 합친다 (북→남 차례) */
function mergeSpans(list: Span[]): Span[] {
  const s = list.filter((v) => v[1] >= v[0]).sort((a, b) => a[0] - b[0]);
  const out: Span[] = [];
  for (const v of s) {
    const last = out[out.length - 1];
    if (last && v[0] <= last[1] + 1) last[1] = Math.max(last[1], v[1]);
    else out.push([v[0], v[1]]);
  }
  return out;
}

const inSpans = (c: readonly Span[] | undefined, y: number): boolean => !!c && c.some(([n, s]) => y >= n && y <= s);

/**
 * 걷는 칸: 그림 walkSpans(12/11 — x 줄마다 여러 토막, 키는 지나감)를 그대로 쓰되, 낚시 자리가 모두 닿게 두 가지만 덧붙인다.
 *  1) 낚시 자리 둘레 (±3px × ±2px)를 걷는 칸에 넣는다
 *  2) 조타실·선실이 남쪽 난간까지 덮어 끊긴 곳은 남쪽 난간 안쪽 3px 띠로 잇는다 (뱃머리 낚시 자리 — 실제 요트의 옆 갑판 길)
 * 그 뒤 오르는 곳(board)에서 닿지 않는 섬은 버린다 (서버·화면 모두 같은 칸 — 갇히는 자리 없게)
 */
function walkSpans(a: ReturnType<typeof yachtArt>): Span[][] {
  const col: Span[][] = [];
  for (let x = 0; x < a.w; x++) col.push(a.walkSpans(x).map(([n, s]) => [n, s] as Span));
  // 12/13 어업지도단속선: 둘레를 그 줄 걷는 칸 안으로 자른다 (난간 줄·선체 옆구리에 서지 않게 — 갑판 점검)
  const inside = a.design === "patrol";
  for (const s of a.seats)
    for (let x = s.x - 3; x <= s.x + 3; x++) {
      if (x < 0 || x >= a.w) continue;
      const pad: Span = [s.y - 2, s.y + 2];
      const add: Span[] = inside ? a.walkSpans(x).map(([n, so]): Span => [Math.max(n, pad[0]), Math.min(so, pad[1])]) : [pad];
      col[x] = mergeSpans([...col[x], ...add]);
    }
  // 빈 줄 잇기 (첫 걷는 x ~ 끝 걷는 x 사이 — 남쪽 끝을 따라)
  let prev = -1;
  for (let x = 0; x < a.w; x++) {
    if (!col[x].length) continue;
    if (prev >= 0 && x - prev > 1) {
      const sa = col[prev][col[prev].length - 1][1];
      const sb = col[x][col[x].length - 1][1];
      for (let k = prev + 1; k < x; k++) {
        const y = Math.round(sa + ((sb - sa) * (k - prev)) / (x - prev));
        col[k] = [[y - 2, y]];
      }
    }
    // 바로 옆 줄과 남쪽 토막이 겹치지 않으면 겹치게 늘린다 (위아래로 끊긴 곳)
    const p = x > 0 ? col[x - 1] : null;
    if (p && p.length) {
      const c = col[x];
      const ps = p[p.length - 1];
      const cs = c[c.length - 1];
      if (cs[0] > ps[1] || cs[1] < ps[0]) col[x] = mergeSpans([...c.slice(0, -1), [Math.min(cs[0], ps[1]), Math.max(cs[1], ps[0])]]);
    }
    prev = x;
  }
  // 오르는 곳에서 4방향으로 닿는 칸만 (닿지 않는 섬은 버린다)
  const H = a.h;
  const seen = new Uint8Array(a.w * H);
  const start = { x: a.board.x, y: a.board.y };
  if (!inSpans(col[start.x], start.y)) {
    let best: { x: number; y: number; d: number } | null = null;
    for (let x = 0; x < a.w; x++)
      for (const [n, s] of col[x]) {
        const y = Math.max(n, Math.min(s, start.y));
        const d = Math.hypot(x - start.x, y - start.y);
        if (!best || d < best.d) best = { x, y, d };
      }
    if (best) Object.assign(start, best);
  }
  const stack = [start.y * a.w + start.x];
  seen[stack[0]] = 1;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % a.w;
    const y = (i / a.w) | 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= a.w || ny < 0 || ny >= H) continue;
      const j = ny * a.w + nx;
      if (seen[j] || !inSpans(col[nx], ny)) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return col.map((c, x) => {
    const out: Span[] = [];
    for (const [n, s] of c) {
      let a0 = -1;
      for (let y = n; y <= s + 1; y++) {
        const ok = y <= s && seen[y * a.w + x] === 1;
        if (ok && a0 < 0) a0 = y;
        else if (!ok && a0 >= 0) {
          out.push([a0, y - 1]);
          a0 = -1;
        }
      }
    }
    return out;
  });
}

/**
 * 12/10 물에 닿는 선체 상자: 선체 층(hull)에서 갑판 위 끝(hullBox.y)부터 아래의 불투명 칸을 모두 덮는 상자 (돛대·조타실·깃발처럼 위로 솟은 것은 빼고,
 * 뱃머리 난간·고물 발판·흘수선처럼 선체 상자 밖으로 조금 나온 것은 넣는다 — 헤엄·놀거리가 선체 그림에 겹치지 않게)
 */
function wetBox(a: ReturnType<typeof yachtArt>): [number, number, number, number] {
  const g = a.hull;
  let x0 = Infinity;
  let x1 = -1;
  let y0 = Infinity;
  let y1 = -1;
  for (let y = a.hullBox.y; y < g.h; y++)
    for (let x = 0; x < g.w; x++)
      if ((g.get(x, y) & 255) >= 128) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const hb = a.hullBox;
  return x1 < 0 ? [hb.x, hb.y, hb.w, hb.h] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

export function yachtDeckGeomRaw(design: YachtDesign, tier: YachtTier): YachtGeomRaw {
  const a = yachtArt(tier, { design });
  const hb = a.hullBox;
  const spans = walkSpans(a);
  let x0 = -1;
  let last = -1;
  for (let x = 0; x < a.w; x++)
    if (spans[x].length) {
      if (x0 < 0) x0 = x;
      last = x;
    }
  // 줄여 쓰기: [같은 줄 수, 토막 수 k, 북1, 남1, … 북k, 남k] (k = 0 못 걷는 줄)
  const runs: number[][] = [];
  for (let x = x0; x <= last; x++) {
    const body = [spans[x].length, ...spans[x].flat()];
    const r = runs[runs.length - 1];
    if (r && r.length === body.length + 1 && body.every((v, i) => r[i + 1] === v)) r[0]++;
    else runs.push([1, ...body]);
  }
  return {
    w: a.w,
    h: a.h,
    hb: [hb.x, hb.y, hb.w, hb.h],
    x0,
    sp: runs.flat(),
    seats: a.seats.map((s) => [s.x, s.y, FACE[s.facing]]),
    board: [a.board.x, a.board.y],
    helm: [a.helm.x, a.helm.y, a.helm.lift],
    wb: wetBox(a),
  };
}

/** 판매 디자인 5종 × 3단계 전부 (키 = 디자인 + 단계, 예: modern3) */
export function yachtDeckGeomTable(): Record<string, YachtGeomRaw> {
  const out: Record<string, YachtGeomRaw> = {};
  for (const d of DESIGNS) for (const t of [1, 2, 3] as const) out[`${d}${t}`] = yachtDeckGeomRaw(d, t);
  // 12/13 운영자 어업지도단속선 (1단계 한 장)
  out.patrol1 = yachtDeckGeomRaw("patrol", 1);
  // 12/16 1인 쪽배 3안 (1단계 한 장씩)
  for (const d of DINGHY_ART_DESIGNS) out[`${d}1`] = yachtDeckGeomRaw(d, 1);
  return out;
}
