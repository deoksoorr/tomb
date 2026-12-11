// 12/10 먼바다 큰 땅 그림 (운영자 「먼바다에 섬 크게, 육지 같아 보이는 것도 넣어 줘. 상륙은 불가능하게 … 해안 절벽 같은 것 좀 보이게」
// — 시안 ~/Desktop/목요일작업/먼바다큰섬_1210). 해안선·막는 판정은 protocol openSeaLand (서버 같이).
//
// 위에서 비스듬히 본 바다(3/4)라 땅을 「높이 지도」로 그려요: 물 높이 해안선 안쪽으로 바위 턱(1~3) → 첫 절벽 → 층계 턱(풀·갈매기 둥지) → 둘째 절벽 → 윗면(풀밭·숲·언덕).
// 땅 점 (x, y)의 높이 E만큼 화면 위로 올려 그리면, 남쪽을 보는 물가에선 높이가 갑자기 뛰는 자리가 세로 바위 면(층진 절벽)으로 보이고 북쪽 물가는 윗면 끝만 보여요.
// 모래 해변 자리는 높이가 천천히 올라 모래 → 사구 → 풀밭. 물가 바깥은 얕은 물 색 · 흰 물거품(절벽 발치는 부서지는 포말) · 절벽 그림자(빛은 왼쪽 위).
// 큰 그림이라 LAND_CHUNK(128) 조각으로 따로 구워요 (화면 둘레 조각만 굽고 화면 밖은 끔 — OpenSeaLands). 1배 도트, 정수 배 확대 없음. 순수 함수(Grid).
// 때(낮·노을·밤)는 장면 어둠 겹이 맡고 그림은 판(기본 · 겨울/크리스마스 눈)만 달라요. 불빛·폭포 물줄기·물보라·갈매기는 OpenSeaLands가 움직여요.

import { OPEN_SEA, OPEN_SEA_LANDS, inLandPoly, type OpenSeaLand, type OpenSeaLandId, type OpenSeaShoreKind } from "@tomb/protocol";
import type { MapConcept } from "@/lib/mapConcept";
import { Grid, hash2, mix, vnoise, type Color } from "../../sprites/pixel";
import { ICE, SNOW } from "../../sprites/winterArt";
import { palmArt, RAMP } from "../seaArt";
import { BULB_COLORS } from "../seaWinterArt";

const hexes = (a: readonly string[]): readonly Color[] => a.map((h) => parseInt(h.slice(1), 16));
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (B4[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
/** 단계 고르기 (v 0 밝음 → 1 어두움, 사이는 순서 디더) */
const pk = (ramp: readonly Color[], v: number, x: number, y: number): Color => {
  const n = ramp.length - 1;
  const f = Math.max(0, Math.min(n, v * n));
  const i = Math.floor(f);
  return ramp[Math.min(n, i + (f - i > bayer(x, y) ? 1 : 0))];
};
const rgba = (c: Color, a = 255) => ((c << 8) | (a & 255)) >>> 0;

/** 조각 한 변 (월드 px) */
export const LAND_CHUNK = 128;

// ── 빛깔 ──
/** 층진 바위 절벽 (밝음 → 어두움) — 따뜻한 회갈색 사암 */
const CLIFF = hexes(["#f1e8d8", "#e0d5c2", "#cbbfaa", "#b3a792", "#998d7a", "#7d7362", "#625a4d", "#4a443b"]);
/** 동녘 큰 벼랑은 붉은빛 도는 바위 */
const CLIFF_RED = hexes(["#f3dccb", "#e5c6b0", "#d2ac94", "#ba927b", "#9e7965", "#816253", "#654d43", "#4c3a34"]);
/** 등대곶·모래곶은 잿빛 화강암 */
const CLIFF_GRAY = hexes(["#eef0ee", "#d9dcda", "#c1c6c5", "#a7aeae", "#8c9494", "#717a7c", "#586065", "#42484e"]);
const GRASS = RAMP.grass;
const GRASS_DEEP = hexes(["#89b876", "#77a66b", "#679662", "#588559", "#4a744f"]);
const MOSS = hexes(["#c6dc98", "#a6c67e", "#86ad6a", "#6c9259"]);
const ALGAE = 0x5e7048;
const WET_ROCK = hexes(["#7d8478", "#646b62", "#4f564f", "#3d433e"]);
const SAND = RAMP.sand;
const WET = RAMP.wet;
const FOAM = 0xf4fcfc;
const PAD_DIRT = hexes(["#d8ccb0", "#c6b896", "#b0a07e", "#9a8a6a"]);
const STONE = hexes(["#f0ece4", "#dcd6ca", "#c4bcae", "#a89f90", "#8a8274", "#6c6559", "#524c43"]);
const PINE = hexes(["#8fbe78", "#6ea462", "#558c54", "#437848", "#35623e", "#2a4e34"]);
const LEAF = RAMP.leaf;
const TRUNK = RAMP.trunk;

// ── 땅마다 꾸밈 (자리는 먼바다 안 상대 좌표) ──

type Beach = { x: number; y: number; rx: number; ry: number };
export type LandFeatKind = "fort" | "light" | "beacon";
type Feat = { k: LandFeatKind; x: number; y: number; r: number };
type Fall = { x: number; w: number; len: number };
type Cave = { x: number; w: number; h: number };
type Style = {
  salt: number;
  /** 절벽 높이 (lift 대비 몫 — 낮은 곳 · 높은 곳) */
  hc: [number, number];
  cliff: readonly Color[];
  beaches: Beach[];
  /** 숲 문턱 (작을수록 숲이 넓다) */
  forest: number;
  /** 갈매기 둥지 줄 (남쪽 물가 x 범위) */
  nests: [number, number][];
  feats: Feat[];
  falls: Fall[];
  caves: Cave[];
  palms?: boolean;
};

const STYLE: Record<OpenSeaLandId, Style> = {
  north: {
    salt: 31,
    hc: [0.62, 0.92],
    cliff: CLIFF,
    beaches: [{ x: 1300, y: 500, rx: 120, ry: 70 }],
    forest: 0.42,
    nests: [
      [330, 640],
      [1990, 2330],
    ],
    feats: [{ k: "fort", x: 1640, y: 470, r: 70 }],
    falls: [{ x: 1040, w: 9, len: 200 }],
    caves: [{ x: 770, w: 22, h: 20 }],
  },
  isle: {
    salt: 57,
    hc: [0.55, 0.9],
    cliff: CLIFF_GRAY,
    beaches: [{ x: 4610, y: 1300, rx: 150, ry: 80 }],
    forest: 0.46,
    nests: [
      [4180, 4420],
      [5020, 5200],
    ],
    feats: [{ k: "light", x: 5400, y: 1145, r: 46 }],
    falls: [{ x: 4930, w: 7, len: 150 }],
    caves: [{ x: 5230, w: 18, h: 16 }],
  },
  south: {
    salt: 83,
    hc: [0.5, 0.85],
    cliff: CLIFF_GRAY,
    beaches: [
      { x: 2760, y: 4250, rx: 560, ry: 130 },
      { x: 2120, y: 3870, rx: 110, ry: 110 },
    ],
    forest: 0.5,
    nests: [[3260, 3470]],
    feats: [{ k: "beacon", x: 3370, y: 4010, r: 44 }],
    falls: [],
    caves: [{ x: 3440, w: 16, h: 14 }],
    palms: true,
  },
  east: {
    salt: 109,
    hc: [0.7, 0.95],
    cliff: CLIFF_RED,
    beaches: [],
    forest: 0.4,
    nests: [
      [5330, 5560],
      [5960, 6120],
    ],
    feats: [],
    falls: [{ x: 5700, w: 12, len: 260 }],
    caves: [{ x: 5470, w: 26, h: 28 }],
  },
};

// ── 해안선 거리 (4px 칸 · 둘레 칸만 정확히) ──

const CELL = 4;
const MAXD = 220;
type Field = { x0: number; y0: number; cw: number; ch: number; d: Float32Array };
const fields = new Map<OpenSeaLandId, Field>();

function buildField(l: OpenSeaLand): Field {
  const x0 = Math.floor(l.box.x - 140);
  const y0 = Math.floor(l.box.y - 140);
  const cw = Math.ceil((l.box.w + 280) / CELL) + 2;
  const ch = Math.ceil((l.box.h + 280) / CELL) + 2;
  const BIG = 1e6;
  const d = new Float32Array(cw * ch).fill(BIG);
  const p = l.pts;
  const n = p.length;
  // 1) 해안선 둘레 띠(NEAR 안)만 선분까지 정확한 거리
  const NEAR = 20;
  const B = 32;
  const bw = Math.ceil((cw * CELL) / B) + 1;
  const bh = Math.ceil((ch * CELL) / B) + 1;
  const buckets: number[][] = Array.from({ length: bw * bh }, () => []);
  for (let i = 0; i < n; i++) {
    const [ax, ay] = p[i];
    const [bx, by] = p[(i + 1) % n];
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - NEAR - x0) / B));
    const i1 = Math.min(bw - 1, Math.floor((Math.max(ax, bx) + NEAR - x0) / B));
    const j0 = Math.max(0, Math.floor((Math.min(ay, by) - NEAR - y0) / B));
    const j1 = Math.min(bh - 1, Math.floor((Math.max(ay, by) + NEAR - y0) / B));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) buckets[j * bw + k].push(i);
  }
  for (let cj = 0; cj < ch; cj++) {
    const py = y0 + cj * CELL;
    for (let ci = 0; ci < cw; ci++) {
      const px = x0 + ci * CELL;
      const bk = buckets[Math.floor((py - y0) / B) * bw + Math.floor((px - x0) / B)];
      let best = BIG;
      for (const i of bk) {
        const [ax, ay] = p[i];
        const [bx, by] = p[(i + 1) % n];
        const dx = bx - ax;
        const dy = by - ay;
        const t = clamp01(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1));
        const dd = Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
        if (dd < best) best = dd;
      }
      if (best <= NEAR) d[cj * cw + ci] = best;
    }
  }
  // 2) 나머지는 두 번 훑어 퍼뜨림 (모따기 거리 — 칸 4px, 대각 5.66px)
  const S = CELL;
  const DG = CELL * Math.SQRT2;
  for (let cj = 0; cj < ch; cj++)
    for (let ci = 0; ci < cw; ci++) {
      const k = cj * cw + ci;
      let v = d[k];
      if (ci > 0) v = Math.min(v, d[k - 1] + S);
      if (cj > 0) {
        v = Math.min(v, d[k - cw] + S);
        if (ci > 0) v = Math.min(v, d[k - cw - 1] + DG);
        if (ci < cw - 1) v = Math.min(v, d[k - cw + 1] + DG);
      }
      d[k] = v;
    }
  for (let cj = ch - 1; cj >= 0; cj--)
    for (let ci = cw - 1; ci >= 0; ci--) {
      const k = cj * cw + ci;
      let v = d[k];
      if (ci < cw - 1) v = Math.min(v, d[k + 1] + S);
      if (cj < ch - 1) {
        v = Math.min(v, d[k + cw] + S);
        if (ci < cw - 1) v = Math.min(v, d[k + cw + 1] + DG);
        if (ci > 0) v = Math.min(v, d[k + cw - 1] + DG);
      }
      d[k] = v;
    }
  // 3) 안쪽이면 + (짝홀 — 가로줄과 만나는 자리), MAXD에서 자름
  for (let cj = 0; cj < ch; cj++) {
    const py = y0 + cj * CELL;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const [ax, ay] = p[i];
      const [bx, by] = p[(i + 1) % n];
      if (ay > py !== by > py) xs.push(ax + ((py - ay) * (bx - ax)) / (by - ay));
    }
    xs.sort((a, b) => a - b);
    let xi = 0;
    let inside = false;
    for (let ci = 0; ci < cw; ci++) {
      const px = x0 + ci * CELL;
      while (xi < xs.length && xs[xi] <= px) {
        inside = !inside;
        xi++;
      }
      const k = cj * cw + ci;
      const v = Math.min(MAXD, d[k]);
      d[k] = inside ? v : -v;
    }
  }
  return { x0, y0, cw, ch, d };
}

const fieldOf = (id: OpenSeaLandId): Field => {
  let f = fields.get(id);
  if (!f) {
    f = buildField(landOf(id));
    fields.set(id, f);
  }
  return f;
};
const landOf = (id: OpenSeaLandId): OpenSeaLand => OPEN_SEA_LANDS.find((l) => l.id === id)!;

/** 해안선까지 거리 (+ 안쪽 · − 바깥, 둘레 MAXD에서 잘림) */
function sdf(F: Field, x: number, y: number): number {
  const fx = (x - F.x0) / CELL;
  const fy = (y - F.y0) / CELL;
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  if (i < 0 || j < 0 || i >= F.cw - 1 || j >= F.ch - 1) return -MAXD;
  const u = fx - i;
  const v = fy - j;
  const k = j * F.cw + i;
  const a = F.d[k];
  const b = F.d[k + 1];
  const c = F.d[k + F.cw];
  const d = F.d[k + F.cw + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ── 높이 · 재질 ──

const M_WATER = 0;
const M_SHELF = 1;
const M_TERRACE = 2;
const M_TOP = 3;
const M_SAND = 4;
const M_DUNE = 5;
const M_PAD = 6;

/** 꾸밈 (월드 좌표로 바꾼 것 · 강줄기 · 받침 높이) */
type Ready = {
  l: OpenSeaLand;
  F: Field;
  st: Style;
  beaches: Beach[];
  pads: { k: LandFeatKind; x: number; y: number; r: number; e: number }[];
  rivers: { pts: { x: number; y: number }[]; w: number; x0: number; y0: number; x1: number; y1: number }[];
  falls: { x: number; y: number; w: number; top: number }[];
  caves: { x: number; y: number; w: number; h: number }[];
};
const readies = new Map<OpenSeaLandId, Ready>();

// 높이 계산 결과 (함수 하나가 여러 값을 돌려줄 때 물체를 만들지 않게)
let _e = 0;
let _m = 0;
let _d = 0;
let _b = 0;

/** 땅 점 (x, y)의 높이·재질 → _e, _m, _d(물가에서 안쪽 거리), _b(해변 몫) */
function evalRaw(R: Ready, x: number, y: number, pads: boolean): void {
  const d = sdf(R.F, x, y);
  const st = R.st;
  const s = st.salt;
  let b = 0;
  for (const be of R.beaches) {
    // 안쪽(북쪽)으로는 길게 — 모래밭에서 윗면까지 천천히 오르는 골짜기
    const q = Math.hypot((x - be.x) / be.rx, (y - be.y) / (y < be.y ? be.ry * 2.6 : be.ry));
    if (q < 1.25) b = Math.max(b, clamp01((1.25 - q) / 0.32));
  }
  _b = b;
  if (d < -70) {
    _e = 0;
    _m = M_WATER;
    _d = d;
    return;
  }
  const n1 = vnoise(x, y, 9, s);
  const dA = d - (1.5 + n1 * 4.5);
  _d = dA;
  if (dA <= 0) {
    _e = 0;
    _m = M_WATER;
    return;
  }
  const lift = R.l.lift;
  const n2 = vnoise(x, y, 23, s + 1);
  const n3 = vnoise(x, y, 61, s + 2);
  const n4 = vnoise(x, y, 170, s + 3);
  const Hc = lift * (st.hc[0] + (st.hc[1] - st.hc[0]) * n4) - 4;
  const s1 = 2 + 5 * n2;
  const tw = 4 + 13 * n3;
  const H1 = Hc * (0.32 + 0.26 * vnoise(x, y, 90, s + 4));
  const hill = (vnoise(x, y, 140, s + 5) - 0.38) * 24 * clamp01((dA - s1 - tw - 10) / 80);
  const eTop = Math.max(H1 + 4, Hc + hill);
  let e: number;
  let m: number;
  if (dA < s1) {
    e = n1 > 0.62 ? 3 : 2;
    m = M_SHELF;
  } else if (dA < s1 + tw) {
    e = H1 + (dA - s1) * 0.2;
    m = M_TERRACE;
  } else {
    e = eTop;
    m = M_TOP;
  }
  if (b > 0) {
    // 해변: 모래 평지 → 윗면 높이까지 천천히 (안쪽에서 절벽 높이와 만나 턱이 생기지 않게)
    const u = clamp01((dA - 18) / 130);
    const eb = dA < 18 ? dA * 0.08 : 1.4 + (eTop - 1.4) * u * u * (3 - 2 * u);
    e = e * (1 - b) + Math.min(e, eb) * b;
    if (b > 0.25) {
      if (e <= 3.6) m = M_SAND;
      else if (e <= 10) m = M_DUNE;
      else if (m !== M_TOP) m = M_TOP;
    }
  }
  if (pads)
    for (const p of R.pads) {
      const q = Math.hypot(x - p.x, (y - p.y) * 1.3) / p.r;
      if (q < 1.4) {
        const k = clamp01((1.4 - q) / 0.4);
        e = e * (1 - k) + p.e * k;
        if (q < 0.62 + (vnoise(x, y, 7, 61) - 0.5) * 0.35 && m === M_TOP) m = M_PAD;
      }
    }
  _e = Math.max(1, Math.min(lift - 2, Math.round(e)));
  _m = m;
}

/** 땅 점 높이 (물이면 0) */
function heightAt(R: Ready, x: number, y: number): number {
  evalRaw(R, x, y, true);
  return _m === M_WATER ? 0 : _e;
}

/** 솟은 높이 여유 (px — 나무 끝·잡음) · 가장 낮은 값 */
export const SHORE_LIFT_PAD = 6;
export const SHORE_LIFT_MIN = 4;

/**
 * 3차 QA: 해안선 점마다 그림이 물높이 위로 솟아 보이는 높이·물가 갈래 (protocol openSeaLandShore를 만들고 맞춰 본다 — openSeaLandShore.test).
 * 그 점 x 줄(±3px)에서 남쪽 땅 점 (x, y+d)이 높이 E만큼 위로 그려지면 화면에선 y + d − E — 물가보다 위로 올라간 만큼(max E − d)이 솟은 높이.
 * 갈래: 바깥쪽이 남쪽을 보고(절벽 면이 보이는 물가) 해변이 아니며 안쪽 12px 땅이 12px 넘게 솟았으면 절벽, 아니면 얕은 물가
 */
export function landShoreProfile(id: OpenSeaLandId): { raw: number; lift: number; kind: OpenSeaShoreKind }[] {
  const R = ready(id);
  const p = R.l.pts;
  const n = p.length;
  const L = R.l.lift;
  return p.map(([x, y], i) => {
    let raw = 0;
    for (const dx of [-3, 0, 3]) for (let d = 0; d <= L; d++) raw = Math.max(raw, heightAt(R, x + dx, y + d) - d);
    const [ax, ay] = p[(i - 1 + n) % n];
    const [bx, by] = p[(i + 1) % n];
    let nx = by - ay;
    let ny = -(bx - ax);
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    if (inLandPoly(p, x + nx * 4, y + ny * 4)) {
      nx = -nx;
      ny = -ny;
    }
    evalRaw(R, x - nx * 12, y - ny * 12, true);
    const inner = _m === M_WATER ? 0 : _e;
    const beach = _b;
    const kind: OpenSeaShoreKind = ny > 0.25 && beach < 0.25 && inner > 12 ? "cliff" : "shore";
    return { raw, lift: Math.min(L, Math.max(SHORE_LIFT_MIN, Math.ceil(raw) + SHORE_LIFT_PAD)), kind };
  });
}

/** 남쪽 물가 (x 줄에서 맨 아래 땅 — 없으면 NaN) */
function southShore(R: Ready, x: number): number {
  const F = R.F;
  for (let y = F.y0 + F.ch * CELL - 8; y > F.y0; y -= 2) if (sdf(F, x, y) > 4) return y;
  return NaN;
}

function ready(id: OpenSeaLandId): Ready {
  let R = readies.get(id);
  if (R) return R;
  const l = landOf(id);
  const st = STYLE[id];
  const X = OPEN_SEA.x0;
  const Y = OPEN_SEA.y0;
  R = {
    l,
    F: fieldOf(id),
    st,
    beaches: st.beaches.map((b) => ({ ...b, x: X + b.x, y: Y + b.y })),
    pads: [],
    rivers: [],
    falls: [],
    caves: [],
  };
  for (const f of st.feats) {
    evalRaw(R, X + f.x, Y + f.y, false);
    R.pads.push({ k: f.k, x: X + f.x, y: Y + f.y, r: f.r, e: _e });
  }
  // 폭포: 남쪽 물가 절벽 위에서 떨어진다 — 윗면에는 강줄기가 안쪽으로 굽이쳐 들어간다
  for (const [i, f] of st.falls.entries()) {
    const x = X + f.x;
    const y = southShore(R, x);
    if (!Number.isFinite(y)) continue;
    // 절벽 끝(윗면 시작) 찾기: 물가에서 북쪽으로 올라가며 윗면 재질이 나올 때까지
    let ty = y;
    for (let k = 0; k < 60; k++) {
      evalRaw(R, x, y - k, false);
      if (_m === M_TOP) {
        ty = y - k;
        break;
      }
    }
    evalRaw(R, x, ty, false);
    R.falls.push({ x, y, w: f.w, top: _e });
    const pts: { x: number; y: number }[] = [];
    let cx = x;
    let cy = ty + 2;
    for (let k = 0; k * 5 < f.len; k++) {
      pts.push({ x: cx, y: cy });
      cy -= 5;
      cx += (vnoise(k * 7, i * 31, 6, st.salt + 40) - 0.5) * 7;
    }
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    R.rivers.push({ pts, w: Math.max(3, f.w * 0.45), x0: Math.min(...xs) - 12, y0: Math.min(...ys) - 12, x1: Math.max(...xs) + 12, y1: Math.max(...ys) + 12 });
  }
  for (const c of st.caves) {
    const x = X + c.x;
    const y = southShore(R, x);
    if (Number.isFinite(y)) R.caves.push({ x, y, w: c.w, h: c.h });
  }
  readies.set(id, R);
  return R;
}

/** 강줄기까지 거리 (멀면 큰 값) */
function riverDist(R: Ready, x: number, y: number): number {
  let best = 1e9;
  for (const r of R.rivers) {
    if (x < r.x0 || x > r.x1 || y < r.y0 || y > r.y1) continue;
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i];
      const b = r.pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = clamp01(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1));
      const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t)) - r.w * (0.6 + 0.4 * (1 - i / r.pts.length));
      if (d < best) best = d;
    }
  }
  return best;
}

// ── 나무 · 둥지 · 바위 (땅마다 한 번 자리 잡기) ──

type Tree = { x: number; y: number; e: number; v: number };
type Nest = { x: number; y: number; e: number; gull: boolean; left: boolean };
type Rock = { x: number; y: number; e: number; r: number };
type Props = { trees: Tree[]; nests: Nest[]; rocks: Rock[] };
const props = new Map<OpenSeaLandId, Props>();

function propsOf(id: OpenSeaLandId): Props {
  let P = props.get(id);
  if (P) return P;
  const R = ready(id);
  const st = R.st;
  const F = R.F;
  const trees: Tree[] = [];
  const G = 15;
  const gx0 = Math.max(F.x0, OPEN_SEA.x0 - 40);
  const gx1 = Math.min(F.x0 + F.cw * CELL, OPEN_SEA.x0 + OPEN_SEA.w + 40);
  const gy0 = Math.max(F.y0, OPEN_SEA.y0 - 40);
  const gy1 = Math.min(F.y0 + F.ch * CELL, OPEN_SEA.y0 + OPEN_SEA.h + 60);
  for (let gy = gy0; gy < gy1; gy += G)
    for (let gx = gx0; gx < gx1; gx += G) {
      const x = gx + Math.floor(hash2(gx, gy, st.salt + 11) * G);
      const y = gy + Math.floor(hash2(gx, gy, st.salt + 12) * G);
      const d = sdf(F, x, y);
      if (d < 30) continue;
      // 북쪽에 땅이 넉넉히 있어야 (나무가 물가 윗면 끝 밖으로 솟아 배 뒤에서 튀어나오지 않게)
      if (sdf(F, x, y - 46) < 6) continue;
      const fm = vnoise(x, y, 190, st.salt + 9) + (hash2(x, y, st.salt + 13) - 0.5) * 0.18;
      const lone = hash2(x, y, st.salt + 14) < 0.05;
      if (fm < st.forest && !lone) continue;
      evalRaw(R, x, y, true);
      if (_m !== M_TOP || (_b > 0.2 && hash2(x, y, st.salt + 17) < 0.35 + _b * 0.5)) continue;
      if (riverDist(R, x, y) < 12) continue;
      if (R.pads.some((p) => Math.hypot(x - p.x, (y - p.y) * 1.3) < p.r + 22)) continue;
      const pal = !!st.palms && _b > 0.02 && hash2(x, y, st.salt + 15) < 0.75;
      trees.push({ x, y, e: _e, v: pal ? 6 + (hash2(x, y, 3) < 0.5 ? 0 : 1) : Math.floor(hash2(x, y, st.salt + 16) * 6) });
    }
  trees.sort((a, b) => a.y - b.y);
  // 갈매기 둥지: 남쪽 물가 층계 턱 위
  const nests: Nest[] = [];
  for (const [a, b] of st.nests)
    for (let rx = a; rx <= b; rx += 26 + Math.floor(hash2(rx, 0, st.salt) * 24)) {
      const x = OPEN_SEA.x0 + rx;
      const y = southShore(R, x);
      if (!Number.isFinite(y)) continue;
      for (let k = 2; k < 40; k++) {
        evalRaw(R, x, y - k, true);
        if (_m === M_TERRACE) {
          // 층계 턱 가운데쯤
          evalRaw(R, x, y - k - 2, true);
          if (_m !== M_TERRACE) break;
          nests.push({ x, y: y - k - 2, e: _e, gull: hash2(x, 1, st.salt) < 0.7, left: hash2(x, 2, st.salt) < 0.5 });
          break;
        }
        if (_m === M_TOP || _m === M_SAND) break;
      }
    }
  // 절벽 발치 바위: 남쪽 물가 바위 턱에 띄엄띄엄
  const rocks: Rock[] = [];
  for (let gx = gx0; gx < gx1; gx += 9) {
    if (hash2(gx, 7, st.salt) > 0.34) continue;
    const y = southShore(R, gx);
    if (!Number.isFinite(y)) continue;
    // 물가 아래로 내려가 바위 턱 찾기
    for (let k = -6; k < 12; k++) {
      evalRaw(R, gx, y - k, false);
      if (_m === M_SHELF && _b < 0.3) {
        rocks.push({ x: gx, y: y - k, e: _e, r: 2.5 + hash2(gx, 8, st.salt) * 4.5 });
        break;
      }
    }
  }
  P = { trees, nests, rocks };
  props.set(id, P);
  return P;
}

// ── 작은 그림 (나무 · 둥지 · 바위 · 랜드마크) ──

type Sprite = { g: Grid; ox: number; oy: number };
const sprites = new Map<string, Sprite>();
const spr = (key: string, make: () => Sprite): Sprite => {
  let s = sprites.get(key);
  if (!s) {
    s = make();
    sprites.set(key, s);
  }
  return s;
};

/** 테두리 (제 색에서 나온 짙은 색, 투명 칸에만) */
function rim(g: Grid, k = 0.45): void {
  const src = g.px.slice();
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if ((src[y * g.w + x] & 255) !== 0) continue;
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
        if (nx < 0 || ny < 0 || nx >= g.w || ny >= g.h) continue;
        const v = src[ny * g.w + nx];
        if ((v & 255) < 200) continue;
        const c = v >>> 8;
        const l = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + (c & 255) * 0.15;
        if (l < bl) {
          bl = l;
          best = c;
        }
      }
      if (best >= 0) g.px[y * g.w + x] = rgba(mix(mix(best, 0, k), 0x2a3a30, 0.2), 250);
    }
}

/** 둥근 덩어리 칠하기 (빛 왼쪽 위) */
function blob(g: Grid, cx: number, cy: number, r: number, ramp: readonly Color[], salt: number, snowy: boolean): void {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = (x + 0.5 - cx) / r;
      const dy = (y + 0.5 - cy) / r;
      const q = dx * dx + dy * dy;
      if (q > 1 + (hash2(x, y, salt) - 0.5) * 0.25) continue;
      const v = clamp01(0.3 + dx * 0.32 + dy * 0.4 + (hash2(x >> 1, y >> 1, salt + 1) - 0.5) * 0.3);
      if (snowy && dy < -0.15 + (hash2(x, 0, salt) - 0.5) * 0.4) g.set(x, y, dx < 0.2 ? SNOW.hi : SNOW.mid);
      else g.set(x, y, pk(ramp, v, x, y));
    }
}

/** 나무 v: 0~2 둥근 나무(크기 셋) · 3~5 바늘잎나무(크기 셋) · 6·7 야자 */
function treeSprite(v: number, snowy: boolean): Sprite {
  return spr(`tree${v}${snowy ? 1 : 0}`, () => {
    if (v >= 6) {
      // 야자 (바닷가 야자 무인도와 같은 그림)
      let g = palmArt();
      if (v === 7) g = g.mirrored();
      if (snowy) {
        const src = g.px.slice();
        for (let y = 0; y < g.h; y++)
          for (let x = 0; x < g.w; x++) {
            const c = src[y * g.w + x];
            if ((c & 255) < 200) continue;
            const r = (c >>> 24) & 255;
            const gg = (c >>> 16) & 255;
            const bb = (c >>> 8) & 255;
            if (gg > r && gg > bb && (y === 0 || (src[(y - 1) * g.w + x] & 255) < 200)) g.set(x, y, hash2(x, y, 77) < 0.5 ? SNOW.hi : SNOW.mid);
          }
      }
      return { g, ox: Math.round(g.w / 2), oy: g.h - 6 };
    }
    const round = v < 3;
    const s = v % 3;
    if (round) {
      const r = 7 + s * 2;
      const W = r * 2 + 10;
      const H = r * 2 + 12;
      const g = new Grid(W, H);
      const cx = W / 2;
      const cy = r + 2;
      const base = H - 4;
      for (let y = Math.round(cy + r * 0.5); y <= base; y++) {
        g.set(Math.round(cx) - 1, y, TRUNK[0]);
        g.set(Math.round(cx), y, TRUNK[1]);
        g.set(Math.round(cx) + 1, y, TRUNK[2]);
      }
      blob(g, cx, cy, r, LEAF, 21 + v, snowy);
      blob(g, cx - r * 0.55, cy + r * 0.3, r * 0.62, LEAF, 31 + v, snowy);
      blob(g, cx + r * 0.55, cy + r * 0.35, r * 0.6, LEAF, 41 + v, snowy);
      rim(g, 0.42);
      shadowUnder(g, cx + 3, base + 1, r + 2, 2.4);
      return { g, ox: Math.round(cx), oy: base };
    }
    const hgt = 18 + s * 5;
    const half = 6 + s * 1.6;
    const W = Math.ceil(half * 2) + 10;
    const H = hgt + 8;
    const g = new Grid(W, H);
    const cx = W / 2;
    const base = H - 4;
    g.rect(Math.round(cx) - 1, base - 4, 2, 5, TRUNK[2]);
    const tiers = 3 + (s > 0 ? 1 : 0);
    for (let t = 0; t < tiers; t++) {
      const ty0 = base - 3 - (hgt * t) / tiers - 2;
      const th = hgt / tiers + 5;
      const hw = half * (1 - t / (tiers + 0.6));
      for (let k = 0; k < th; k++) {
        const y = Math.round(ty0 - th + k);
        const w = (hw * (k + 1)) / th;
        for (let x = Math.floor(cx - w); x <= Math.ceil(cx + w); x++) {
          const u = (x + 0.5 - cx) / Math.max(1, w);
          const top = k < 2 || (k < 4 && Math.abs(u) > 0.5);
          if (snowy && top) g.set(x, y, u < 0.1 ? SNOW.hi : SNOW.mid);
          else g.set(x, y, pk(PINE, clamp01(0.28 + u * 0.3 + (k / th) * 0.35 + (hash2(x, y, v) - 0.5) * 0.2), x, y));
        }
      }
    }
    rim(g, 0.4);
    shadowUnder(g, cx + 3, base + 1, half + 2, 2.2);
    return { g, ox: Math.round(cx), oy: base };
  });
}

/** 물체 아래 그림자 (오른쪽 아래로 — 투명 칸에만) */
function shadowUnder(g: Grid, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if ((g.get(x, y) & 255) === 0) g.set(x, y, 0x1c2a22, 70);
    }
}

/** 둥지 + (있으면) 앉은 갈매기 */
function nestSprite(gull: boolean, left: boolean, snowy: boolean): Sprite {
  return spr(`nest${gull ? 1 : 0}${left ? 1 : 0}${snowy ? 1 : 0}`, () => {
    const g = new Grid(13, 12);
    const by = 10;
    for (let x = 1; x <= 11; x++) {
      g.set(x, by, x % 3 ? 0x8a6a48 : 0x6e5238);
      if (x > 1 && x < 11) g.set(x, by - 1, x % 2 ? 0xb08a5e : 0x9a7650);
    }
    g.set(3, by - 2, 0xa9865c);
    g.set(9, by - 2, 0xa9865c);
    if (snowy) for (let x = 2; x <= 10; x += 2) g.set(x, by - 1, SNOW.mid);
    if (gull) {
      const s = left ? -1 : 1;
      const W = 0xf8f6f0;
      const S = 0xdfe3e8;
      const Gr = 0xa8b0ba;
      const ox = 6;
      const oy = by - 1;
      const px: [number, number, Color][] = [
        [0, -6, W],
        [1, -6, W],
        [2, -5, 0xf0b840],
        [1, -5, 0x2e3238],
        [0, -5, W],
        [-1, -4, Gr],
        [0, -4, W],
        [1, -4, W],
        [-2, -3, 0x3a3e46],
        [-1, -3, Gr],
        [0, -3, S],
        [1, -3, W],
        [-1, -2, Gr],
        [0, -2, S],
        [1, -2, W],
      ];
      for (const [dx, dy, c] of px) g.set(ox + dx * s, oy + dy, c);
    } else {
      g.set(5, by - 1, 0xeee6d6);
      g.set(7, by - 1, 0xe6dccb);
    }
    rim(g, 0.5);
    return { g, ox: 6, oy: by };
  });
}

/** 바위 하나 (물가 — 아래 흰 물 닿는 줄) */
function rockSprite(r: number, ramp: readonly Color[], snowy: boolean, salt: number): Sprite {
  const R = Math.round(r);
  return spr(`rock${R}${snowy ? 1 : 0}${salt % 4}${ramp[0]}`, () => {
    const W = R * 2 + 6;
    const H = Math.round(R * 1.6) + 6;
    const g = new Grid(W, H);
    const cx = W / 2;
    const cy = H - 4 - R * 0.6;
    const ry = R * 0.8;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry * 0.7); y++)
      for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
        const dx = (x + 0.5 - cx) / R;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy > 1 + (hash2(x, y, salt) - 0.5) * 0.3) continue;
        const v = clamp01(0.35 + dx * 0.3 + dy * 0.4 + (hash2(x >> 1, y >> 1, salt) - 0.5) * 0.25);
        g.set(x, y, snowy && dy < -0.3 ? (dx < 0.2 ? SNOW.hi : SNOW.mid) : pk(ramp, 0.3 + v * 0.6, x, y));
      }
    rim(g, 0.4);
    const wy = Math.round(cy + ry * 0.7) + 1;
    for (let x = Math.round(cx - R); x <= Math.round(cx + R); x++) if (hash2(x, wy, salt) < 0.8) g.set(x, wy, snowy ? ICE.hi : FOAM, 225);
    return { g, ox: Math.round(cx), oy: wy };
  });
}

/** 3/4 상자 (앞 왼쪽 아래 x·y, 너비 w, 깊이 d, 높이 h) — 윗면은 밝게, 앞면은 돌 쌓은 줄. top이 false면 윗면 없음 */
function box3(g: Grid, x: number, y: number, w: number, d: number, h: (i: number) => number, front: readonly Color[], topC: readonly Color[], snowy: boolean, salt: number): void {
  for (let i = 0; i < w; i++) {
    const hh = Math.max(0, Math.round(h(i)));
    const px = x + i;
    // 윗면
    for (let k = 0; k < d; k++) {
      const py = y - hh - k;
      const c = snowy ? (k === d - 1 ? SNOW.shade : hash2(px, py, salt) < 0.85 ? SNOW.hi : SNOW.mid) : pk(topC, clamp01(0.15 + (k / d) * 0.25 + (hash2(px >> 1, py, salt) - 0.5) * 0.3), px, py);
      g.set(px, py, c);
    }
    // 앞면 (돌 쌓은 줄 — 4px 줄마다 어긋난 이음매)
    for (let k = 0; k < hh; k++) {
      const py = y - k;
      const row = Math.floor(k / 4);
      const joint = k % 4 === 0 || (px + row * 3) % 7 === 0;
      const v = clamp01(0.35 + (i / w) * 0.15 + (joint ? 0.3 : 0) + (k < 2 ? 0.15 : 0) + (hash2(px, row, salt) - 0.5) * 0.2);
      g.set(px, py, pk(front, v, px, py));
    }
    // 무너진 위쪽 끝 이끼
    if (!snowy && hh > 3 && hash2(px, hh, salt + 3) < 0.25) g.set(px, y - hh - d + 1, MOSS[1]);
  }
}

/** 오래된 성채 터 (북녘 갈매기 벼랑 곶 위): 무너진 성벽 · 부서진 둥근 망루 · 아치 성문 · 횃불 둘 */
export const FORT_W = 150;
export const FORT_H = 96;
export function fortArt(concept: MapConcept): { g: Grid; ox: number; oy: number; lights: { x: number; y: number; c: Color; k: "torch" | "bulb" }[] } {
  const snowy = concept !== "default";
  const xmas = concept === "christmas";
  const W = FORT_W;
  const H = FORT_H;
  const g = new Grid(W, H);
  const lights: { x: number; y: number; c: Color; k: "torch" | "bulb" }[] = [];
  const S = STONE;
  const T = hexes(["#f6f2ea", "#e8e2d6", "#d6cfc0", "#c2b9a8"]);
  const by = H - 6; // 앞 성벽 발치
  const cx = W / 2;
  // 마당 (풀 + 돌무더기)
  for (let y = by - 46; y < by - 4; y++)
    for (let x = 18; x < W - 18; x++) {
      const c = snowy ? (hash2(x, y, 5) < 0.85 ? SNOW.mid : SNOW.lo) : pk(GRASS_DEEP, clamp01(0.2 + (hash2(x >> 1, y >> 1, 6) - 0.5) * 0.5), x, y);
      g.set(x, y, c);
    }
  for (let i = 0; i < 18; i++) {
    const x = 26 + Math.floor(hash2(i, 1, 7) * (W - 52));
    const y = by - 42 + Math.floor(hash2(i, 2, 7) * 34);
    g.set(x, y, S[2]);
    g.set(x + 1, y, S[3]);
    g.set(x, y + 1, S[4]);
  }
  // 뒤 성벽 (높이 14 · 군데군데 무너짐)
  const ruin = (i: number, base: number, salt: number) => base * (vnoise(i, 0, 9, salt) > 0.3 ? 1 : 0.35 + vnoise(i, 0, 4, salt + 1) * 0.4) - (hash2(i, 0, salt) < 0.2 ? 2 : 0);
  box3(g, 16, by - 44, W - 32, 5, (i) => ruin(i, 15, 11), S, T, snowy, 12);
  // 옆 성벽 (깊이 방향 — 왼쪽·오른쪽 띠)
  for (let k = 0; k < 40; k++) {
    const hl = ruin(k, 13, 21);
    const hr = ruin(k + 40, 12, 22);
    box3(g, 16, by - 44 + k, 6, 1, () => hl, S, T, snowy, 13);
    box3(g, W - 22, by - 44 + k, 6, 1, () => hr, S, T, snowy, 14);
  }
  // 뒤 왼쪽 큰 둥근 망루 (부서진 꼭대기)
  const tx = 30;
  const tyb = by - 40;
  const R = 14;
  for (let x = tx - R; x <= tx + R; x++) {
    const u = (x + 0.5 - tx) / R;
    const hgt = 46 - Math.round(Math.max(0, vnoise(x, 0, 3, 31) - 0.45) * 26) - (u > 0.4 ? 8 : 0);
    const bottom = tyb + Math.round(Math.sqrt(Math.max(0, 1 - u * u)) * 5);
    for (let y = bottom - hgt; y <= bottom; y++) {
      const k = bottom - y;
      const row = Math.floor(k / 4);
      const joint = k % 4 === 0 || (x + row * 3) % 6 === 0;
      g.set(x, y, pk(S, clamp01(0.3 + u * 0.32 + (joint ? 0.28 : 0) + (hash2(x, row, 32) - 0.5) * 0.15), x, y));
    }
    // 꼭대기 테두리 (부서진 윗면)
    const topY = bottom - hgt;
    g.set(x, topY, snowy ? SNOW.hi : T[1]);
    g.set(x, topY - 1, snowy ? SNOW.mid : T[2]);
  }
  // 화살 구멍
  g.rect(tx - 3, tyb - 26, 2, 5, 0x2e2a26);
  g.rect(tx + 5, tyb - 18, 2, 5, 0x2e2a26);
  // 오른쪽 뒤 작은 망루 그루터기
  box3(g, W - 40, by - 40, 18, 10, (i) => 22 - (hash2(i, 9, 41) < 0.3 ? 5 : 0), S, T, snowy, 42);
  // 마당 가운데 깃대 (찢어진 옛 깃발)
  const fx = cx + 22;
  const fyb = by - 22;
  for (let k = 0; k < 30; k++) g.set(fx, fyb - k, 0x6a5240);
  for (let k = 0; k < 8; k++) for (let j = 0; j < 12 - k; j++) if (hash2(j, k, 51) < 0.85) g.set(fx + 1 + j, fyb - 29 + k, xmas ? (k < 4 ? 0xd84a40 : 0x3e8a4c) : k < 4 ? 0x5a78a8 : 0x46628e);
  if (xmas) {
    // 마당 크리스마스 나무
    const tr = treeSprite(5, true);
    over(g, tr.g, Math.round(cx - 18 - tr.ox), Math.round(by - 12 - tr.oy));
    for (let i = 0; i < 9; i++) {
      const lx = Math.round(cx - 18 + (hash2(i, 1, 61) - 0.5) * 12);
      const ly = Math.round(by - 14 - hash2(i, 2, 61) * 22);
      const c = BULB_COLORS[i % BULB_COLORS.length];
      g.set(lx, ly, c);
      lights.push({ x: lx, y: ly, c, k: "bulb" });
    }
    g.set(Math.round(cx - 18), Math.round(by - 12 - tr.oy + 1), 0xffe27a);
  }
  // 앞 성벽 (높이 18 · 가운데 아치 성문)
  const gate = (i: number) => Math.abs(i + 16 - cx) < 9;
  for (let i = 0; i < W - 32; i++) {
    const px = 16 + i;
    const hh = gate(i) ? 22 : ruin(i, 18, 71);
    box3(g, px, by, 1, 6, () => hh, S, T, snowy, 72);
    if (gate(i)) {
      const u = (px + 0.5 - cx) / 7;
      const archTop = Math.round(14 * Math.sqrt(Math.max(0, 1 - u * u)));
      if (Math.abs(u) < 1) for (let k = 0; k < archTop; k++) g.set(px, by - k, k > archTop - 2 ? 0x4a3e34 : 0x22201e);
    }
  }
  // 성문 위 쐐기돌 · 횃불 둘
  g.rect(Math.round(cx) - 1, by - 16, 3, 2, T[0]);
  for (const sx of [-11, 10]) {
    const x = Math.round(cx + sx);
    g.rect(x, by - 12, 1, 5, 0x4a3a2a);
    g.set(x, by - 13, 0xffd070);
    g.set(x, by - 14, 0xff9a40);
    lights.push({ x, y: by - 13, c: 0xffb050, k: "torch" });
  }
  if (xmas) {
    // 성문에 화환 · 앞 성벽 위 전구 줄
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      g.set(Math.round(cx + Math.cos(ang) * 3.5), Math.round(by - 20 + Math.sin(ang) * 3), a % 4 === 0 ? 0xd84a40 : 0x3e8a4c);
    }
    for (let i = 0; i < 14; i++) {
      const x = 22 + Math.round((i / 13) * (W - 44));
      const y = by - Math.round(ruin(x - 16, 18, 71)) - 7 + (i % 2);
      const c = BULB_COLORS[i % BULB_COLORS.length];
      g.set(x, y, c);
      lights.push({ x, y, c, k: "bulb" });
    }
  }
  // 앞 성벽 앞 무너진 돌 더미
  for (let i = 0; i < 10; i++) {
    const x = 20 + Math.floor(hash2(i, 3, 81) * (W - 40));
    if (Math.abs(x - cx) < 12) continue;
    const y = by + 1 + Math.floor(hash2(i, 4, 81) * 3);
    g.set(x, y, S[3]);
    g.set(x + 1, y, S[4]);
    g.set(x, y - 1, snowy ? SNOW.mid : S[2]);
  }
  rim(g, 0.42);
  return { g, ox: Math.round(cx), oy: by, lights };
}

/** 큰 등대 (등대곶 곶 끝): 돌 받침 · 빨강·하양 줄 탑 · 전망대 · 등불 방 · 등대지기 집 */
export const LIGHT_W = 96;
export const LIGHT_H = 150;
export function bigLighthouseArt(concept: MapConcept): { g: Grid; ox: number; oy: number; lamp: { x: number; y: number }; lights: { x: number; y: number; c: Color; k: "window" | "bulb" }[] } {
  const snowy = concept !== "default";
  const xmas = concept === "christmas";
  const W = LIGHT_W;
  const H = LIGHT_H;
  const g = new Grid(W, H);
  const lights: { x: number; y: number; c: Color; k: "window" | "bulb" }[] = [];
  const by = H - 6;
  const tx = 34;
  // 돌 받침 (둥근 단)
  box3(g, tx - 17, by, 34, 10, () => 6, STONE, STONE, snowy, 3);
  // 등대지기 집 (오른쪽)
  const hx = tx + 18;
  box3(g, hx, by - 2, 34, 16, () => 14, RAMP.wall, RAMP.wall, false, 5);
  // 지붕 (붉은 기와 — 앞 비탈)
  for (let k = 0; k < 11; k++)
    for (let x = hx - 2; x < hx + 36; x++) {
      const y = by - 16 - k - 2;
      const c = snowy ? (k > 7 ? SNOW.hi : k > 3 ? SNOW.mid : SNOW.lo) : k === 0 ? 0xa04a3e : pk(RAMP.roofC, 0.2 + (k % 3) * 0.25, x, y);
      if (x - hx + 2 > 2 + k * 0.2 || x < hx + 36) g.set(x, y, c);
    }
  for (let k = 0; k < 6; k++) for (let x = hx + 26; x < hx + 30; x++) g.set(x, by - 30 - k, 0xb8735a); // 굴뚝
  // 창 둘 · 문
  for (const wx of [hx + 4, hx + 22]) {
    g.rect(wx, by - 11, 5, 5, 0x8ec8e0);
    g.set(wx, by - 11, 0xd8f0f8);
    lights.push({ x: wx + 2, y: by - 9, c: 0xffd890, k: "window" });
  }
  g.rect(hx + 13, by - 10, 5, 8, 0x8a6a4a);
  g.set(hx + 17, by - 6, 0xf2c64a);
  // 탑
  const TH = 104;
  const foot = by - 6;
  for (let k = 0; k <= TH; k++) {
    const y = foot - k;
    const half = 10 - (k / TH) * 3.5;
    const band = Math.floor(k / 16) % 2 === 1;
    for (let x = Math.floor(tx - half); x <= Math.ceil(tx + half); x++) {
      const u = (x + 0.5 - tx) / half;
      if (Math.abs(u) > 1) continue;
      const base = band ? 0xe0685a : 0xfaf6ee;
      const c = u < -0.55 ? mix(base, 0xffffff, 0.35) : u > 0.4 ? mix(base, 0x4a3a4a, 0.2 + (u - 0.4) * 0.35) : base;
      g.set(x, y, c);
    }
  }
  for (const wy of [30, 58, 84]) g.rect(tx - 1, foot - wy, 3, 4, 0x5a7a98);
  g.rect(tx - 3, foot - 8, 6, 8, 0x6a5040);
  g.set(tx + 1, foot - 4, 0xf2c64a);
  // 전망대 · 등불 방 · 돔
  const gy = foot - TH;
  g.hline(tx - 10, tx + 10, gy, 0x3a4652);
  g.hline(tx - 10, tx + 10, gy - 1, 0x56626e);
  for (let x = tx - 10; x <= tx + 10; x += 2) g.set(x, gy - 2, 0x3a4652);
  g.hline(tx - 10, tx + 10, gy - 3, 0x3a4652);
  g.rect(tx - 5, gy - 13, 11, 10, 0xfff1b8);
  g.rect(tx - 3, gy - 12, 6, 7, 0xffffff);
  g.vline(tx - 5, gy - 13, gy - 4, 0x3a4652);
  g.vline(tx + 5, gy - 13, gy - 4, 0x3a4652);
  g.vline(tx, gy - 13, gy - 4, 0xe8c870);
  for (let k = 0; k < 5; k++) g.hline(tx - 6 + k, tx + 6 - k, gy - 14 - k, snowy && k > 1 ? SNOW.hi : k === 0 ? 0xa84a40 : 0xc85a4e);
  g.vline(tx, gy - 21, gy - 19, 0x3a4652);
  if (snowy) for (let x = tx - 10; x <= tx + 10; x++) g.set(x, gy - 4, SNOW.hi);
  if (xmas) {
    // 집 처마 전구 줄 · 탑을 감는 전구
    for (let i = 0; i < 12; i++) {
      const x = hx + 1 + i * 3;
      const y = by - 17 + (i % 2);
      const c = BULB_COLORS[i % BULB_COLORS.length];
      g.set(x, y, c);
      lights.push({ x, y, c, k: "bulb" });
    }
    for (let i = 0; i < 14; i++) {
      const k = 10 + i * 6.5;
      const half = 10 - (k / TH) * 3.5;
      const x = Math.round(tx + Math.sin(i * 1.3) * (half - 1));
      const y = Math.round(foot - k);
      const c = BULB_COLORS[(i + 2) % BULB_COLORS.length];
      g.set(x, y, c);
      lights.push({ x, y, c, k: "bulb" });
    }
  }
  rim(g, 0.42);
  return { g, ox: tx + 6, oy: by, lamp: { x: tx, y: gy - 8 }, lights };
}

/** 옛 봉수대 (모래곶 섬 언덕): 돌로 쌓은 둥근 단 위 연기 구멍 다섯 — 밤엔 하나에 불 */
export const BEACON_W = 88;
export const BEACON_H = 60;
export function beaconArt(concept: MapConcept): { g: Grid; ox: number; oy: number; lights: { x: number; y: number; c: Color; k: "fire" | "bulb" }[] } {
  const snowy = concept !== "default";
  const xmas = concept === "christmas";
  const W = BEACON_W;
  const H = BEACON_H;
  const g = new Grid(W, H);
  const lights: { x: number; y: number; c: Color; k: "fire" | "bulb" }[] = [];
  const by = H - 4;
  // 아래 단 · 위 단
  box3(g, 6, by, W - 12, 18, (i) => 8 - (hash2(i, 0, 3) < 0.15 ? 2 : 0), STONE, STONE, snowy, 4);
  box3(g, 14, by - 6, W - 28, 10, () => 9, STONE, STONE, snowy, 6);
  // 연기 구멍 다섯 (둥근 굴뚝)
  const xs = [0, 1, 2, 3, 4].map((i) => Math.round(20 + i * ((W - 40) / 4)));
  for (const [i, x] of xs.entries()) {
    const y0 = by - 20;
    for (let k = 0; k < 9; k++)
      for (let j = -3; j <= 3; j++) {
        const u = j / 3;
        g.set(x + j, y0 - k, pk(STONE, clamp01(0.25 + u * 0.35 + (k % 3 === 0 ? 0.2 : 0)), x + j, y0 - k));
      }
    g.hline(x - 2, x + 2, y0 - 9, 0x2a2622);
    g.hline(x - 3, x + 3, y0 - 10, snowy ? SNOW.hi : STONE[1]);
    if (i === 2) lights.push({ x, y: y0 - 11, c: 0xffa040, k: "fire" });
  }
  // 돌계단
  for (let k = 0; k < 4; k++) g.hline(W / 2 - 5, W / 2 + 5, by - k * 2, k % 2 ? STONE[2] : STONE[1]);
  if (xmas)
    for (let i = 0; i < 12; i++) {
      const x = 10 + Math.round((i / 11) * (W - 20));
      const y = by - 9 + (i % 2);
      const c = BULB_COLORS[i % BULB_COLORS.length];
      g.set(x, y, c);
      lights.push({ x, y, c, k: "bulb" });
    }
  rim(g, 0.42);
  return { g, ox: Math.round(W / 2), oy: by, lights };
}

type FeatSprite = Sprite & { lights: { x: number; y: number; c: Color; k: LandLight["k"] }[]; lamp?: { x: number; y: number } };
const feats = new Map<string, FeatSprite>();
function featSprite(k: LandFeatKind, concept: MapConcept): FeatSprite {
  const key = `${k}${concept}`;
  let f = feats.get(key);
  if (!f) {
    f = k === "fort" ? fortArt(concept) : k === "light" ? bigLighthouseArt(concept) : beaconArt(concept);
    feats.set(key, f);
  }
  return f;
}

/** 반투명까지 섞어 겹쳐 그리기 */
function over(g: Grid, src: Grid, ox: number, oy: number): void {
  for (let y = 0; y < src.h; y++) {
    const ty = y + oy;
    if (ty < 0 || ty >= g.h) continue;
    for (let x = 0; x < src.w; x++) {
      const v = src.px[y * src.w + x];
      const a = v & 255;
      if (!a) continue;
      const tx = x + ox;
      if (tx < 0 || tx >= g.w) continue;
      const d = g.px[ty * g.w + tx];
      if (a >= 250 || (d & 255) === 0) {
        g.px[ty * g.w + tx] = v;
        continue;
      }
      g.px[ty * g.w + tx] = ((mix(d >>> 8, v >>> 8, a / 255) << 8) | Math.max(d & 255, a)) >>> 0;
    }
  }
}

// ── 조각 굽기 ──

/** 땅마다 그림이 닿는 조각 목록 (화면 조각 칸 cx·cy — 비어 있는 조각은 뺌) */
const chunkLists = new Map<OpenSeaLandId, [number, number][]>();
export function landChunkList(id: OpenSeaLandId): readonly [number, number][] {
  let list = chunkLists.get(id);
  if (list) return list;
  const l = landOf(id);
  const F = fieldOf(id);
  const C = LAND_CHUNK;
  list = [];
  const x0 = Math.max(OPEN_SEA.x0, l.box.x - 60);
  const x1 = Math.min(OPEN_SEA.x0 + OPEN_SEA.w, l.box.x + l.box.w + 60);
  const y0 = Math.max(OPEN_SEA.y0, l.box.y - 70);
  const y1 = Math.min(OPEN_SEA.y0 + OPEN_SEA.h, l.box.y + l.box.h + 60);
  for (let cy = Math.floor(y0 / C); cy * C < y1; cy++)
    for (let cx = Math.floor(x0 / C); cx * C < x1; cx++) {
      // 조각에 그려질 땅 점 범위 (아래로 lift, 둘레는 물가 둘레 + 나무)
      let near = false;
      for (let y = cy * C - 50; y <= cy * C + C + l.lift + 10 && !near; y += 8)
        for (let x = cx * C - 40; x <= cx * C + C + 20 && !near; x += 8) if (sdf(F, x, y) > -44) near = true;
      if (near) list.push([cx, cy]);
    }
  chunkLists.set(id, list);
  return list;
}

/**
 * 조각 하나 굽기 (월드 화면 칸 cx·cy × LAND_CHUNK). 빈 조각이면 null.
 * 땅 점을 남쪽(가까운 쪽)부터 북쪽으로 훑으며 화면 줄을 채워요 (가까운 땅이 먼 땅을 가림).
 */
export function landChunkArt(id: OpenSeaLandId, cx: number, cy: number, concept: MapConcept = "default"): Grid | null {
  const R = ready(id);
  const P = propsOf(id);
  const snowy = concept !== "default";
  const C = LAND_CHUNK;
  const sx0 = cx * C;
  const sy0 = cy * C;
  const lift = R.l.lift;
  // 땅 점 칸: 그림자는 왼쪽 위 36px까지 보고, 아래로 lift까지 (높은 땅이 위로 올라와 그려짐)
  const GX0 = sx0 - 36;
  const GY0 = sy0 - 24;
  const gw = C + 38;
  const gh = C + lift + 28;
  const E = new Int16Array(gw * gh);
  const M = new Uint8Array(gw * gh);
  const D = new Float32Array(gw * gh);
  const Bf = new Float32Array(gw * gh);
  let any = false;
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      evalRaw(R, GX0 + i, GY0 + j, true);
      const k = j * gw + i;
      E[k] = _e;
      M[k] = _m;
      D[k] = _d;
      Bf[k] = _b;
      if (_d > -44) any = true;
    }
  if (!any) return null;
  const at = (x: number, y: number) => (y - GY0) * gw + (x - GX0);
  // 위 3줄 · 아래 2줄은 테두리·물거품 판정용 (이웃 조각과 이음매가 맞게 — 잘라 냄)
  const PADT = 3;
  const RH = C + PADT + 2;
  const g = new Grid(C, RH);
  const oy = sy0 - PADT;
  const cliffRamp = R.st.cliff;
  const ramp = cliffRamp;
  /** 칸마다 어떤 땅 점이 칠했는지 (테두리·둥지 자리) — -1 = 물 */
  const owner = new Int32Array(C * RH).fill(-1);
  const isWall = new Uint8Array(C * RH);
  for (let i = 0; i < C; i++) {
    const x = sx0 + i;
    let top = oy + RH;
    for (let gy = GY0 + gh - 3; gy >= oy; gy--) {
      const k = at(x, gy);
      const e = E[k];
      const m = M[k];
      if (m === M_WATER) {
        if (gy < top) {
          if (gy >= oy) waterPx(g, i, gy - oy, x, gy, k);
          top = gy;
        }
        continue;
      }
      const s = gy - e;
      if (s >= top) continue;
      // 높이가 한두 칸씩 오르는 비탈은 윗면 색으로 (등고선 줄이 생기지 않게), 세 칸 넘게 뛰면 절벽 면
      const span = top - s;
      for (let py = top - 1; py >= s; py--) {
        if (py < oy) break;
        const row = py - oy;
        owner[row * C + i] = k;
        if (py === s || span <= 2) surfacePx(g, i, row, x, gy, k, span > 2);
        else {
          wallPx(g, i, row, x, gy, k, e - (py - s), e);
          isWall[row * C + i] = 1;
        }
      }
      top = s;
      if (top < oy) break;
    }
  }

  function waterPx(gr: Grid, i: number, row: number, x: number, gy: number, k: number): void {
    const d = D[k];
    if (d < -40) return;
    const b = Bf[k];
    let col = 0;
    let a = 0;
    // 얕은 물: 물빛 위에 옅은 흰 옥빛을 얹음 (때마다 물빛이 달라도 어울리게 — 해변 쪽은 넓고 밝게, 절벽 쪽은 좁고 옅게)
    const halo = 20 + b * 20;
    if (d > -halo) {
      const q = -d / halo;
      if (!(q > 0.6 && (q - 0.6) / 0.4 > bayer(x, gy))) {
        col = snowy ? 0xe4f0f6 : mix(0xc4ecf0, 0xe6fff6, b);
        a = Math.round((1 - q) * (60 + b * 70) + 18);
      }
    }
    // 그림자 (왼쪽 위 높은 땅)
    let shade = 0;
    for (let t = 4; t <= 32; t += 4) {
      const kk = at(x - t, gy - Math.round(t * 0.5));
      if (E[kk] > t * 0.8) {
        shade = Math.max(shade, 1 - t / 40);
      }
    }
    if (shade > 0 && shade * 0.9 > bayer(x, gy) * 0.5) {
      col = a ? mix(col, 0x10283c, 0.45 * shade) : 0x10283c;
      a = Math.max(a, Math.round(70 * shade + (a ? 30 : 0)));
    }
    // 물거품
    const n = vnoise(x, gy, 4, 7);
    const cliffy = b < 0.4;
    if (snowy && d > -4.5 && n > 0.25) {
      col = hash2(x, gy, 3) < 0.6 ? ICE.hi : ICE.mid;
      a = 235;
    } else if (d > -1.6 - n * 1.6) {
      col = FOAM;
      a = 240;
    } else if (cliffy && d > -7 && n > 0.55) {
      col = FOAM;
      a = 205;
    } else if (cliffy && d > -12 && hash2(x, gy, 9) < 0.07) {
      col = FOAM;
      a = 160;
    } else if (!cliffy) {
      // 해변 잔물결 줄 (물가와 나란히 두 줄)
      const w1 = Math.abs(d + 7 + Math.sin(x / 19) * 1.5);
      const w2 = Math.abs(d + 15 + Math.sin(x / 27 + 1) * 2);
      if (w1 < 0.7 && hash2(x >> 1, 1, 5) < 0.8) {
        col = FOAM;
        a = 190;
      } else if (w2 < 0.6 && hash2(x >> 2, 2, 5) < 0.6) {
        col = FOAM;
        a = 120;
      }
    }
    // 폭포 아래 물보라 웅덩이
    for (const f of R.falls) {
      const q = Math.hypot((x - f.x) / (f.w + 6), (gy - f.y - 3) / 6);
      if (q < 1 && hash2(x, gy, 13) < 1 - q * 0.6) {
        col = FOAM;
        a = 230;
      }
    }
    if (a) gr.px[row * C + i] = rgba(col, a);
  }

  function surfacePx(gr: Grid, i: number, row: number, x: number, gy: number, k: number, lip: boolean): void {
    const m = M[k];
    const e = E[k];
    const ex = Math.max(-3, Math.min(3, (E[k + 2] - E[k - 2]) / 2));
    const ey = Math.max(-3, Math.min(3, (E[k + 2 * gw] - E[k - 2 * gw]) / 2));
    const n = vnoise(x, gy, 6, 3) - 0.5;
    const light = clamp01(0.42 - 0.08 * ex - 0.04 * ey + n * 0.4);
    let c: Color;
    const rd = R.rivers.length ? riverDist(R, x, gy) : 9;
    if (rd < 0 && m !== M_SHELF) {
      // 강 (가운데 밝게)
      c = snowy ? (rd < -1.5 ? ICE.hi : ICE.mid) : rd < -1.6 ? 0x9fe0f0 : rd < -0.8 ? 0x6cc0e0 : 0x4a98c4;
    } else if (rd < 1.2 && m !== M_SHELF) {
      c = snowy ? SNOW.shade : 0x5e8a52; // 강둑
    } else if (m === M_SHELF) {
      c = snowy && hash2(x, gy, 4) < 0.4 ? SNOW.mid : pk(WET_ROCK, clamp01(0.3 + n * 0.8), x, gy);
      if (!snowy && hash2(x, gy, 5) < 0.18) c = ALGAE;
    } else if (m === M_TERRACE) {
      if (snowy) c = hash2(x, gy, 6) < 0.75 ? SNOW.mid : pk(ramp, 0.5, x, gy);
      else c = hash2(x >> 1, gy, 6) < 0.6 ? pk(MOSS, clamp01(light * 0.8 + 0.2), x, gy) : pk(ramp, clamp01(0.25 + light * 0.4), x, gy);
    } else if (m === M_SAND) {
      const dA = D[k];
      if (snowy) c = mix(dA < 8 ? WET[1] : SAND[2], SNOW.mid, dA < 6 ? 0.25 : 0.65);
      else c = dA < 7 ? pk(WET, clamp01(0.2 + (7 - dA) / 10), x, gy) : pk(SAND, clamp01(0.15 + light * 0.6), x, gy);
      // 조개·불가사리·물에 밀려온 나무
      const h = hash2(x, gy, 41);
      if (!snowy && dA > 9 && h < 0.004) c = 0xf08a6a;
      else if (dA > 9 && h < 0.012) c = 0xfff8ee;
      else if (dA > 12 && hash2(x >> 3, gy >> 1, 43) < 0.03 && hash2(x, gy, 44) < 0.8) c = 0xa07a56;
    } else if (m === M_DUNE) {
      // 사구: 아래는 모래, 위로 갈수록 풀 무더기 (잡음 덩어리)
      const t = clamp01((e - 3.6) / 6.4) + (vnoise(x, gy, 5, 9) - 0.5) * 0.8 + (hash2(x, gy, 19) - 0.5) * 0.12;
      c = t > 0.5 ? (snowy ? SNOW.mid : pk(GRASS, clamp01(0.35 + light * 0.5), x, gy)) : snowy ? SNOW.lo : pk(SAND, clamp01(0.25 + light * 0.5), x, gy);
    } else if (m === M_PAD) {
      // 밟아 다진 풀밭 (흙 · 풀 섞임)
      const dirt = vnoise(x, gy, 4, 63) + (hash2(x, gy, 64) - 0.5) * 0.3 > 0.45;
      c = snowy ? (hash2(x, gy, 7) < 0.8 ? SNOW.hi : SNOW.mid) : dirt ? pk(PAD_DIRT, clamp01(0.3 + n), x, gy) : pk(GRASS_DEEP, clamp01(0.2 + n), x, gy);
    } else {
      // 윗면 풀밭 (숲 둘레는 짙게 · 들꽃)
      const fm = vnoise(x, gy, 190, R.st.salt + 9) + (bayer(x, gy) - 0.5) * 0.05 + (vnoise(x, gy, 7, 5) - 0.5) * 0.04;
      const deep = fm > R.st.forest - 0.06;
      if (snowy) c = light < 0.35 ? SNOW.hi : light < 0.6 ? SNOW.mid : light < 0.8 ? SNOW.lo : SNOW.shade;
      else {
        c = pk(deep ? GRASS_DEEP : GRASS, clamp01(light * 0.9 + (e / lift) * -0.1), x, gy);
        const h = hash2(x, gy, 51);
        if (!deep && h < 0.006) c = 0xfff4c0;
        else if (!deep && h < 0.009) c = 0xf4b0c8;
        else if (!deep && h < 0.011) c = 0xffffff;
      }
    }
    if (lip && m !== M_SAND) c = snowy ? SNOW.hi : mix(c, 0xfff6d8, 0.35);
    gr.px[row * C + i] = rgba(c);
  }

  function wallPx(gr: Grid, i: number, row: number, x: number, gy: number, k: number, h: number, e: number): void {
    // 바깥을 보는 쪽 (해안선 거리의 기울기 반대)
    const nx = -(D[k + 2] - D[k - 2]) - (D[k + 2 + gw] - D[k - 2 + gw]);
    const ny = -(D[k + 2 * gw] - D[k - 2 * gw]);
    const nl = Math.hypot(nx, ny) || 1;
    const fx = nx / nl;
    const band = Math.floor((h + 3 * vnoise(x, 0, 26, R.st.salt)) / 6);
    const hb = (h + 3 * vnoise(x, 0, 26, R.st.salt)) % 6;
    let v = 0.3 + 0.22 * fx + (1 - h / Math.max(1, e)) * 0.22 + (band % 2) * 0.07;
    if (hb > 5) v -= 0.16; // 층 위 끝 (밝은 턱)
    else if (hb < 1) v += 0.14; // 층 아래 그늘 줄
    const crack = hash2(x >> 1, band, R.st.salt + 7) < 0.1 && hash2(x, band, 3) < 0.7;
    if (crack) v += 0.22;
    v += (hash2(x, Math.floor(h), R.st.salt + 8) - 0.5) * 0.12;
    let c = pk(ramp, clamp01(v), x, gy - h);
    const mm = M[k];
    if (mm === M_SAND || mm === M_DUNE || Bf[k] > 0.45) {
      // 모래 둔덕 · 흙 비탈 (해변 둘레는 바위가 아니라 흙·모래)
      const bank = mm === M_SAND ? hexes(["#e9cfab", "#dcc29b", "#c9ad85", "#b39670"]) : hexes(["#c9b08a", "#b09872", "#97805e", "#7e6a4e"]);
      c = snowy && h > e - 2 ? SNOW.mid : pk(bank, clamp01(0.2 + fx * 0.2 + (1 - h / Math.max(1, e)) * 0.4), x, gy - h);
      gr.px[row * C + i] = rgba(c);
      return;
    }
    if (h <= 2) c = h <= 1 ? 0x3c4642 : ALGAE;
    else if (snowy && hb > 5 && hash2(x, band, 9) < 0.75) c = hash2(x, h, 2) < 0.5 ? SNOW.mid : SNOW.lo;
    else if (!snowy && hb > 5 && hash2(x, band, 11) < 0.12) c = MOSS[2];
    // 폭포
    for (const f of R.falls)
      if (Math.abs(x - f.x) <= f.w / 2 && Math.abs(gy - f.y) < 50) {
        const u = (x - f.x) / (f.w / 2);
        if (snowy) c = Math.abs(u) > 0.7 ? ICE.lo : hash2(x, Math.floor(h / 3), 17) < 0.5 ? ICE.hi : ICE.mid;
        else c = (Math.floor(h + x * 3) % 5 === 0 ? 0xffffff : Math.abs(u) > 0.7 ? 0x8fd0ea : hash2(x, Math.floor(h / 2), 17) < 0.55 ? 0xe8f8ff : 0xbfe6f6);
      }
    // 동굴 입구
    for (const cv of R.caves)
      if (Math.abs(x - cv.x) < cv.w / 2 + 2 && Math.abs(gy - cv.y) < 40) {
        const u = (x - cv.x) / (cv.w / 2);
        const ah = cv.h * Math.sqrt(Math.max(0, 1 - u * u));
        if (h < ah - 1) c = h < 2 ? 0x1a2a3a : h > ah - 4 ? 0x2a2624 : 0x161618;
        else if (h < ah + 1 && Math.abs(u) <= 1) c = pk(ramp, 0.85, x, gy);
      }
    gr.px[row * C + i] = rgba(c);
  }

  // 윗면 끝 (북쪽을 보는 물가 — 절벽 면은 안 보이지만): 짙은 테두리 + 바위 띠 두 줄, 그 위 물에 흰 물거품
  const rimSrc = g.px.slice();
  for (let row = 1; row < RH; row++)
    for (let i = 0; i < C; i++) {
      const k = owner[row * C + i];
      if (k < 0 || isWall[row * C + i]) continue;
      if (owner[(row - 1) * C + i] >= 0) continue;
      const x = sx0 + i;
      const sand = M[k] === M_SAND || M[k] === M_DUNE;
      const c = rimSrc[row * C + i] >>> 8;
      g.px[row * C + i] = rgba(mix(mix(c, 0, 0.42), 0x2a3a30, 0.2));
      if (!sand && E[k] > 8)
        for (let r = 1; r <= 2; r++) {
          const rr = row + r;
          if (rr >= RH || owner[rr * C + i] < 0 || isWall[rr * C + i]) break;
          const py = oy + rr;
          g.px[rr * C + i] = rgba(snowy && r === 1 ? SNOW.lo : pk(ramp, 0.45 + r * 0.12 + (hash2(x, py, 3) - 0.5) * 0.2, x, py));
        }
      // 물거품 (위 칸 — 물이거나 빈 칸)
      const n = vnoise(x, oy + row, 5, 23);
      for (let r = 1; r <= 3; r++) {
        const rr = row - r;
        if (rr < 0 || owner[rr * C + i] >= 0) break;
        const keep = r === 1 ? n > 0.15 : r === 2 ? n > 0.45 && hash2(x, rr, 4) < 0.7 : n > 0.7 && hash2(x, rr, 5) < 0.4;
        if (!keep) continue;
        g.px[rr * C + i] = rgba(snowy ? ICE.hi : FOAM, r === 1 ? 235 : r === 2 ? 190 : 130);
      }
    }

  // 바위 · 둥지 · 나무 · 랜드마크 (남→북 아님: 땅 점 y 순 — 뒤에 있는 것부터)
  const inChunk = (x: number, y: number, w: number, h: number) => x + w > sx0 - 2 && x < sx0 + C + 2 && y + h > oy - 2 && y < oy + RH + 2;
  type Draw = { y: number; f: () => void };
  const draws: Draw[] = [];
  for (const r of P.rocks) {
    const s = rockSprite(r.r, ramp, snowy, r.x);
    const x = r.x - s.ox;
    const y = r.y - r.e - s.oy + 1;
    if (inChunk(x, y, s.g.w, s.g.h)) draws.push({ y: r.y, f: () => over(g, s.g, x - sx0, y - oy) });
  }
  for (const n of P.nests) {
    const s = nestSprite(n.gull, n.left, snowy);
    const x = n.x - s.ox;
    const y = n.y - n.e - s.oy;
    if (inChunk(x, y, s.g.w, s.g.h)) draws.push({ y: n.y, f: () => over(g, s.g, x - sx0, y - oy) });
  }
  for (const t of P.trees) {
    if (t.y - t.e - 60 > oy + RH + 2 || t.y - t.e + 10 < oy - 2 || t.x + 24 < sx0 || t.x - 24 > sx0 + C) continue;
    const s = treeSprite(t.v, snowy);
    const x = t.x - s.ox;
    const y = t.y - t.e - s.oy;
    if (inChunk(x, y, s.g.w, s.g.h)) draws.push({ y: t.y, f: () => over(g, s.g, x - sx0, y - oy) });
  }
  for (const p of R.pads) {
    const s = featSprite(p.k, concept);
    const x = p.x - s.ox;
    const y = p.y - p.e - s.oy;
    if (inChunk(x, y, s.g.w, s.g.h)) draws.push({ y: p.y, f: () => over(g, s.g, x - sx0, y - oy) });
  }
  draws.sort((a, b) => a.y - b.y);
  for (const d of draws) d.f();
  // 위아래 판정 줄 잘라 냄
  const out = new Grid(C, C);
  out.px.set(g.px.subarray(C * PADT, C * (PADT + C)));
  return out;
}

// ── 움직이는 것 자리 (OpenSeaLands가 씀) ──

export type LandLight = { x: number; y: number; c: Color; k: "torch" | "bulb" | "window" | "fire" | "lamp" };
export type LandFx = {
  /** 폭포 물줄기 (x 가운데, 위 끝 y0 · 아래 끝 y1, 너비) — 겨울엔 얼어서 안 흐름 */
  falls: { x: number; y0: number; y1: number; w: number }[];
  /** 절벽 발치 물보라 (월드 — 남쪽 물가) */
  splash: { x: number; y: number; big: boolean }[];
  /** 갈매기가 맴도는 자리 (둥지 무리 가운데) */
  gulls: { x: number; y: number }[];
  /** 불빛 (월드) */
  lights: LandLight[];
  /** 등대 등불 (있으면) */
  lamp: { x: number; y: number } | null;
};
const fxs = new Map<string, LandFx>();
export function landFx(id: OpenSeaLandId, concept: MapConcept = "default"): LandFx {
  const key = `${id}${concept}`;
  let f = fxs.get(key);
  if (f) return f;
  const R = ready(id);
  const P = propsOf(id);
  const falls = R.falls.map((q) => ({ x: q.x, y0: q.y - q.top, y1: q.y + 1, w: q.w }));
  const splash: LandFx["splash"] = [];
  const p = R.l.pts;
  let acc = 0;
  for (let i = 0; i < p.length; i++) {
    const [ax, ay] = p[i];
    const [bx, by] = p[(i + 1) % p.length];
    const len = Math.hypot(bx - ax, by - ay);
    acc += len;
    if (acc < 46) continue;
    acc = 0;
    // 바깥 방향 (다각형 돌기 방향에 따라 — 바깥 점이 땅 밖인 쪽)
    let nx = (by - ay) / (len || 1);
    let ny = -(bx - ax) / (len || 1);
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    if (sdf(R.F, mx + nx * 6, my + ny * 6) > 0) {
      nx = -nx;
      ny = -ny;
    }
    if (ny < 0.35) continue;
    if (mx < OPEN_SEA.x0 + 20 || mx > OPEN_SEA.x0 + OPEN_SEA.w - 20 || my > OPEN_SEA.y0 + OPEN_SEA.h - 10) continue;
    evalRaw(R, mx, my - 4, false);
    splash.push({ x: Math.round(mx - nx * 3), y: Math.round(my - ny * 3), big: _b < 0.3 && hash2(Math.round(mx), 1, 3) < 0.45 });
  }
  const gulls: { x: number; y: number }[] = [];
  for (const n of P.nests) if (!gulls.some((q) => Math.hypot(q.x - n.x, q.y - n.y) < 160)) gulls.push({ x: n.x, y: n.y - n.e - 30 });
  const lights: LandLight[] = [];
  let lamp: LandFx["lamp"] = null;
  for (const pd of R.pads) {
    const s = featSprite(pd.k, concept);
    const ox = pd.x - s.ox;
    const oy = pd.y - pd.e - s.oy;
    for (const L of s.lights) lights.push({ x: ox + L.x + 0.5, y: oy + L.y + 0.5, c: L.c, k: L.k });
    if (s.lamp) lamp = { x: ox + s.lamp.x + 0.5, y: oy + s.lamp.y };
  }
  f = { falls, splash, gulls, lights, lamp };
  fxs.set(key, f);
  return f;
}

// ── 폭포 물줄기 · 물보라 (움직이는 그림) ──

export const FALL_FRAMES = 4;
/** 폭포 물줄기 겹 (너비 w, 높이 h, 4칸 — 흰 줄이 아래로 흐름) */
export function fallFlowArt(w: number, h: number): Grid {
  const g = new Grid(w * FALL_FRAMES, h);
  for (let f = 0; f < FALL_FRAMES; f++)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const s = (y - f * 3 + x * 5 + 400) % 9;
        if (s < 2 && hash2(x, Math.floor((y - f * 3) / 9), 5) < 0.8) g.set(f * w + x, y, 0xffffff, s === 0 ? 230 : 150);
      }
  return g;
}

export const SPLASH_W = 26;
export const SPLASH_H = 16;
export const SPLASH_FRAMES = 5;
/** 절벽 발치 부서지는 파도 (5칸 — 솟았다 흩어짐) */
export function splashArt(): Grid {
  const W = SPLASH_W;
  const H = SPLASH_H;
  const g = new Grid(W * SPLASH_FRAMES, H);
  for (let f = 0; f < SPLASH_FRAMES; f++) {
    const up = [3, 8, 11, 9, 5][f];
    const spread = [5, 7, 9, 11, 12][f];
    const dens = [0.9, 0.85, 0.7, 0.45, 0.25][f];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = (x + 0.5 - W / 2) / spread;
        const hgt = H - 1 - y;
        const lim = up * (1 - dx * dx);
        if (hgt > lim || Math.abs(dx) > 1) continue;
        if (hash2(x, y, f * 7 + 1) > dens * (1 - hgt / (up + 2) * 0.5)) continue;
        g.set(f * W + x, y, hgt < 2 ? 0xffffff : 0xeaf6fb, hgt < 2 ? 235 : 200);
      }
  }
  return g;
}

/** 전구 색 (크리스마스) — 테스트용 */
export const LAND_BULBS = BULB_COLORS;
