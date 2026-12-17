import type { YachtGeom } from "./yachtDeck";
import { YACHT_FULL_MUL, YACHT_SAIL_SPEED, YACHT_SPEED_MAX, yachtWetRect, type YachtPose } from "./yachtSail";
import { OPEN_SEA, OPEN_SEA_START_N, openSeaOk, openSeaStart } from "./openSea";
import { SEA_FARM_BOAT, SEA_FARM_BRIDGE, SEA_FARM_C, SEA_FARM_LAND, SEA_FARM_RO } from "./seaFarm";

// 12/10 「같은 바다」 (운영자 확정 A안) — 같은 채널 먼바다(와 연안)에 나온 배끼리 만나기 (서버·화면·테스트 공통 순수 함수).
//  - 배끼리 부딪힘: 서버가 판정한다 (실시간 서버 yachts.ts drive). 주인이 보낸 자리가 다른 배 물 닿는 선체(yachtWetRect)에
//    YACHT_BUMP_GAP 안쪽으로 다가오며(다가오는 빠르기 YACHT_BUMP_MIN_V 넘게) 닿으면 두 배를 서로 반대쪽으로 튕긴다.
//    튕기는 거리는 부딪힌 빠르기에 비례(짧게 미끄러지며 감속 0.3~0.6초 — 화면이 같은 끝자리로 미끄러뜨린다), 닻 내린 배는 덜 밀린다.
//    튕긴 자리가 섬·땅·금지 구역·먼바다 끝·다른 배에 걸리면 줄이고, 그래도 안 되면 그 배는 제자리.
//  - 먼바다 시작 자리: 칸마다 자리(openSeaStart)가 있지만, 그 자리에 이미 다른 배가 떠 있으면 비어 있는 다른 자리로 (openSeaStartFree).

type Rect = { x: number; y: number; w: number; h: number };
type V = { x: number; y: number };

/** 닿았다고 보는 틈 (px — 화면은 남의 배를 조금 늦게 봐서 바로 앞에서 멈춘다. 서버는 이 틈 안이면 부딪힘으로 본다) */
export const YACHT_BUMP_GAP = 4;
/** 이보다 느리게 다가오면 튕기지 않고 막기만 (옆으로 스치기·살살 대기) */
export const YACHT_BUMP_MIN_V = 14;
/** 튕겨 나가는 시간 (ms — 빠를수록 길게. 12/10 운영자 「튕겨 나가게」: 0.5~0.8초) */
export const YACHT_BUMP_MS = { min: 500, max: 800 } as const;
/**
 * 두 배가 벌어지는 거리 합 (px — 빠르기 × YACHT_BUMP_K, 이 사이). 12/10 운영자: 전속으로 닻 배를 들이받으면 들이받은 배 약 48px · 닻 배 약 20px
 * (68 × 0.7 · 68 × 0.3 — 움직이는 배끼리는 34px씩)
 */
export const YACHT_BUMP_DIST = { min: 24, max: 68 } as const;
export const YACHT_BUMP_K = 0.62;
/** 닻 내린 배가 밀리는 몫 (움직이는 배끼리는 반반) */
export const YACHT_BUMP_ANCHOR_SHARE = 0.3;

/** 배끼리 부딪힘에 쓰는 몸통 (물에 닿는 선체 그림 상자) */
export const yachtBumpRect = (g: YachtGeom, p: YachtPose): Rect => yachtWetRect(g, p);

const overlapX = (a: Rect, b: Rect) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
const overlapY = (a: Rect, b: Rect) => Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
const touch = (a: Rect, b: Rect, gap = 0) => overlapX(a, b) > -gap && overlapY(a, b) > -gap;
const area = (a: Rect, b: Rect) => Math.max(0, overlapX(a, b)) * Math.max(0, overlapY(a, b));

/** 두 배 몸통이 겹치는지 (gap = 이만큼 떨어져 있어도 닿은 것으로) */
export function yachtBoatsTouch(ga: YachtGeom, pa: YachtPose, gb: YachtGeom, pb: YachtPose, gap = 0): boolean {
  return touch(yachtBumpRect(ga, pa), yachtBumpRect(gb, pb), gap);
}

/** 부딪힌 배 하나 (판정용): g 자리표 · pose 지금 자리 · v 지금 빠르기(px/s) · anc 닻 */
export type YachtBumpBoat = { g: YachtGeom; pose: YachtPose; v?: V; anc?: boolean };
/** 판정 결과: free = 그대로 받기 · block = 받지 않기 (겹침) · bump = 두 배를 튕긴다 (a·b = 끝자리, ms = 미끄러지는 시간, k = 세기 0~1, at = 부딪힌 곳) */
export type YachtBumpResult = { kind: "free" } | { kind: "block" } | { kind: "bump"; a: YachtPose; b: YachtPose; ms: number; k: number; at: V };

const pose = (p: YachtPose, x: number, y: number): YachtPose => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, f: p.f, ...(p.o ? { o: p.o } : {}) });

/**
 * 배 a가 from → to로 움직일 때 배 b와의 판정.
 * ok = 그 바다에서 갈 수 있는 자리 (먼바다 openSeaOk · 연안 yachtCoastOk), rest = 다른 배들 (튕긴 자리가 거기 겹치면 줄인다)
 */
/** 12/10 okB = 배 b가 갈 수 있는 자리 (연안은 배마다 칸이 달라 판정이 다르다 — protocol yachtCoastOkFor · 없으면 ok) */
export function yachtBump(a: { g: YachtGeom; from: YachtPose; to: YachtPose; dtMs: number; v?: V }, b: YachtBumpBoat, ok: (g: YachtGeom, p: YachtPose) => boolean, rest: readonly { g: YachtGeom; pose: YachtPose }[] = [], okB: (g: YachtGeom, p: YachtPose) => boolean = ok): YachtBumpResult {
  const rb = yachtBumpRect(b.g, b.pose);
  const r1 = yachtBumpRect(a.g, a.to);
  if (!touch(r1, rb, YACHT_BUMP_GAP)) return { kind: "free" };
  const r0 = yachtBumpRect(a.g, a.from);
  // 이미 겹쳐 있던 자리(시작 자리·되살린 자리)면 빠져나가는 쪽만 받는다 (튕기지 않음)
  if (touch(r0, rb)) return area(r1, rb) <= area(r0, rb) + 0.5 ? { kind: "free" } : { kind: "block" };
  // 부딪힌 쪽 (덜 겹친 축 — 옆으로 들이받으면 옆으로, 위아래로 다가오면 위아래로)
  const ox = overlapX(r1, rb) + YACHT_BUMP_GAP;
  const oy = overlapY(r1, rb) + YACHT_BUMP_GAP;
  const cxa = r1.x + r1.w / 2;
  const cya = r1.y + r1.h / 2;
  const cxb = rb.x + rb.w / 2;
  const cyb = rb.y + rb.h / 2;
  const horiz = ox / Math.max(1, Math.min(r1.w, rb.w)) <= oy / Math.max(1, Math.min(r1.h, rb.h));
  const n: V = horiz ? { x: cxb >= cxa ? 1 : -1, y: 0 } : { x: 0, y: cyb >= cya ? 1 : -1 };
  const dt = Math.min(2_000, Math.max(50, a.dtMs)) / 1000;
  let va: V = { x: (a.to.x - a.from.x) / dt, y: (a.to.y - a.from.y) / dt };
  const sp = Math.hypot(va.x, va.y);
  if (sp > YACHT_SPEED_MAX) va = { x: (va.x / sp) * YACHT_SPEED_MAX, y: (va.y / sp) * YACHT_SPEED_MAX };
  const vb = b.v ?? { x: 0, y: 0 };
  // 화면은 다른 배 바로 앞에서 멈춰 보내서 마지막 한 걸음은 짧다 → 바로 전까지 달리던 빠르기(a.v)도 본다
  const closing = Math.max((va.x - vb.x) * n.x + (va.y - vb.y) * n.y, a.v ? (a.v.x - vb.x) * n.x + (a.v.y - vb.y) * n.y : -Infinity);
  if (closing < YACHT_BUMP_MIN_V) return touch(r1, rb) ? { kind: "block" } : { kind: "free" };
  // 튕기는 거리 (위아래는 옆으로 보는 바다라 납작하게)
  const top = YACHT_SAIL_SPEED[3] * YACHT_FULL_MUL;
  const k = Math.min(1, closing / top);
  const D = Math.min(YACHT_BUMP_DIST.max, Math.max(YACHT_BUMP_DIST.min, closing * YACHT_BUMP_K)) * (horiz ? 1 : 0.6);
  const dA = D * (b.anc ? 1 - YACHT_BUMP_ANCHOR_SHARE : 0.5);
  const dB = D * (b.anc ? YACHT_BUMP_ANCHOR_SHARE : 0.5);
  // a는 닿기 직전 자리에서 (보낸 자리가 이미 겹치면 지난 자리에서)
  const a0 = touch(r1, rb) ? a.from : a.to;
  const others = rest.map((o) => yachtBumpRect(o.g, o.pose));
  const free = (g: YachtGeom, p: YachtPose, mate: Rect | null, okP: (g: YachtGeom, p: YachtPose) => boolean) => {
    if (!okP(g, p)) return false;
    const r = yachtBumpRect(g, p);
    if (mate && touch(r, mate)) return false;
    return !others.some((o) => touch(r, o));
  };
  // b 먼저 (줄여 가며) → a는 b의 끝자리와 겹치지 않게
  let bTo = b.pose;
  for (const s of [1, 0.6, 0.3]) {
    const q = pose(b.pose, b.pose.x + n.x * dB * s, b.pose.y + n.y * dB * s);
    if (free(b.g, q, null, okB)) {
      bTo = q;
      break;
    }
  }
  const rbTo = yachtBumpRect(b.g, bTo);
  let aTo: YachtPose | null = null;
  for (const s of [1, 0.6, 0.3, 0]) {
    const q = pose(a0, a0.x - n.x * dA * s, a0.y - n.y * dA * s);
    if (free(a.g, q, rbTo, ok)) {
      aTo = q;
      break;
    }
  }
  // a가 갈 데가 없으면 지난 자리 (그것도 b 끝자리와 겹치면 b를 제자리로)
  if (!aTo) {
    aTo = a.from;
    if (touch(yachtBumpRect(a.g, aTo), rbTo)) bTo = b.pose;
  }
  const ra = yachtBumpRect(a.g, a0);
  const at = horiz ? { x: n.x > 0 ? ra.x + ra.w : ra.x, y: Math.max(ra.y + ra.h, rb.y + rb.h) - 3 } : { x: (Math.max(ra.x, rb.x) + Math.min(ra.x + ra.w, rb.x + rb.w)) / 2, y: n.y > 0 ? ra.y + ra.h : ra.y + 4 };
  const ms = Math.round(YACHT_BUMP_MS.min + (YACHT_BUMP_MS.max - YACHT_BUMP_MS.min) * k);
  return { kind: "bump", a: aTo, b: bTo, ms, k: Math.round(k * 100) / 100, at: { x: Math.round(at.x), y: Math.round(at.y) } };
}

/**
 * 12/11 운영자 「부표를 통과하는데? 다 튕겨 나가야 함」: 고정물(부표·칸에 서 있는 배·매어 둔 놀거리·먼바다 장식 부표)에 부딪힘.
 * 배끼리 부딪힘(yachtBump)과 같은 느낌으로 들이받은 배만 반대쪽으로 짧게 튕긴다 — 닻 내린 배를 들이받을 때 들이받은 배 몫(0.7)과 같은 거리,
 * 위아래는 납작하게(0.6). 느리게 대면(YACHT_BUMP_MIN_V 아래) 튕기지 않고 막기만. 튕긴 자리가 막히면 줄이고, 그래도 안 되면 null (막기만)
 */
export function yachtFixedBump(g: YachtGeom, at: YachtPose, v: V, boat: Rect, obs: Rect, ok: (g: YachtGeom, p: YachtPose) => boolean): { to: YachtPose; ms: number; k: number; n: V; hit: V } | null {
  const ox = overlapX(boat, obs) + YACHT_BUMP_GAP;
  const oy = overlapY(boat, obs) + YACHT_BUMP_GAP;
  const horiz = ox / Math.max(1, Math.min(boat.w, obs.w)) <= oy / Math.max(1, Math.min(boat.h, obs.h));
  const n: V = horiz ? { x: boat.x + boat.w / 2 >= obs.x + obs.w / 2 ? 1 : -1, y: 0 } : { x: 0, y: boat.y + boat.h / 2 >= obs.y + obs.h / 2 ? 1 : -1 };
  const closing = -(v.x * n.x + v.y * n.y);
  if (closing < YACHT_BUMP_MIN_V) return null;
  const top = YACHT_SAIL_SPEED[3] * YACHT_FULL_MUL;
  const k = Math.min(1, closing / top);
  const D = Math.min(YACHT_BUMP_DIST.max, Math.max(YACHT_BUMP_DIST.min, closing * YACHT_BUMP_K)) * (1 - YACHT_BUMP_ANCHOR_SHARE) * (horiz ? 1 : 0.6);
  const ms = Math.round(YACHT_BUMP_MS.min + (YACHT_BUMP_MS.max - YACHT_BUMP_MS.min) * k);
  const hitAt: V = horiz ? { x: n.x > 0 ? obs.x + obs.w : obs.x, y: Math.min(boat.y + boat.h, obs.y + obs.h) - 2 } : { x: Math.max(boat.x, obs.x) / 2 + Math.min(boat.x + boat.w, obs.x + obs.w) / 2, y: n.y > 0 ? obs.y + obs.h : obs.y };
  for (const s of [1, 0.6, 0.3]) {
    const q = pose(at, at.x + n.x * D * s, at.y + n.y * D * s);
    if (ok(g, q)) return { to: q, ms, k: Math.round(k * 100) / 100, n, hit: { x: Math.round(hitAt.x), y: Math.round(hitAt.y) } };
  }
  return null;
}

/**
 * 12/12 운영자 「부딪히면 다 튕겨 나가야」: 둥근 양식장 둘레(원)·입구 마루·다리·관리선에 들이받음 — 고정물 부딪힘(yachtFixedBump)과 같은 세기·시간.
 * 입구 마루·다리·관리선은 상자 그대로 yachtFixedBump, 원은 양식장 가운데에서 선체 쪽(선체 상자에서 가운데에 가장 가까운 점)으로 튕긴다 — 비스듬히 들이받아도 원 바깥 방향.
 * boat = 들이받은 자리의 물 닿는 선체 상자 (운전 판정 yachtNoGoAt farm과 같은 상자)
 */
export function yachtFarmBump(g: YachtGeom, at: YachtPose, v: V, boat: Rect, ok: (g: YachtGeom, p: YachtPose) => boolean): { to: YachtPose; ms: number; k: number; n: V; hit: V } | null {
  for (const b of [SEA_FARM_LAND, SEA_FARM_BRIDGE, SEA_FARM_BOAT]) {
    const r = { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 };
    if (overlapX(boat, r) > -YACHT_BUMP_GAP && overlapY(boat, r) > -YACHT_BUMP_GAP) return yachtFixedBump(g, at, v, boat, r, ok);
  }
  const C = SEA_FARM_C;
  const px = Math.max(boat.x, Math.min(C.x, boat.x + boat.w));
  const py = Math.max(boat.y, Math.min(C.y, boat.y + boat.h));
  const L = Math.hypot(px - C.x, py - C.y);
  if (L < 1) return null;
  const n: V = { x: (px - C.x) / L, y: (py - C.y) / L };
  const closing = -(v.x * n.x + v.y * n.y);
  if (closing < YACHT_BUMP_MIN_V) return null;
  const top = YACHT_SAIL_SPEED[3] * YACHT_FULL_MUL;
  const k = Math.min(1, closing / top);
  // 옆으로 튕기면 그대로, 위아래로 튕기면 납작하게 (yachtFixedBump와 같다 — 사이는 섞는다)
  const flat = Math.abs(n.x) + 0.6 * Math.abs(n.y);
  const D = Math.min(YACHT_BUMP_DIST.max, Math.max(YACHT_BUMP_DIST.min, closing * YACHT_BUMP_K)) * (1 - YACHT_BUMP_ANCHOR_SHARE) * Math.min(1, flat);
  const ms = Math.round(YACHT_BUMP_MS.min + (YACHT_BUMP_MS.max - YACHT_BUMP_MS.min) * k);
  const hit: V = { x: Math.round(C.x + n.x * SEA_FARM_RO), y: Math.round(C.y + n.y * SEA_FARM_RO) };
  for (const s of [1, 0.6, 0.3]) {
    const q = pose(at, at.x + n.x * D * s, at.y + n.y * D * s);
    if (ok(g, q)) return { to: q, ms, k: Math.round(k * 100) / 100, n, hit };
  }
  return null;
}

/** 튕겨 미끄러지는 자리 (u = 0~1 — 처음 빠르고 끝에서 멈추는 감속) */
export function yachtBumpEase(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return 1 - (1 - t) * (1 - t);
}

/**
 * 먼바다 시작 자리 (출항 물보라가 걷힐 때): 칸 자리(openSeaStart)가 비어 있으면 그 자리, 다른 배가 떠 있으면 다른 칸 자리 → 그 둘레 차례로.
 * taken = 이미 먼바다에 떠 있는 배들 (몸통 둘레 YACHT_START_CLEAR만큼 비운다)
 */
export const YACHT_START_CLEAR = 60;
export function openSeaStartFree(berthN: number, g: YachtGeom, taken: readonly { g: YachtGeom; pose: YachtPose }[]): YachtPose {
  const rs = taken.map((o) => yachtBumpRect(o.g, o.pose));
  const good = (p: YachtPose) => openSeaOk(g, p) && !rs.some((r) => touch(yachtBumpRect(g, p), r, YACHT_START_CLEAR));
  const home = openSeaStart(berthN);
  if (good(home)) return home;
  const slots = Array.from({ length: OPEN_SEA_START_N }, (_, i) => openSeaStart(((berthN - 1 + i) % OPEN_SEA_START_N) + 1));
  for (const s of slots) if (good(s)) return s;
  // 칸 자리가 다 찼으면 내 칸 자리 둘레 (바깥으로 한 바퀴씩)
  for (let ring = 1; ring <= 8; ring++)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const p: YachtPose = { x: Math.round(home.x + Math.cos(a) * ring * 160), y: Math.round(home.y + Math.sin(a) * ring * 90), f: home.f };
      if (p.x > OPEN_SEA.x0 && p.x < OPEN_SEA.x0 + OPEN_SEA.w && good(p)) return p;
    }
  return home;
}
