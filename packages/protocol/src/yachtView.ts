// 12/10 요트 위·아래 방향 (운영자 확정): 연안·먼바다 자유 운전 중 움직일 때만 4방향 —
// 위로 가면 뒷모습(뱃머리 위), 아래로 가면 앞모습(뱃머리 아래), 대각선은 가까운 쪽. 멈추면(닻) 0.4초 돌기 3장으로 옆모습. 마리나 물길 출항·귀항·정박은 늘 옆모습.
// 그림·사람·가구·낚시 자리는 모두 옆모습 그림 좌표(고물 왼쪽·뱃머리 오른쪽)로 다니고, 방향은 그리는 자리만 바꾼다:
//  옆모습 그림 좌표 (x, y) = 갑판 위 발 자리 → 배 3D 자리 (길이 lx · 가로 du · 갑판 높이 z) → 보는 각 φ로 돌린 화면 자리.
//  φ = 0 옆모습 · 90 앞모습(뱃머리 아래) · −90 뒷모습(뱃머리 위) · 그 사이는 돌기 그림 (22.5° 마다 — game/sea/yacht/yachtTurnArt가 같은 각으로 구운 그림).
//  배가 서쪽(f −1)을 보면 배를 실제로 180° 돌린 자리 (12/12 — 예전엔 좌우 거울이라 천막·선실이 늘 먼 뱃전에 있었다):
//  화면 x는 좌우 뒤집고, 갑판 가로(du — 배 가운데 줄에서 북·남)도 뒤집는다 = 각 φ로 본 배를 (180 − φ)°로 본 것과 같다.
// 화면 축: X = 지도 x, Y = C·지도 y − 높이 (C = 0.75 — 옆모습의 갑판 깊이 D = C × 배 폭). 굽는 모형(apps/web/scripts/yacht-turn)과 같은 식.
import type { YachtDock, YachtGeom } from "./yachtDeck";

/** 세로 눌림 (모형 vox.py C와 같다) */
export const YACHT_VIEW_C = 0.75;
/** 운전 중 방향: 1 = 뱃머리 아래 (앞모습) · −1 = 뱃머리 위 (뒷모습) · 없음 = 옆모습 */
export type YachtFace = 1 | -1;
export const isYachtFace = (o: unknown): o is YachtFace => o === 1 || o === -1;
/** 돌기 한 장 시간 (ms — 옆 ↔ 앞·뒤 3장 0.4초) · 한 장 각 */
export const YACHT_TURN_STEP_MS = 133;
export const YACHT_TURN_STEP_DEG = 22.5;

/**
 * 배 모양 숫자 (game/sea/yacht/yachtArt GEO와 같다 — D 갑판 깊이 · S 옆구리 · sh 갑판 휨 · ss 휨 시작).
 * nf·nb = 앞모습·뒷모습 그림에서 배 가운데부터 가까운 끝(화면 아래 — 앞모습은 들린 뱃머리, 뒷모습은 고물 발판)까지 px (구운 그림에서 잰 값 — apps/web/scripts/yacht-turn)
 */
const VIEW_GEO: Record<string, { D: number; S: number; sh: number; ss: number; nf: number; nb: number }> = {
  modern1: { D: 30, S: 14, sh: 3, ss: 0.55, nf: 32, nb: 48 },
  modern2: { D: 38, S: 18, sh: 4, ss: 0.55, nf: 42, nb: 63 },
  modern3: { D: 46, S: 22, sh: 5, ss: 0.55, nf: 51, nb: 74 },
  runabout1: { D: 24, S: 10, sh: 4, ss: 0.5, nf: 35, nb: 39 },
  runabout2: { D: 30, S: 12, sh: 5, ss: 0.5, nf: 47, nb: 52 },
  runabout3: { D: 36, S: 14, sh: 6, ss: 0.5, nf: 56, nb: 62 },
  catamaran1: { D: 46, S: 12, sh: 3, ss: 0.62, nf: 36, nb: 42 },
  catamaran2: { D: 58, S: 14, sh: 4, ss: 0.62, nf: 50, nb: 57 },
  catamaran3: { D: 64, S: 16, sh: 4, ss: 0.62, nf: 61, nb: 69 },
  trawler1: { D: 32, S: 17, sh: 8, ss: 0.35, nf: 39, nb: 43 },
  trawler2: { D: 40, S: 21, sh: 10, ss: 0.35, nf: 54, nb: 58 },
  trawler3: { D: 46, S: 22, sh: 12, ss: 0.35, nf: 66, nb: 69 },
  party1: { D: 34, S: 15, sh: 1, ss: 0.62, nf: 32, nb: 43 },
  party2: { D: 42, S: 18, sh: 1, ss: 0.62, nf: 45, nb: 58 },
  party3: { D: 48, S: 19, sh: 1, ss: 0.62, nf: 56, nb: 69 },
  // 12/13 운영자 어업지도단속선 (1단계 한 장 — public/yacht-turn/patrol1.bin에서 잰 끝)
  patrol1: { D: 30, S: 16, sh: 6, ss: 0.5, nf: 30, nb: 44 },
  // 12/16 1인 쪽배 3안 (1단계 한 장씩 — public/yacht-turn/{skiff,lograft,sloop}1.bin에서 잰 끝)
  skiff1: { D: 10, S: 3, sh: 3, ss: 0.6, nf: 13, nb: 16 },
  lograft1: { D: 14, S: 3, sh: 0, ss: 0.62, nf: 12, nb: 14 },
  sloop1: { D: 10, S: 3, sh: 3, ss: 0.55, nf: 13, nb: 16 },
};
const vg = (g: Pick<YachtGeom, "key" | "hb">) => VIEW_GEO[g.key] ?? { D: Math.round(g.hb.h * 0.68), S: g.hb.h - Math.round(g.hb.h * 0.68), sh: 0, ss: 0.6, nf: g.hb.w * 0.3, nb: g.hb.w * 0.4 };

/** 갑판 휨 (고물 0 → 뱃머리 쪽으로 들림 px — 옆모습 lift와 같은 식) */
export function yachtDeckLift(g: Pick<YachtGeom, "key" | "hb">, lx: number): number {
  const v = vg(g);
  const L = g.hb.w;
  const t = Math.max(0, Math.min(L - 1, Math.round(lx))) / (L - 1);
  return t > v.ss ? Math.round(v.sh * ((t - v.ss) / (1 - v.ss)) ** 2) : t < 0.04 ? 1 : 0;
}

/**
 * 12/12 서쪽(뒤집힌 배) 갑판 y: 동쪽 그림 좌표 (ax, ay)를 배 가운데 줄(갑판 휨 포함) 기준으로 뒤집은 y — 화면 그림(game/sea/yacht/yachtArt opts.west ry)과 같은 식.
 * 자기 자신의 역함수 (두 번 하면 그대로)
 */
export function yachtFlipY(g: Pick<YachtGeom, "key" | "hb">, ax: number, ay: number): number {
  const v = vg(g);
  return 2 * g.hb.y + v.D - 1 - 2 * yachtDeckLift(g, ax - g.hb.x) - ay;
}

/** 방향 → 보는 각 (도) */
export const yachtFacePhi = (o: YachtFace | undefined | null): number => (o === 1 ? 90 : o === -1 ? -90 : 0);

/** 배 가운데 (돌리는 축 — 길이 가운데·폭 가운데·물높이, 월드) */
export function yachtViewPivot(d: Pick<YachtDock, "g" | "flip" | "ox" | "oy">): { x: number; y: number } {
  const g = d.g;
  const cx = g.hb.x + g.hb.w / 2;
  return { x: d.flip ? d.ox + (g.w - 1 - cx) : d.ox + cx, y: d.oy + g.hb.y + g.hb.h - (vg(g).D + 1) / 2 };
}

/** 그림 좌표 (갑판 위 발 자리) → 월드, 보는 각 ph (도) */
export function yachtViewToWorld(d: Pick<YachtDock, "g" | "flip" | "ox" | "oy">, ph: number, ax: number, ay: number): { x: number; y: number } {
  const g = d.g;
  const v = vg(g);
  const C = YACHT_VIEW_C;
  const L = g.hb.w;
  const lx = ax - g.hb.x;
  const lift = yachtDeckLift(g, lx);
  const dv = lx - L / 2;
  const f = d.flip ? -1 : 1;
  // 뒤집힌 배(서쪽)는 갑판 가로도 뒤집는다 (실제 180° 회전 — 좌우 거울 × 가로 뒤집기)
  const du = (f * (ay - (g.hb.y + (v.D - 1) / 2) + lift)) / C;
  const r = (ph * Math.PI) / 180;
  const cs = Math.cos(r);
  const sn = Math.sin(r);
  const p = yachtViewPivot(d);
  return { x: p.x + f * (cs * dv - sn * du), y: p.y + C * (sn * dv + cs * du) - (v.S + lift) };
}

/** 월드 → 그림 좌표 (갑판 높이로 본 자리 — 윗층은 발 자리가 아래 갑판 자리라 같다) */
export function yachtViewToArt(d: Pick<YachtDock, "g" | "flip" | "ox" | "oy">, ph: number, wx: number, wy: number): { x: number; y: number } {
  const g = d.g;
  const v = vg(g);
  const C = YACHT_VIEW_C;
  const L = g.hb.w;
  const r = (ph * Math.PI) / 180;
  const cs = Math.cos(r);
  const sn = Math.sin(r);
  const p = yachtViewPivot(d);
  const a = (wx - p.x) * (d.flip ? -1 : 1);
  const solve = (lift: number) => {
    const b = (wy - p.y + v.S + lift) / C;
    const lx = cs * a + sn * b + L / 2;
    const du = (-sn * a + cs * b) * (d.flip ? -1 : 1);
    return { x: g.hb.x + lx, y: g.hb.y + (v.D - 1) / 2 + C * du - lift, lx };
  };
  let lift = 0;
  let q0 = solve(lift);
  for (let i = 0; i < 3; i++) {
    lift = yachtDeckLift(g, q0.lx);
    q0 = solve(lift);
  }
  // 갑판 휨 계단에서 갈팡질팡하면: 자기 자리 휨과 맞는(앞으로 되돌려 가장 가까운) 쪽
  if (yachtDeckLift(g, q0.lx) !== lift) {
    let best = q0;
    let bd = Infinity;
    for (const lf of [lift - 1, lift, lift + 1, yachtDeckLift(g, q0.lx)]) {
      const q = solve(lf);
      const back = yachtViewToWorld(d, ph, q.x, q.y);
      const dd = Math.hypot(back.x - wx, back.y - wy);
      if (dd < bd) {
        bd = dd;
        best = q;
      }
    }
    q0 = best;
  }
  return { x: q0.x, y: q0.y };
}

/** 그림 기준 깊이 (돌린 화면에서 앞뒤 — 지도 y 성분, 커질수록 앞) */
export function yachtViewDepth(g: Pick<YachtGeom, "key" | "hb">, ph: number, ax: number, ay: number, flip = false): number {
  const v = vg(g);
  const lx = ax - g.hb.x;
  const dv = lx - g.hb.w / 2;
  const du = ((flip ? -1 : 1) * (ay - (g.hb.y + (v.D - 1) / 2) + yachtDeckLift(g, lx))) / YACHT_VIEW_C;
  const r = (ph * Math.PI) / 180;
  return Math.sin(r) * dv + Math.cos(r) * du;
}

type Rect = { x: number; y: number; w: number; h: number };
/** 앞·뒷모습 고물 뒤 발판·뱃머리 앞 여유 (모형 VS·VB) */
const STERN_PAD = 8;
const BOW_PAD = 6;

/**
 * 앞·뒷모습 선체 상자 (월드): 폭 = 배 폭(D/C), 높이 = 길이×C + 옆구리. o 1 = 뱃머리 아래 · −1 = 위. wet = 물에 닿는 그림 상자 (고물 발판·뱃머리 난간 여유 포함)
 * 옆모습 선체 상자(hb)처럼 갑판 먼 끝 위(옆구리 높이)부터 물높이 가까운 끝까지.
 */
export function yachtFaceRect(g: Pick<YachtGeom, "key" | "hb">, p: { x: number; y: number }, o: YachtFace, wet = false): Rect {
  const v = vg(g);
  const C = YACHT_VIEW_C;
  const L = g.hb.w;
  const py = p.y - (v.D + 1) / 2;
  const half = v.D / C / 2 + (wet ? 1 : 0);
  const back = (L / 2 + (wet ? STERN_PAD : 0)) * C;
  const fore = (L / 2 + (wet ? BOW_PAD : 0)) * C;
  // 먼 끝(화면 위)은 갑판 높이까지 · 가까운 끝(화면 아래)은 그림이 물에 닿는 끝 (앞모습은 들린 뱃머리라 길이의 반보다 짧다)
  const up = o === 1 ? back : fore;
  const dn = o === 1 ? v.nf : v.nb;
  const y0 = py - up - v.S - (wet ? 1 : 0);
  return { x: p.x - half, y: y0, w: half * 2, h: py + dn + (wet ? 1 : 0) - y0 };
}
