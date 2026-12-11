// 12/10 먼바다 큰 땅 (운영자 「먼바다에 섬 크게, 육지 같아 보이는 것도 넣어 줘. 상륙은 불가능하게 … 해안 절벽 같은 것 좀 보이게」).
// 화면 여러 개 크기의 큰 섬 둘 + 먼바다 가장자리를 따라 이어진 해안 절벽 둘. 배는 물가에서 막히고(상륙 없음), 사람도 못 올라가요.
// 서버(실시간 요트 자리 받기)·화면(몰기·어군·꾸미기)·테스트가 같은 순수 함수를 써요 (openSea openSeaNoGoAt이 부른다).
//
// 땅 하나 = 물 높이 해안선 다각형(pts — 손으로 찍은 점을 두 번 둥글린 것) + 솟은 높이 lift.
// 그림(web game/sea/yacht/openSeaLandArt)은 위에서 비스듬히 본 바다라 땅 윗면이 높이만큼 화면 위로 올라가 그려져요 —
// 그래서 막는 판정은 「배 상자를 아래로 lift만큼 늘려 해안선 다각형과 겹치는지」(= 해안선을 위로 lift만큼 쓸어 올린 모양과 겹침).
// 남쪽 물가는 절벽 발치에서, 북쪽 물가는 절벽 윗면 끝 조금 밖에서 막혀요 (배가 그림 속 땅 위에 올라가 보이지 않게).
// 2026-12-10 3차 QA: 솟은 높이를 해안선 점마다 따로 (openSeaLandShore — 그림 높이에서 뽑은 값). 낮은 풀밭·모래 해변은 낮게, 절벽만 높게 —
// 모래곶 섬 북쪽처럼 보이는 물가보다 40px 앞에서 막히던 보이지 않는 벽을 없앴어요. 점마다 물가 갈래도 (절벽 「cliff」 · 얕은 물가 「shore」 — 막힘 안내 글).

import { OPEN_SEA_LAND_SHORE } from "./openSeaLandShore";

type Rect = { x: number; y: number; w: number; h: number };
type Pt = readonly [number, number];

/** 물가 갈래: cliff = 깎아지른 벼랑(남쪽을 보는 절벽 면) · shore = 얕은 물가(낮은 풀밭·모래 해변·윗면 끝만 보이는 물가) */
export type OpenSeaShoreKind = "cliff" | "shore";

/** 큰 땅 id: north 북녘 갈매기 벼랑 · isle 등대곶 큰 섬 · south 모래곶 섬 · east 동녘 큰 벼랑 */
export type OpenSeaLandId = "north" | "isle" | "south" | "east";
export type OpenSeaLand = {
  id: OpenSeaLandId;
  name: string;
  /** 솟은 높이 (px — 그림의 가장 높은 땅·절벽보다 조금 크게) */
  lift: number;
  /** 물 높이 해안선 (월드, 둥글린 닫힌 다각형) */
  pts: readonly Pt[];
  /** 막는 모양 전체 상자 (해안선 상자를 위로 lift만큼 늘림 — 빠른 거르기) */
  box: Rect;
  /** 3차 QA: 해안선 점마다 솟은 높이 (px — 그 점에서 위로 쓸어 올리는 만큼, lift 이하) · 물가 갈래 */
  lifts: readonly number[];
  kinds: readonly OpenSeaShoreKind[];
};

/** 먼바다 원점 (openSea OPEN_SEA와 같다 — 서로 부르지 않게 숫자로) */
const X0 = 4096;
const Y0 = 0;

/** 손으로 찍은 해안선 (먼바다 안 상대 자리). 맵 밖으로 나간 점은 가장자리 땅 (맵 끝까지 이어진 육지) */
const SRC: { id: OpenSeaLandId; name: string; lift: number; ctrl: Pt[] }[] = [
  {
    id: "north",
    name: "북녘 갈매기 벼랑",
    lift: 84,
    ctrl: [
      [-200, -260],
      [2560, -260],
      [2530, 60],
      [2470, 210],
      [2390, 330],
      [2240, 380],
      [2080, 345],
      [1930, 330],
      [1810, 420],
      [1720, 540],
      [1600, 590],
      [1470, 575],
      [1370, 520],
      [1250, 470],
      [1120, 470],
      [1000, 500],
      [880, 560],
      [740, 610],
      [600, 600],
      [470, 650],
      [340, 740],
      [200, 800],
      [60, 840],
      [-200, 860],
    ],
  },
  {
    id: "isle",
    name: "등대곶 큰 섬",
    lift: 72,
    ctrl: [
      [4060, 900],
      [4100, 700],
      [4260, 560],
      [4480, 500],
      [4720, 470],
      [4960, 490],
      [5200, 540],
      [5390, 640],
      [5470, 800],
      [5430, 950],
      [5500, 1090],
      [5440, 1240],
      [5260, 1260],
      [5080, 1200],
      [4900, 1240],
      [4720, 1310],
      [4500, 1300],
      [4320, 1220],
      [4150, 1090],
    ],
  },
  {
    id: "south",
    name: "모래곶 섬",
    lift: 52,
    ctrl: [
      [2020, 3930],
      [2090, 3740],
      [2280, 3630],
      [2540, 3600],
      [2800, 3640],
      [3060, 3610],
      [3300, 3660],
      [3470, 3790],
      [3500, 3970],
      [3400, 4130],
      [3200, 4220],
      [2950, 4250],
      [2700, 4235],
      [2450, 4245],
      [2240, 4170],
      [2080, 4060],
    ],
  },
  {
    id: "east",
    name: "동녘 큰 벼랑",
    lift: 100,
    // 먼바다 동쪽 끝에서 튀어나온 곶 — 남쪽 물가가 동서로 길게 뻗어 높은 붉은 절벽이 정면으로 보인다
    ctrl: [
      [6400, 2150],
      [6080, 2200],
      [5850, 2260],
      [5640, 2380],
      [5470, 2560],
      [5380, 2760],
      [5330, 2950],
      [5260, 3120],
      [5300, 3280],
      [5420, 3380],
      [5600, 3400],
      [5760, 3360],
      [5880, 3430],
      [6000, 3480],
      [6140, 3460],
      [6400, 3500],
    ],
  },
];

/** 닫힌 다각형 둥글리기 (Chaikin — 모서리를 1/4·3/4로 깎기) */
function chaikin(p: readonly Pt[], n: number): Pt[] {
  let a: Pt[] = p.slice();
  for (let k = 0; k < n; k++) {
    const b: Pt[] = [];
    for (let i = 0; i < a.length; i++) {
      const [x0, y0] = a[i];
      const [x1, y1] = a[(i + 1) % a.length];
      b.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25], [x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
    }
    a = b;
  }
  return a.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as const);
}

/** 고정 난수 [-1, 1) (정수 칸) */
const hs = (i: number, salt: number) => {
  let h = Math.imul(i ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(salt + 7919, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 100_000) / 50_000 - 1;
};
/** 해안선 울퉁불퉁하게: 점마다 바깥쪽으로 부드러운 잡음만큼 밀거나 당김 (큰 물굽이 + 잔 굴곡 — 같은 입력이면 같은 모양) */
function rugged(p: readonly Pt[], amp: number, salt: number): Pt[] {
  const n = p.length;
  const wave = (i: number, len: number, s2: number) => {
    const t = i / len;
    const i0 = Math.floor(t);
    const f = t - i0;
    const u = f * f * (3 - 2 * f);
    return hs(i0 % Math.ceil(n / len), s2) * (1 - u) + hs((i0 + 1) % Math.ceil(n / len), s2) * u;
  };
  return p.map(([x, y], i) => {
    const [ax, ay] = p[(i - 1 + n) % n];
    const [bx, by] = p[(i + 1) % n];
    let nx = by - ay;
    let ny = -(bx - ax);
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    const v = wave(i, 3, salt) * 0.75 + wave(i, 1, salt + 1) * 0.3;
    return [x + nx * v * amp, y + ny * v * amp] as const;
  });
}

/** 솟은 높이 글자 (2px 단위 · 0-9a-zA-Z) */
export const SHORE_LIFT_ABC = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const shoreLiftOf = (c: string): number => Math.max(0, SHORE_LIFT_ABC.indexOf(c)) * 2;
export const shoreLiftChar = (lift: number): string => SHORE_LIFT_ABC[Math.max(0, Math.min(SHORE_LIFT_ABC.length - 1, Math.ceil(lift / 2)))];

export const OPEN_SEA_LANDS: readonly OpenSeaLand[] = SRC.map((s, k) => {
  const pts = chaikin(
    rugged(
      chaikin(
        s.ctrl.map(([x, y]) => [X0 + x, Y0 + y] as const),
        2,
      ),
      22,
      k * 101 + 7,
    ),
    2,
  );
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const { lifts, kinds } = shoreOf(s.id, pts.length, s.lift);
  return { id: s.id, name: s.name, lift: s.lift, pts, box: { x: x0, y: y0 - s.lift, w: x1 - x0, h: y1 - y0 + s.lift }, lifts, kinds };
});

/** 점마다 솟은 높이·갈래 (openSeaLandShore 글자 — 해안선 점 수가 다르면(모양을 바꿨는데 다시 뽑지 않음) 예전처럼 전부 lift · 절벽) */
function shoreOf(id: OpenSeaLandId, n: number, lift: number): { lifts: number[]; kinds: OpenSeaShoreKind[] } {
  const d = OPEN_SEA_LAND_SHORE[id];
  if (!d || d.lift.length !== n || d.kind.length !== n) return { lifts: Array.from({ length: n }, () => lift), kinds: Array.from({ length: n }, () => "cliff") };
  return {
    lifts: [...d.lift].map((c) => Math.min(lift, shoreLiftOf(c))),
    kinds: [...d.kind].map((c) => (c === "c" ? "cliff" : "shore")),
  };
}


/** 점이 해안선 다각형 안인지 (짝홀 규칙) */
export function inLandPoly(pts: readonly Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const boxHit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * 해안선 한 구간 a→b를 위로 쓸어 올린 사다리꼴(점마다 솟은 높이 la·lb)이 상자와 겹치는지.
 * 구간 위 x마다 물높이 B(x)·윗면 T(x) = B(x) − 높이(x) (둘 다 x에 대해 곧은 줄) — T(x) ≤ 상자 아래 · B(x) ≥ 상자 위인 x가 상자 가로 안에 있으면 겹침
 */
function quadHitsRect(ax: number, ay: number, la: number, bx: number, by: number, lb: number, r: Rect): boolean {
  const ry0 = r.y;
  const ry1 = r.y + r.h;
  if (Math.abs(bx - ax) < 1e-9) {
    if (ax < r.x || ax > r.x + r.w) return false;
    const top = Math.min(ay - la, by - lb);
    const bot = Math.max(ay, by);
    return top <= ry1 && bot >= ry0;
  }
  let lo = Math.max(r.x, Math.min(ax, bx));
  let hi = Math.min(r.x + r.w, Math.max(ax, bx));
  if (lo > hi) return false;
  const k = 1 / (bx - ax);
  // B(x) = ay + sB (x − ax) ≥ ry0 · T(x) = ay − la + sT (x − ax) ≤ ry1
  const sB = (by - ay) * k;
  const sT = (by - lb - (ay - la)) * k;
  const cut = (c0: number, s: number, limit: number, ge: boolean) => {
    // c0 + s (x − ax) ≥ limit (ge) 또는 ≤ limit
    if (Math.abs(s) < 1e-12) {
      if (ge ? c0 < limit : c0 > limit) hi = lo - 1;
      return;
    }
    const x = ax + (limit - c0) / s;
    if (s > 0 === ge) lo = Math.max(lo, x);
    else hi = Math.min(hi, x);
  };
  cut(ay, sB, ry0, true);
  cut(ay - la, sT, ry1, false);
  return lo <= hi + 1e-9;
}

/** 상자와 겹치는 해안선 구간 (윗면까지 쓸어 올린 모양 — 상자 가운데에 가장 가까운 구간 번호, 없으면 -1) */
function hitEdge(l: OpenSeaLand, r: Rect): number {
  const p = l.pts;
  const L = l.lifts;
  const n = p.length;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  let best = -1;
  let bd = Infinity;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (!quadHitsRect(p[i][0], p[i][1], L[i], p[j][0], p[j][1], L[j], r)) continue;
    const d = Math.hypot((p[i][0] + p[j][0]) / 2 - cx, (p[i][1] + p[j][1]) / 2 - cy);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

/** 상자가 그 땅(해안선을 점마다 솟은 높이만큼 위로 쓸어 올린 모양)과 겹치는지 */
export function landHitsRect(l: OpenSeaLand, r: Rect): boolean {
  if (!boxHit(r, l.box)) return false;
  return hitEdge(l, r) >= 0 || inLandPoly(l.pts, r.x + r.w / 2, r.y + r.h / 2);
}

/** 상자가 닿는 큰 땅 (없으면 null) */
export function openSeaLandAt(r: Rect): OpenSeaLand | null {
  for (const l of OPEN_SEA_LANDS) if (landHitsRect(l, r)) return l;
  return null;
}

/** 3차 QA: 상자가 닿는 큰 땅과 그 물가 갈래 (막힘 안내 — 절벽 · 얕은 물가). 땅 속 깊이 들어간 상자는 가장 가까운 점의 갈래 */
export function openSeaLandHit(r: Rect): { land: OpenSeaLand; kind: OpenSeaShoreKind } | null {
  for (const l of OPEN_SEA_LANDS) {
    if (!boxHit(r, l.box)) continue;
    const i = hitEdge(l, r);
    if (i >= 0) {
      const j = (i + 1) % l.pts.length;
      return { land: l, kind: l.kinds[i] === "cliff" || l.kinds[j] === "cliff" ? "cliff" : "shore" };
    }
    if (inLandPoly(l.pts, r.x + r.w / 2, r.y + r.h / 2)) {
      let k = 0;
      let bd = Infinity;
      for (let q = 0; q < l.pts.length; q++) {
        const d = Math.hypot(l.pts[q][0] - (r.x + r.w / 2), l.pts[q][1] - (r.y + r.h / 2));
        if (d < bd) {
          bd = d;
          k = q;
        }
      }
      return { land: l, kind: l.kinds[k] };
    }
  }
  return null;
}

/** 점 둘레 pad 안에 큰 땅이 있는지 (꾸미기·생물·어군이 땅을 피할 때) */
export const nearOpenSeaLand = (x: number, y: number, pad: number): boolean => openSeaLandAt({ x: x - pad, y: y - pad, w: pad * 2, h: pad * 2 }) !== null;

/** 해안선 다각형 바깥으로 점까지 거리 (안이면 음수 — 테스트·꾸미기 자리 잡기용, 느리다) */
export function landShoreDist(l: OpenSeaLand, x: number, y: number): number {
  let best = Infinity;
  const p = l.pts;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j];
    const [bx, by] = p[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
  }
  return inLandPoly(p, x, y) ? -best : best;
}
