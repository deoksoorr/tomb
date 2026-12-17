import { yachtFaceRect } from "./yachtView";
import type { YachtGeom } from "./yachtDeck";
import type { YachtPose } from "./yachtSail";
import { openSeaLandAt, openSeaLandHit } from "./openSeaLand";

// 12/10 요트 2차 「먼바다」 — 넓은 바다 (서버·화면·테스트 공통 순수 함수).
// 12/10 운영자 확정 A안 「같은 바다」: 같은 채널 먼바다는 한 바다 — 배·탄 사람·생물·꾸미기는 같이 보이고 배끼리 부딪힌다 (protocol yachtMeet).
//  어군만 배마다 따로다 (아래 — 내 어군은 내 배와 그 배 손님에게만, 다른 배 바로 밑엔 생기지 않게 OPEN_SEA_SCHOOL_BOAT_CLEAR).
//  아래 「배마다 따로」 방 설명은 12/10 A안 전 것 — 지금 실시간 서버는 먼바다에 나온 사람을 채널마다 한 방으로 묶는다 (channel.ts openZones).
// 기획 「달물결 요트 선착장 기획안」 운전과 출항 · 어군 보기 · 선장 조작 · 낚시 (운영자 확정):
//  - 먼바다는 배마다 따로다: 실시간 서버는 같은 채널 바닷가 DO 안에서 배 하나를 「방」 하나로 다룬다 (탄 사람끼리만 움직임·말풍선 — channel.ts zone).
//    좌표는 바닷가 맵과 겹치지 않는 먼 자리 OPEN_SEA (월드 x ≥ 4096) — 화면은 이 자리로 카메라·물리 경계를 옮겨 그린다.
//  - 어군(어장)은 배마다 서버가 정한다 (시드 + 번호 — 같은 입력이면 같은 어군). 배 둘레에 OPEN_SEA_SCHOOL_N개, 멀어지면 앞쪽에 새로.
//    큰 어군(금빛)은 OPEN_SEA_BIG_P = 15%. 닻을 내린 어장은 닻을 올릴 때까지 그 자리에 머물고(held), 닻 안 내린 어장만 천천히 흘러간다.
//  - 어장 위(배 가운데가 어장 타원 안)에서 닻을 내리면 먼바다 표(웹 lib/forage/openSea), 어장 밖이면 바닷가 일반 낚시.

type Rect = { x: number; y: number; w: number; h: number };

/** 먼바다 자리 (월드) — 바닷가 맵(1760×1536)과 멀리 떨어진 곳 */
export const OPEN_SEA = { x0: 4096, y0: 0, w: 6144, h: 4608 } as const;
/**
 * 12/10 먼바다 크리스마스 장식 부표 (하나 — 시작 자리 둘째·셋째 칸 사이, 크리스마스 판에만 보인다: web OpenSeaDecor).
 * 12/11 운영자 「부표는 다 튕겨 나가야」: 보이는 동안은 배가 부딪힌다 — 물에 뜬 둥근 통(그림 28×46의 아래 몸통 ±9, 받침 위 18~5).
 * 판(크리스마스)은 관리자가 고르는 것이라 서버는 모른다 → 화면만 막는다 (yachtSail openSeaXmasBuoyHit)
 */
export const OPEN_SEA_XMAS_BUOY = { x: OPEN_SEA.x0 + 2600, y: OPEN_SEA.y0 + 2215 } as const;
export const OPEN_SEA_XMAS_BUOY_BOX = { x: OPEN_SEA_XMAS_BUOY.x - 9, y: OPEN_SEA_XMAS_BUOY.y - 18, w: 18, h: 14 } as const;
/** 먼바다 끝에서 이만큼 안쪽까지만 (선체 상자) */
export const OPEN_SEA_EDGE = 40;
/** 배 자리가 먼바다 안인지 (화면이 맵을 바꿀 때 — 출항 물보라가 덮이면 배가 이 자리로 넘어온다) */
export const inOpenSea = (x: number, y: number): boolean => x >= OPEN_SEA.x0 - 1 && x <= OPEN_SEA.x0 + OPEN_SEA.w + 1 && y >= OPEN_SEA.y0 - 1 && y <= OPEN_SEA.y0 + OPEN_SEA.h + 1;

// ── 섬 (풍경 — 배가 못 들어간다) ──
// 12/10 먼바다 꾸미기 (운영자 「먼바다도 너무 망망대해다」): 원래 섬 14(v 0~2)에 야자 무인도·바위섬·등대섬·난파선(v 3~6)과 갯바위를 19곳 띄엄띄엄 더했다.
// 시작 자리 띠(openSeaStart 3줄 × 4칸)는 비워 두고, 어군은 섬을 피해 생긴다 (schoolSpotOk). 작은 생물·떠다니는 것은 막지 않는다 (web openSeaDecor).

/** 섬 갈래: 0 소나무 섬(작은 등대) · 1 바위 섬 · 2 갯바위 무리 · 3 야자 무인도 · 4 바위섬(갈매기) · 5 등대섬 · 6 난파선 */
export type OpenSeaIslandV = 0 | 1 | 2 | 3 | 4 | 5 | 6;
/** 섬 그림 크기 (web game/sea/yacht/openSeaArt·openSeaDecorArt openSeaLandArt — 원점 가운데 아래) */
export const OPEN_SEA_ISLAND_SIZE: Record<OpenSeaIslandV, { w: number; h: number }> = {
  0: { w: 176, h: 132 },
  1: { w: 104, h: 98 },
  2: { w: 78, h: 56 },
  3: { w: 150, h: 118 },
  4: { w: 96, h: 108 },
  5: { w: 132, h: 156 },
  6: { w: 156, h: 104 },
};
/**
 * 막는 상자 (원점 = 그림 가운데 아래 기준, y는 위로 음수). 없으면 그림 전체 (openSeaIslandRect).
 * 키 큰 것(등대·돛대·야자)은 땅·몸통 + 위로 솟은 부분 두 상자 — 하늘만 있는 빈 물에서 배가 막히지 않게
 */
const ISLAND_HIT: Partial<Record<OpenSeaIslandV, readonly Rect[]>> = {
  3: [
    { x: -54, y: -64, w: 108, h: 50 },
    { x: -50, y: -106, w: 90, h: 44 },
  ],
  4: [{ x: -36, y: -92, w: 72, h: 86 }],
  5: [
    { x: -56, y: -68, w: 112, h: 62 },
    { x: 2, y: -156, w: 26, h: 90 },
  ],
  6: [
    { x: -66, y: -58, w: 132, h: 50 },
    { x: -58, y: -98, w: 52, h: 42 },
  ],
};
export type OpenSeaIsland = { v: OpenSeaIslandV; x: number; y: number };
/** 섬 자리 (x·y = 그림 가운데 아래, 월드). 출발 자리 둘레는 비워 둔다 */
export const OPEN_SEA_ISLANDS: readonly OpenSeaIsland[] = [
  // 12/10 큰 땅(openSeaLand — 북녘 갈매기 벼랑·등대곶 큰 섬·모래곶 섬·동녘 큰 벼랑)이 들어오며 겹치거나 좁은 틈을 만들던 섬을 옮겼다 (33 → 30곳, 섬끼리 400px · 땅과 300px 넘게)
  [0, 900, 1250],
  [2, 1450, 1020],
  [1, 2850, 640],
  [0, 3650, 950],
  [2, 5900, 350],
  [1, 420, 1750],
  [2, 3300, 1500],
  [1, 5600, 1700],
  [0, 900, 3300],
  [2, 1640, 3720],
  [1, 3800, 3250],
  [1, 300, 4300],
  // 12/10 꾸미기 섬
  [5, 2700, 1250],
  [5, 4350, 3800],
  [6, 1700, 3200],
  [6, 4850, 1730],
  [6, 620, 2560],
  [3, 1760, 1700],
  [3, 4700, 2480],
  [3, 2650, 3250],
  [3, 4900, 3560],
  [4, 4300, 1850],
  [4, 1300, 4250],
  [4, 3850, 4380],
  [4, 5950, 1060],
  [4, 200, 3150],
  [3, 3450, 330],
  [2, 5900, 4300],
  [0, 5350, 4200],
  [4, 200, 1250],
].map(([v, x, y]) => ({ v: v as OpenSeaIslandV, x: OPEN_SEA.x0 + x, y: OPEN_SEA.y0 + y }));
/** 섬 그림 전체 상자 (가장자리 6px 안쪽) */
export function openSeaIslandRect(i: OpenSeaIsland): Rect {
  const s = OPEN_SEA_ISLAND_SIZE[i.v];
  return { x: i.x - s.w / 2 + 6, y: i.y - s.h + 10, w: s.w - 12, h: s.h - 4 };
}
/** 섬이 막는 상자들 (월드) — 그림 전체, 키 큰 섬은 땅 + 솟은 부분 */
export function openSeaIslandRects(i: OpenSeaIsland): Rect[] {
  const hb = ISLAND_HIT[i.v];
  return hb ? hb.map((r) => ({ x: i.x + r.x, y: i.y + r.y, w: r.w, h: r.h })) : [openSeaIslandRect(i)];
}
const ISLAND_RECTS: readonly Rect[] = OPEN_SEA_ISLANDS.flatMap(openSeaIslandRects);

const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
// 12/10 앞·뒷모습(운전 방향 o)이면 세로로 긴 상자 (protocol yachtView)
const hullRect = (g: YachtGeom, p: YachtPose): Rect => (p.o ? yachtFaceRect(g, p, p.o) : { x: p.x - g.hb.w / 2, y: p.y - g.hb.h, w: g.hb.w, h: g.hb.h });

/** 상자가 섬이나 큰 땅에 닿는지 (어군 자리 · 시작 자리 고르기 — 12/10 큰 땅은 openSeaLand) */
export const openSeaBlockedRect = (r: Rect): boolean => ISLAND_RECTS.some((b) => hit(r, b)) || openSeaLandAt(r) !== null;

/** 그 배 자리에서 선체가 닿는 것 (먼바다 끝 "edge" · 섬 "island" · 12/10 큰 땅 절벽 "land" · 3차 QA 큰 땅 얕은 물가 "shore" · 괜찮으면 null) */
export function openSeaNoGoAt(g: YachtGeom, p: YachtPose): "edge" | "island" | "land" | "shore" | null {
  const r = hullRect(g, p);
  const e = OPEN_SEA_EDGE;
  if (r.x < OPEN_SEA.x0 + e || r.x + r.w > OPEN_SEA.x0 + OPEN_SEA.w - e || r.y < OPEN_SEA.y0 + e || r.y + r.h > OPEN_SEA.y0 + OPEN_SEA.h - e) return "edge";
  for (const b of ISLAND_RECTS) if (hit(r, b)) return "island";
  const h = openSeaLandHit(r);
  if (h) return h.kind === "cliff" ? "land" : "shore";
  return null;
}
export const openSeaOk = (g: YachtGeom, p: YachtPose): boolean => openSeaNoGoAt(g, p) === null;
export const OPEN_SEA_NO_GO_TEXT: Record<"edge" | "island" | "land" | "shore", string> = {
  edge: "먼바다 끝이에요. 더 나가면 길을 잃어요.",
  island: "섬이에요. 돌아서 가요.",
  land: "깎아지른 벼랑이라 배를 댈 곳이 없어요. 돌아서 가요.",
  shore: "물이 얕아서 배를 댈 수 없어요. 돌아서 가요.",
};

/** 먼바다 시작 자리 수 (칸 번호 1~20 — 요트 1~8 · 어업지도단속선 10 · 12/16 쪽배 11~18) */
export const OPEN_SEA_START_N = 20;
/**
 * 먼바다 시작 자리 (출항 물보라가 걷힐 때 — 칸마다 달라 같은 채널 배끼리 겹쳐 보이지 않게). 섬이 없는 가운데 띠 3줄 × 4칸 (칸 1~12).
 * 12/16 쪽배 칸(11~18)이 생겨 13~16번 자리를 넷째 줄로 — 둘째·셋째 줄 사이 (크리스마스 부표 줄 y0+2215는 피한다), 17~20번은 첫 줄 위 (y0+1720)
 */
export function openSeaStart(berthN: number): YachtPose {
  const i = Math.max(0, Math.min(OPEN_SEA_START_N - 1, berthN - 1));
  if (i >= 16) return { x: OPEN_SEA.x0 + 1250 + (i - 16) * 900, y: OPEN_SEA.y0 + 1720, f: 1 };
  if (i >= 12) return { x: OPEN_SEA.x0 + 1700 + (i - 12) * 900, y: OPEN_SEA.y0 + 2545, f: 1 };
  return { x: OPEN_SEA.x0 + 1250 + (i % 4) * 900, y: OPEN_SEA.y0 + 2050 + Math.floor(i / 4) * 330, f: 1 };
}

// ── 어군 (어장) ──

/** 한 배 둘레에 두는 어군 수 */
export const OPEN_SEA_SCHOOL_N = 6;
/** 큰 어군(금빛) 몫 (운영자 확정 15%) */
export const OPEN_SEA_BIG_P = 0.15;
/** 닻 안 내린 어군이 흘러가는 빠르기 (px/s — 「천천히」) */
export const OPEN_SEA_SCHOOL_SPEED = 5;
/** 새 어군이 생기는 거리 (배에서) · 이보다 멀어지면 지우고 새로 */
export const OPEN_SEA_SPAWN = { min: 560, max: 1400, drop: 2300 } as const;
/** 어장 타원 (어장 위 = 배 가운데가 이 안) — web openSeaArt groundRingArt 크기와 같다 */
export const OPEN_SEA_GROUND: Record<"normal" | "big", { rx: number; ry: number }> = { normal: { rx: 72, ry: 32 }, big: { rx: 98, ry: 42 } };

/** 어군 하나: k = 번호, x·y = t0 때 자리(월드), vx·vy = 흐름(px/s), big = 큰 어군, held = 닻을 내려 머무는 중 */
export type OpenSeaSchool = { k: number; x: number; y: number; vx: number; vy: number; t0: number; big: boolean; held: boolean };
/** 배 하나의 어군 상태 (실시간 서버 Sail.os) — seed + 다음 번호 n */
export type OpenSeaSchools = { seed: number; n: number; g: OpenSeaSchool[] };
/** 줄에 싣는 꼴: [번호, x, y, vx, vy, t0, 큰 어군 1, 머묾 1] */
export type OpenSeaSchoolWire = [number, number, number, number, number, number, 0 | 1, 0 | 1];

/** 시드 + 번호 → [0,1) 난수 (mulberry32 — 같은 입력이면 같은 줄) */
export function openSeaRng(seed: number, n: number): () => number {
  let a = (seed ^ Math.imul(n + 1, 0x9e3779b9)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 글자 → 시드 (배 id + 출항 시각) */
export function openSeaSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 그 시각 어군 자리 */
export function schoolAt(s: Pick<OpenSeaSchool, "x" | "y" | "vx" | "vy" | "t0" | "held">, now: number): { x: number; y: number } {
  if (s.held) return { x: s.x, y: s.y };
  const dt = Math.max(0, now - s.t0) / 1000;
  return { x: s.x + s.vx * dt, y: s.y + s.vy * dt };
}

/** 배 가운데 (물높이에서 조금 위 — 어장 타원 판정) */
const boatCenter = (p: Pick<YachtPose, "x" | "y">) => ({ x: p.x, y: p.y - 8 });

/** 배 가운데가 그 어군 타원 안인지 (k = 1이면 타원 그대로, 크면 넓게 — 화면이 「가까이」 단계에 쓴다) */
export function onSchool(s: OpenSeaSchool, p: Pick<YachtPose, "x" | "y">, now: number, k = 1): boolean {
  const c = schoolAt(s, now);
  const b = boatCenter(p);
  const r = OPEN_SEA_GROUND[s.big ? "big" : "normal"];
  const dx = (b.x - c.x) / (r.rx * k);
  const dy = (b.y - c.y) / (r.ry * k);
  return dx * dx + dy * dy <= 1;
}

/** 배 아래 어장 (여럿이면 머무는 것 → 큰 어군 → 가까운 것, 없으면 null) */
export function schoolUnder(list: readonly OpenSeaSchool[], p: Pick<YachtPose, "x" | "y">, now: number, k = 1): OpenSeaSchool | null {
  let best: OpenSeaSchool | null = null;
  let bestD = Infinity;
  for (const s of list) {
    if (!onSchool(s, p, now, k)) continue;
    const c = schoolAt(s, now);
    const d = Math.hypot(c.x - p.x, c.y - p.y) - (s.held ? 1e6 : 0) - (s.big ? 1e3 : 0);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/** 12/10 같은 바다: 내 어군이 다른 배 바로 밑에 생기지 않게 비워 두는 거리 (배 가운데에서 — 위아래는 납작하게 본다) */
export const OPEN_SEA_SCHOOL_BOAT_CLEAR = 300;
/** 다른 배(avoid)에서 OPEN_SEA_SCHOOL_BOAT_CLEAR 밖인지 */
export const schoolClearOfBoats = (x: number, y: number, avoid: readonly { x: number; y: number }[] = []): boolean =>
  avoid.every((b) => Math.hypot(b.x - x, (b.y - y) * 1.6) >= OPEN_SEA_SCHOOL_BOAT_CLEAR);

/** 어장 자리로 괜찮은지 (먼바다 안쪽·섬 아님·다른 어군과 떨어짐 · 12/10 다른 배 밑 아님) */
function schoolSpotOk(x: number, y: number, others: readonly OpenSeaSchool[], now: number, avoid: readonly { x: number; y: number }[] = []): boolean {
  if (!schoolClearOfBoats(x, y, avoid)) return false;
  const m = 220;
  if (x < OPEN_SEA.x0 + m || x > OPEN_SEA.x0 + OPEN_SEA.w - m || y < OPEN_SEA.y0 + m || y > OPEN_SEA.y0 + OPEN_SEA.h - m) return false;
  const r = { x: x - 110, y: y - 50, w: 220, h: 100 };
  for (const b of ISLAND_RECTS) if (hit(r, b)) return false;
  // 12/10 큰 땅은 물가에서 조금 더 떨어지게 (절벽 그림자·물거품에 어군 표시가 묻히지 않게)
  if (openSeaLandAt({ x: x - 170, y: y - 90, w: 340, h: 180 })) return false;
  for (const o of others) {
    const c = schoolAt(o, now);
    if (Math.hypot(c.x - x, c.y - y) < 380) return false;
  }
  return true;
}

/**
 * 새 어군 하나 (번호 k — 난수는 시드 + k). near = 배 자리, ahead = 배가 가는 쪽 (있으면 앞쪽 반원에 더 자주).
 * 자리를 못 찾으면 배에서 조금 더 먼 곳으로 몇 번 더 (그래도 없으면 마지막 후보)
 */
export function spawnSchool(seed: number, k: number, near: Pick<YachtPose, "x" | "y">, now: number, others: readonly OpenSeaSchool[], ahead?: { x: number; y: number }, avoid: readonly { x: number; y: number }[] = []): OpenSeaSchool {
  const rnd = openSeaRng(seed, k);
  const big = rnd() < OPEN_SEA_BIG_P;
  const aheadAng = ahead && Math.hypot(ahead.x, ahead.y) > 0.5 ? Math.atan2(ahead.y, ahead.x) : null;
  let x = near.x;
  let y = near.y;
  let found = false;
  for (let tries = 0; tries < 24; tries++) {
    const ang = aheadAng !== null && rnd() < 0.65 ? aheadAng + (rnd() - 0.5) * Math.PI : rnd() * Math.PI * 2;
    const d = OPEN_SEA_SPAWN.min + rnd() * (OPEN_SEA_SPAWN.max - OPEN_SEA_SPAWN.min) + tries * 20;
    x = near.x + Math.cos(ang) * d;
    // 옆에서 보는 바다라 위아래는 조금 납작하게
    y = near.y + Math.sin(ang) * d * 0.72;
    if (schoolSpotOk(x, y, others, now, avoid)) {
      found = true;
      break;
    }
  }
  // 12/10 큰 땅 가까이라 못 찾았으면: 배 둘레를 돌며 가까운 물부터 (섬·땅만 피함 — 같은 입력이면 같은 자리)
  for (let d = OPEN_SEA_SPAWN.min; !found && d <= OPEN_SEA_SPAWN.drop; d += 120)
    for (let a = 0; a < 16 && !found; a++) {
      const ang = ((a + (k % 16)) / 16) * Math.PI * 2;
      const cx = near.x + Math.cos(ang) * d;
      const cy = near.y + Math.sin(ang) * d * 0.72;
      if (schoolSpotOk(cx, cy, [], now)) {
        x = cx;
        y = cy;
        found = true;
      }
    }
  x = Math.min(OPEN_SEA.x0 + OPEN_SEA.w - 220, Math.max(OPEN_SEA.x0 + 220, x));
  y = Math.min(OPEN_SEA.y0 + OPEN_SEA.h - 220, Math.max(OPEN_SEA.y0 + 220, y));
  const va = rnd() * Math.PI * 2;
  const sp = OPEN_SEA_SCHOOL_SPEED * (0.6 + rnd() * 0.4);
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return { k, x: r1(x), y: r1(y), vx: Math.round(Math.cos(va) * sp * 100) / 100, vy: Math.round(Math.sin(va) * sp * 0.6 * 100) / 100, t0: now, big, held: false };
}

/** 출항 때 어군 (배 둘레에 OPEN_SEA_SCHOOL_N개 — 첫 하나는 조금 가깝게 찾기 쉬운 자리) */
/** avoid = 12/10 같은 채널 먼바다 다른 배 자리 (그 바로 밑엔 내 어군을 두지 않는다) */
export function initSchools(seed: number, start: Pick<YachtPose, "x" | "y">, now: number, avoid: readonly { x: number; y: number }[] = []): OpenSeaSchools {
  const st: OpenSeaSchools = { seed, n: 0, g: [] };
  for (let i = 0; i < OPEN_SEA_SCHOOL_N; i++) st.g.push(spawnSchool(seed, st.n++, start, now, st.g, i === 0 ? { x: 1, y: 0 } : undefined, avoid));
  return st;
}

/**
 * 어군 돌보기 (배가 움직일 때마다): 머물지 않는 어군이 배에서 OPEN_SEA_SPAWN.drop보다 멀어지거나 먼바다 끝에 닿으면 지우고 앞쪽에 새로.
 * vel = 배가 가는 쪽 (앞쪽에 더 자주). 바뀌었으면 true
 */
export function tendSchools(st: OpenSeaSchools, p: Pick<YachtPose, "x" | "y">, now: number, vel?: { x: number; y: number }, avoid: readonly { x: number; y: number }[] = []): boolean {
  let changed = false;
  for (let i = 0; i < st.g.length; i++) {
    const s = st.g[i];
    if (s.held) continue;
    const c = schoolAt(s, now);
    const far = Math.hypot(c.x - p.x, c.y - p.y) > OPEN_SEA_SPAWN.drop;
    const out = c.x < OPEN_SEA.x0 + 160 || c.x > OPEN_SEA.x0 + OPEN_SEA.w - 160 || c.y < OPEN_SEA.y0 + 160 || c.y > OPEN_SEA.y0 + OPEN_SEA.h - 160;
    // 12/10 흘러가다 섬에 닿으면 (어장 타원이 섬 상자와 겹침) 지우고 새로 — 어군 표시가 섬 그림에 가리지 않게
    const onIsland = !far && !out && openSeaBlockedRect({ x: c.x - 90, y: c.y - 40, w: 180, h: 80 });
    if (!far && !out && !onIsland) continue;
    st.g[i] = spawnSchool(st.seed, st.n++, p, now, st.g.filter((o) => o !== s), vel, avoid);
    changed = true;
  }
  while (st.g.length < OPEN_SEA_SCHOOL_N) {
    st.g.push(spawnSchool(st.seed, st.n++, p, now, st.g, vel, avoid));
    changed = true;
  }
  return changed;
}

/** 닻 내릴 때 어장 판정 여유 (서버가 받은 배 자리는 화면보다 조금 늦다 — 화면 칩이 금색이었으면 받아 준다) */
export const OPEN_SEA_HOLD_SLACK = 1.2;
/** 닻을 내림: 배 아래 어장을 그 자리에 머물게 (그 어군, 없으면 null) */
export function holdSchool(st: OpenSeaSchools, p: Pick<YachtPose, "x" | "y">, now: number): OpenSeaSchool | null {
  const s = schoolUnder(st.g, p, now, OPEN_SEA_HOLD_SLACK);
  if (!s) return null;
  const c = schoolAt(s, now);
  s.x = Math.round(c.x * 10) / 10;
  s.y = Math.round(c.y * 10) / 10;
  s.t0 = now;
  s.held = true;
  return s;
}

/** 닻을 올림: 머물던 어장이 다시 천천히 흘러간다. 바뀌었으면 true */
export function releaseSchools(st: OpenSeaSchools, now: number): boolean {
  let changed = false;
  for (const s of st.g) {
    if (!s.held) continue;
    s.held = false;
    s.t0 = now;
    changed = true;
  }
  return changed;
}

/** 닻을 내린 어장 (머무는 어군 — 없으면 null) */
export const heldSchool = (st: OpenSeaSchools | null | undefined): OpenSeaSchool | null => st?.g.find((s) => s.held) ?? null;

export const encodeSchools = (g: readonly OpenSeaSchool[]): OpenSeaSchoolWire[] => g.map((s) => [s.k, s.x, s.y, s.vx, s.vy, s.t0, s.big ? 1 : 0, s.held ? 1 : 0]);
export function decodeSchools(raw: unknown): OpenSeaSchool[] | null {
  if (!Array.isArray(raw) || raw.length > 32) return null;
  const out: OpenSeaSchool[] = [];
  for (const r of raw) {
    if (!Array.isArray(r) || r.length < 8 || !r.slice(0, 6).every((v) => typeof v === "number" && Number.isFinite(v))) return null;
    out.push({ k: r[0], x: r[1], y: r[2], vx: r[3], vy: r[4], t0: r[5], big: r[6] === 1, held: r[7] === 1 });
  }
  return out;
}

/** 어군 상태 되살리기 (실시간 서버 저장값 — 이상하면 null) */
export function restoreSchools(raw: unknown): OpenSeaSchools | null {
  const r = raw as { seed?: unknown; n?: unknown; g?: unknown } | null;
  if (!r || typeof r.seed !== "number" || typeof r.n !== "number") return null;
  const g = decodeSchools(Array.isArray(r.g) ? r.g : null);
  return g ? { seed: r.seed >>> 0, n: Math.max(0, Math.floor(r.n)), g } : null;
}
export const snapSchools = (st: OpenSeaSchools): { seed: number; n: number; g: OpenSeaSchoolWire[] } => ({ seed: st.seed, n: st.n, g: encodeSchools(st.g) });
