import { DIR, type DirId } from "./types";
import type { FishingSpot } from "./world";
import type { RaftOutWhy } from "./raft";

// 12/9 바닷가 「달물결 양식장」. 캠핑장 좌대 입장권과 같은 규칙(값·길이·연장·10분 재구매 금지·자동 낚시만 15초·좌대 코디)인데
// 하루 한도는 따로 (양식장 하루 8시간 — 웹 lib/raft store kind "farm", Redis farm:ch·farm:own·farm:cool·farm:day).
//
// 12/12 운영자 「원으로 둥그렇게 크게, 좌대 6자리만 튀어나오게 · 양식장 안에다 낚싯대를 드리워야지 · 둘레는 일반 낚시」 → 둥근 양식장 (시안 4차 확정):
//  - 가운데 둥근 가두리 물(지름 388 — 그물 없이 물고기가 튀어 오른다) · 둘레 통로(폭 28, 누구나 걷는다 — 바깥 바다로 일반 낚시 9곳)
//  - 좌대 6자리 = 통로 안쪽으로 튀어나온 둥근 판(지름 66). 앉으면 가두리 가운데를 보고 찌 넷을 가두리 물에 던진다 (자동 낚시만 — 지금 규칙)
//  - 좌대로 들어가는 목(판 원이 통로 안쪽 가장자리를 가로지르는 줄)이 게이트 — 그 자리 입장권 주인만 판 안으로 (실시간 서버 farmOut이 최종 판정)
//  - 북쪽 입구 마루(누구나): 헤엄쳐 와서 사다리 하나로 오른다 · 관리 오두막 창구에서 입장권 · 관리선
// 모양 숫자는 이 파일 하나 — 그림(web game/sea/farm/seaFarmArt)·막이(SeaFarm)·미니맵·요트·놀거리·실시간 서버가 같은 함수를 쓴다.

type Pt = { x: number; y: number };
type Box = { x0: number; x1: number; y0: number; y1: number };
type Rect = { x: number; y: number; w: number; h: number };

/** 원 가운데 · 가두리 물 반지름 · 둘레 통로 바깥 반지름 (통로 폭 28) */
export const SEA_FARM_C: Pt = { x: 1480, y: 1108 };
export const SEA_FARM_RI = 194;
export const SEA_FARM_RO = 222;
/** 좌대 판 반지름 · 판 가운데 거리 (판이 통로 안쪽 가장자리에 7px 물려 이어진다) */
export const SEA_FARM_RP = 33;
export const SEA_FARM_DP = SEA_FARM_RI - 26;
const C = SEA_FARM_C;
const RI = SEA_FARM_RI;
const RO = SEA_FARM_RO;
const RP = SEA_FARM_RP;
const DP = SEA_FARM_DP;

export type SeaFarmFace = "down" | "up" | "left" | "right";
export type SeaFarmPad = {
  n: number;
  /** 원 위 각도 (도 — 동쪽 0, 위가 +) */
  deg: number;
  /** 앉으면 보는 쪽 (가두리 가운데) */
  face: SeaFarmFace;
  /** 가운데 → 판 방향 단위 벡터 (화면 좌표) */
  ux: number;
  uy: number;
  /** 판 가운데 · 의자(낚시 자리) · 낚싯대 받침 가운데 */
  pc: Pt;
  seat: Pt;
  rack: Pt;
  /** 목 게이트 줄 두 끝 · 가운데 (판 원이 통로 안쪽 가장자리를 가로지르는 곳) */
  gate: readonly [Pt, Pt];
  gm: Pt;
};
const FACE_V: Record<SeaFarmFace, Pt> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, down: { x: 0, y: 1 }, up: { x: 0, y: -1 } };
export const SEA_FARM_FACE_DIR: Record<SeaFarmFace, DirId> = { down: DIR.down, up: DIR.up, left: DIR.left, right: DIR.right };
/**
 * 좌대 여섯 (번호는 왼쪽 위부터 시계 방향). 보는 쪽은 가두리 가운데 — 맨 아래 5번만 위를 본다 (등만 보이는 자리는 하나뿐:
 * 60° 간격 여섯 자리에서 아래 자리를 옆으로 돌리면 찌가 통로에 떨어진다)
 */
export const SEA_FARM_PADS: readonly SeaFarmPad[] = (
  [
    [1, 150, "right"],
    [2, 90, "down"],
    [3, 30, "left"],
    [4, -30, "left"],
    [5, -90, "up"],
    [6, -150, "right"],
  ] as const
).map(([n, deg, face]) => {
  const a = (deg * Math.PI) / 180;
  const ux = Math.round(Math.cos(a) * 1e6) / 1e6;
  const uy = Math.round(-Math.sin(a) * 1e6) / 1e6;
  const pc = { x: C.x + ux * DP, y: C.y + uy * DP };
  const f = FACE_V[face];
  const vert = face === "down" || face === "up";
  const seat = { x: Math.round(pc.x + f.x * 14), y: Math.round(pc.y + f.y * 14 + (vert ? 0 : 4)) };
  const rack = { x: pc.x + f.x * (RP - 6), y: pc.y + f.y * (RP - 6) + (vert ? 0 : 4) };
  const half = Math.sqrt(RP * RP - (RI - DP) ** 2);
  const gm = { x: C.x + ux * RI, y: C.y + uy * RI };
  const gate = [
    { x: gm.x - uy * half, y: gm.y + ux * half },
    { x: gm.x + uy * half, y: gm.y - ux * half },
  ] as const;
  return { n, deg, face, ux, uy, pc, seat, rack, gate, gm };
});
const padOf = (n: number) => SEA_FARM_PADS.find((p) => p.n === n);

/** 입구 마루 (사다리·관리 오두막·창구 — 누구나) · 다리 (마루 → 둘레 통로) */
export const SEA_FARM_LAND: Box = { x0: C.x - 70, x1: C.x + 76, y0: C.y - RO - 96, y1: C.y - RO - 20 };
export const SEA_FARM_BRIDGE: Box = { x0: C.x - 20, x1: C.x + 19, y0: SEA_FARM_LAND.y1, y1: C.y - RO + 6 };
/** 관리 오두막 (월드 — 그림 왼쪽 위 x·y, 벽 x0~x1, 지붕 위 top · 받침 base). 그림 67×60 (12/9 오두막 그대로) */
const HX = C.x + 6;
const HY = SEA_FARM_LAND.y0 + 2;
export const SEA_FARM_HUT = { x: HX, y: HY, x0: HX + 4, x1: HX + 58, top: HY + 5, base: HY + 58 } as const;
/** 관리선 (입구 마루 동쪽에 매어 둔 작은 배 — 그림 왼쪽 위 x·y 76×33 · 물에 뜬 몸 x0~x1·y0~y1) */
const BX = SEA_FARM_LAND.x1 + 2;
const BY = SEA_FARM_LAND.y0 + 30;
export const SEA_FARM_BOAT = { x: BX, y: BY, x0: BX + 2, x1: BX + 75, y0: BY + 9, y1: BY + 29 } as const;

/** 겉 상자 (판·관리선 — 사다리 손잡이 위 끝은 빼고). 맵 끝·바위·배 길 시험과 대략 판정에만 — 실제 판정은 아래 모양 함수 */
export const SEA_FARM_X0 = C.x - RO;
export const SEA_FARM_Y0 = SEA_FARM_LAND.y0;
export const SEA_FARM_W = RO * 2;
export const SEA_FARM_H = C.y + RO - SEA_FARM_LAND.y0;

const inBox = (b: Box, x: number, y: number, g = 0) => x >= b.x0 - g && x <= b.x1 + g && y >= b.y0 - g && y <= b.y1 + g;
/** 입구 마루 (모서리 둥글게 6) */
function inLand(x: number, y: number, g = 0): boolean {
  const L = SEA_FARM_LAND;
  if (!inBox(L, x, y, g)) return false;
  const cx = x < L.x0 + 6 ? L.x0 + 6 : x > L.x1 - 6 ? L.x1 - 6 : x;
  const cy = y < L.y0 + 6 ? L.y0 + 6 : y > L.y1 - 6 ? L.y1 - 6 : y;
  return cx === x || cy === y || Math.hypot(x - cx, y - cy) <= 6 + g;
}
const dist = (x: number, y: number) => Math.hypot(x - C.x, y - C.y);
/** 그 좌대 판 위인지 (판 원 안 · 둘레 바깥 원 안) */
export const inSeaFarmPad = (p: SeaFarmPad, x: number, y: number, g = 0): boolean => Math.hypot(x - p.pc.x, y - p.pc.y) <= RP + g && dist(x, y) <= RO;
/** 둘레 통로 위인지 */
export const inSeaFarmRing = (x: number, y: number, g = 0): boolean => {
  const d = dist(x, y);
  return d >= RI - g && d <= RO + g;
};
/** 가두리 물 (좌대 판 빼고 — 못 들어간다) */
export const inSeaFarmPool = (x: number, y: number): boolean => dist(x, y) < RI && !SEA_FARM_PADS.some((p) => inSeaFarmPad(p, x, y));
/** 그림 판 (통로·좌대 판·입구 마루·다리 — 1px 덜 너그럽게. 그림·미니맵용) */
export const seaFarmDeckAt = (x: number, y: number): boolean =>
  inSeaFarmRing(x, y) || SEA_FARM_PADS.some((p) => inSeaFarmPad(p, x, y)) || inLand(x, y) || inBox(SEA_FARM_BRIDGE, x, y);

/** (x,y) 월드 좌표가 양식장 판 위인지 (물 위지만 걷는다 — 헤엄 자세가 아니다). 판 가장자리 1px은 판으로 본다 (발이 테두리에 걸쳐도 헤엄 자세로 깜빡이지 않게) */
export function onSeaFarmDeck(x: number, y: number): boolean {
  if (x < SEA_FARM_X0 - 4 || x > SEA_FARM_X0 + SEA_FARM_W + 4 || y < SEA_FARM_Y0 - 4 || y > SEA_FARM_Y0 + SEA_FARM_H + 4) return false;
  return inSeaFarmRing(x, y, 1) || SEA_FARM_PADS.some((p) => inSeaFarmPad(p, x, y, 1)) || inLand(x, y, 1) || inBox(SEA_FARM_BRIDGE, x, y, 1);
}

/** (x,y)가 몇 번 좌대 판 안인지 (목 게이트 줄 = 통로 안쪽 가장자리보다 2px 안쪽부터 — 통로는 누구나). 실시간 서버·화면 막이가 같이 쓴다 */
export function seaFarmPenAt(x: number, y: number): number | null {
  if (dist(x, y) >= RI - 2) return null;
  for (const p of SEA_FARM_PADS) if (inSeaFarmPad(p, x, y)) return p.n;
  return null;
}

/** 좌대 의자 (낚시 자리) 월드 좌표 */
export function seaFarmSeat(n: number): Pt | null {
  const p = padOf(n);
  return p ? { ...p.seat } : null;
}

/**
 * 양식장 좌대 낚시 자리 (자리마다 하나 — 가두리 물, 가운데를 본다).
 * 12/9 이사하며 id를 좌표("f_x_y")에서 칸 번호("f_farm1"~"f_farm6")로 — 12/12 둥근 양식장으로 바꿔도 id가 그대로다.
 * 서버 좌석 id도 같은 값 ("f_" 접두어 — 화면 Foraging이 낚시 자리로 알아본다)
 */
export const seaFarmSpotId = (n: number): string => `f_farm${n}`;
export const SEA_FARM_SPOTS: readonly FishingSpot[] = SEA_FARM_PADS.map((p) => ({ id: seaFarmSpotId(p.n), water: "sea", x: p.seat.x, y: p.seat.y, facing: SEA_FARM_FACE_DIR[p.face] }));

/**
 * 12/12 둘레 일반 낚시 자리 9곳 (누구나 — 바깥 바다를 본다, 지금 바닷가 갯바위 낚시 규칙·물고기). 동·남·서 쪽 셋씩 (북쪽은 등만 보이고 입구 마루 자리).
 * 바닷가 낚시 자리 목록(sea SEA_FISHING_SPOTS)에 들어간다 — id는 다른 바닷가 자리처럼 좌표 ("f_x_y")
 */
export const SEA_FARM_RIM_SPOTS: readonly FishingSpot[] = (
  [
    [25, "right"],
    [0, "right"],
    [-25, "right"],
    [-65, "down"],
    [-90, "down"],
    [-115, "down"],
    [-155, "left"],
    [180, "left"],
    [155, "left"],
  ] as const
).map(([deg, face]) => {
  const a = (deg * Math.PI) / 180;
  const x = Math.round(C.x + Math.cos(a) * (RO - 9));
  const y = Math.round(C.y - Math.sin(a) * (RO - 9));
  return { id: `f_${x}_${y}`, water: "sea", x, y, facing: SEA_FARM_FACE_DIR[face] };
});

// ── 12/9 이사 전 (위 끝 y 690) 옛 양식장 — 옛 기록 이어 받기에만 쓴다 ──
/** 이사 전 양식장 위 끝 (옛 낚시 자리 id·옛 자리에 서 있던 사람 옮기기에만 쓴다) */
export const SEA_FARM_OLD_Y0 = 690;
const OLD_X0 = 1392;
/** 12/9 판 칸 (그림 좌표): 북쪽 부잔교 · 가운데 판 · 아래 판 · 세로 테 넷 · 관리 마루 · 발판 여섯 */
const OLD_FLOORS: readonly Box[] = [
  { x0: 12, x1: 285, y0: 32, y1: 47 },
  { x0: 12, x1: 285, y0: 90, y1: 101 },
  { x0: 12, x1: 285, y0: 144, y1: 151 },
  ...[12, 100, 188, 276].map((fx) => ({ x0: fx, x1: fx + 9, y0: 47, y1: 144 })),
  { x0: 286, x1: 361, y0: 6, y1: 101 },
  ...[61, 149, 237].flatMap((cx) => [48, 102].map((y0) => ({ x0: cx - 14, x1: cx + 13, y0, y1: y0 + 15 }))),
];
/** 12/10~12/12 사각 가두리 판 (x 1356 · y 874 · 402×192 — 그림 좌표 칸) */
const SQ_X0 = 1356;
const SQ_Y0 = 874;
const SQ_FLOORS: readonly Box[] = [
  { x0: 12, x1: 321, y0: 32, y1: 47 },
  { x0: 12, x1: 321, y0: 108, y1: 119 },
  { x0: 12, x1: 321, y0: 180, y1: 187 },
  ...[12, 112, 212, 312].map((fx) => ({ x0: fx, x1: fx + 9, y0: 47, y1: 180 })),
  { x0: 322, x1: 397, y0: 6, y1: 119 },
  ...[49, 149, 249].flatMap((x0) => [48, 120].map((y0) => ({ x0, x1: x0 + 35, y0, y1: y0 + 15 }))),
];
/**
 * 12/9 이사 전 자리 id (좌표 "f_x_y" — 실서버에 남은 자동 낚시 세션·접속 기록·옛 화면이 보낸다) → 좌대 번호.
 * 옛 의자 자리 = 옛 발판 가운데, 옛 위 끝(SEA_FARM_OLD_Y0)에서 발판 위 끝 + 11
 */
export const SEA_FARM_LEGACY_SPOTS: ReadonlyMap<string, number> = new Map(
  [1, 2, 3, 4, 5, 6].map((n): [string, number] => [`f_${OLD_X0 + [61, 149, 237][(n - 1) % 3]}_${SEA_FARM_OLD_Y0 + (n <= 3 ? 48 : 102) + 11}`, n]),
);
const farmSpotN = new Map<string, number>([...SEA_FARM_SPOTS.map((s, i): [string, number] => [s.id, SEA_FARM_PADS[i].n]), ...SEA_FARM_LEGACY_SPOTS]);
/** 양식장 낚시 자리 id(옛 좌표 id 포함) → 좌대 번호 (양식장 자리가 아니면 null) */
export const seaFarmOfSpot = (spotId: string): number | null => farmSpotN.get(spotId) ?? null;
/** 옛 양식장 자리 id면 새 id로, 아니면 그대로 (자동 낚시 세션·API 입력을 새 id로 맞춘다) */
export function seaFarmCanonSpot(spotId: string): string {
  const n = SEA_FARM_LEGACY_SPOTS.get(spotId);
  return n === undefined ? spotId : seaFarmSpotId(n);
}
/** 그 좌대의 낚시 자리 id */
export const seaFarmSpot = (n: number): string | null => (padOf(n) ? seaFarmSpotId(n) : null);

/** 옛 판(12/9 판 · 12/10~12/12 사각 판) 위에서 내려놓을 자리: 입구 마루 창구 서쪽 (사다리 앞) */
export const SEA_FARM_LANDING: Pt = { x: C.x - 32, y: SEA_FARM_LAND.y0 + 46 };
/**
 * 옛 양식장(12/9 판 · 12/10~12/12 사각 판) 판 위에 있던 자리 → 새 양식장 자리 (실시간 서버가 되살린 사람·새로고침 기록). 옛 판 밖이면 null.
 * 옛 판 자리가 새 판 위면 그대로(null), 아니면(가두리 물·빈 바다) 입구 마루로 (그대로 두면 판 위에 서 있던 사람이 물에 빠진다)
 */
export function seaFarmMovedPos(x: number, y: number): Pt | null {
  const onOld = (X0: number, Y0: number, fl: readonly Box[]) => fl.some((b) => inBox(b, x - X0, y - Y0, 1));
  if (!onOld(OLD_X0, SEA_FARM_OLD_Y0, OLD_FLOORS) && !onOld(SQ_X0, SQ_Y0, SQ_FLOORS)) return null;
  if (onSeaFarmDeck(x, y)) return null;
  return { ...SEA_FARM_LANDING };
}

/** 사다리 (월드): foot = 물속 사다리 밑 · top = 올라선 입구 마루 자리 · gap = 둘레 막이에서 비워 둔 칸 */
export type SeaFarmLadder = { i: number; x: number; foot: Pt; top: Pt; gap: Rect };
const LADDER_X = C.x - 40;
export const SEA_FARM_LADDERS: readonly SeaFarmLadder[] = [
  {
    i: 0,
    x: LADDER_X,
    foot: { x: LADDER_X, y: SEA_FARM_LAND.y0 - 9 },
    top: { x: LADDER_X, y: SEA_FARM_LAND.y0 + 7 },
    gap: { x: LADDER_X - 6, y: SEA_FARM_LAND.y0 - 5, w: 12, h: 5 },
  },
];

/** 관리 오두막 창구 (월드 — 앞에 서서 E로 입장권 창). 오두막 매표 창 앞 마루 */
export const SEA_FARM_COUNTER = { x: HX + 30, y: HY + 65 } as const;
/** 창구 말 걸기 반지름 */
export const SEA_FARM_COUNTER_R = 22;

/** 좌대에서 내려보낼 자리: 목 게이트 바로 바깥 둘레 통로. 헤엄은 없다 */
export function seaFarmExit(n: number): { x: number; y: number; swim: false } {
  const p = padOf(n) ?? SEA_FARM_PADS[0];
  return { x: Math.round(C.x + p.ux * (RI + 12)), y: Math.round(C.y + p.uy * (RI + 12)), swim: false };
}

// ── 막기 (12/12 운영자 「다른 오브젝트들이 뚫고 가지 못하게」 — 그림 모양 그대로: 바깥 원 + 입구 마루·다리 + 관리선) ──
/** (x,y)가 양식장 몸(바깥 원 · 입구 마루 · 다리 · 관리선)에서 pad 안인지 — 요트·놀거리·헤엄·큰 배·빈 튜브·펫이 못 들어간다 */
export function seaFarmSolid(x: number, y: number, pad = 0): boolean {
  if (dist(x, y) <= RO + pad) return true;
  if (inBox(SEA_FARM_LAND, x, y, pad) || inBox(SEA_FARM_BRIDGE, x, y, pad)) return true;
  return inBox(SEA_FARM_BOAT, x, y, pad);
}
/** 상자 r이 양식장 몸(pad만큼 넓혀)에 닿는지 */
export function seaFarmRectHit(r: Rect, pad = 0): boolean {
  const nx = Math.max(r.x, Math.min(C.x, r.x + r.w));
  const ny = Math.max(r.y, Math.min(C.y, r.y + r.h));
  if (Math.hypot(nx - C.x, ny - C.y) <= RO + pad) return true;
  const box = (b: Box) => r.x <= b.x1 + pad && r.x + r.w >= b.x0 - pad && r.y <= b.y1 + pad && r.y + r.h >= b.y0 - pad;
  return box(SEA_FARM_LAND) || box(SEA_FARM_BRIDGE) || box(SEA_FARM_BOAT);
}
/**
 * 12/12 놀거리가 양식장에 부딪혔을 때 튕길 방향: 둥근 둘레 쪽이면 가운데에서 바깥으로(비스듬히 들이받아도 원 바깥으로), 입구 마루·다리·관리선 쪽이면 null (축 방향 그대로)
 */
export function seaFarmRingNormal(x: number, y: number): { x: number; y: number } | null {
  const d = Math.hypot(x - C.x, y - C.y);
  if (d < 1) return null;
  const rectD = (b: Box) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));
  if (Math.min(rectD(SEA_FARM_LAND), rectD(SEA_FARM_BRIDGE), rectD(SEA_FARM_BOAT)) < d - RO) return null;
  return { x: (x - C.x) / d, y: (y - C.y) / d };
}
/** 사다리 칸 (헤엄치다 오르는 길 — 둘레 막이에서 비워 둔다) */
export const inSeaFarmLadderGap = (x: number, y: number): boolean => SEA_FARM_LADDERS.some((l) => Math.abs(x - l.x) <= 7 && y >= l.foot.y - 4 && y <= l.top.y + 2);
/** 헤엄치는 사람(헤엄·잠수 발 자리)이 양식장 몸에 들어가는지 — 판 위(오른 뒤)·사다리 칸은 빼고. 실시간 서버·화면 막이 */
export const seaFarmSwimBlocked = (x: number, y: number, pad = 3): boolean => seaFarmSolid(x, y, pad) && !onSeaFarmDeck(x, y) && !inSeaFarmLadderGap(x, y);
/**
 * 양식장 몸 바깥으로 밀어낸 자리 (가장 가까운 바깥 — 원은 가운데에서 바깥쪽, 입구 마루·다리·관리선은 북쪽·옆 가장자리 밖).
 * e = 몸 가장자리에서 더 떼어 놓을 거리
 */
export function seaFarmPushOut(x: number, y: number, e: number): Pt {
  const c: Pt[] = [];
  const d = dist(x, y);
  const ux = d > 0.01 ? (x - C.x) / d : 0;
  const uy = d > 0.01 ? (y - C.y) / d : 1;
  c.push({ x: C.x + ux * (RO + e), y: C.y + uy * (RO + e) });
  for (const b of [SEA_FARM_LAND, SEA_FARM_BRIDGE, SEA_FARM_BOAT]) {
    if (!inBox(b, x, y, e)) continue;
    c.push({ x, y: b.y0 - e }, { x: b.x0 - e, y }, { x: b.x1 + e, y });
  }
  const ok = c.filter((q) => !seaFarmSolid(q.x, q.y, e - 1));
  const best = (ok.length ? ok : c).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
  return { x: Math.round(best.x), y: Math.round(best.y) };
}

// ── 12/13 걷는 사람 가장자리 (운영자 「원형 테두리·창구 쪽 사각 마루 테두리에서 비비니까 바다로 그냥 내려가네」) ──
// 판 둘레 막이(4px 칸 계단)에 비스듬히 비비면 물리 엔진이 몸을 칸 사이로 밀어 바깥 물로 빠졌다 → 판 위 걷는 사람은 둘레 막이 대신
// 이 모양 함수로 판 안에 붙잡는다 (화면 SeaScene farmGuard · 실시간 서버 onMove 같은 함수). 물에서 오르는 길은 그대로 사다리 하나
const near = (x: number, y: number, tx: number, ty: number, r: number): Pt => {
  const d = Math.hypot(x - tx, y - ty);
  if (d <= r) return { x, y };
  return { x: tx + ((x - tx) / d) * r, y: ty + ((y - ty) / d) * r };
};
const clampBox = (b: Box, x: number, y: number): Pt => ({ x: Math.min(b.x1, Math.max(b.x0, x)), y: Math.min(b.y1, Math.max(b.y0, y)) });
/** (x,y)에서 가장 가까운 양식장 판 위 자리 (판 위면 그대로) — 원 통로·좌대 판은 반지름 쪽으로, 입구 마루(둥근 모서리)·다리는 상자 안으로 */
export function seaFarmDeckClamp(x: number, y: number): Pt {
  if (seaFarmDeckAt(x, y)) return { x, y };
  const E = 0.01;
  const c: Pt[] = [];
  const d = dist(x, y);
  if (d > 0.01) {
    const r = Math.min(RO - E, Math.max(RI + E, d));
    c.push({ x: C.x + ((x - C.x) / d) * r, y: C.y + ((y - C.y) / d) * r });
  }
  for (const p of SEA_FARM_PADS) c.push(near(x, y, p.pc.x, p.pc.y, RP - E));
  const L = SEA_FARM_LAND;
  const lb = clampBox(L, x, y);
  const cx = Math.min(L.x1 - 6, Math.max(L.x0 + 6, lb.x));
  const cy = Math.min(L.y1 - 6, Math.max(L.y0 + 6, lb.y));
  c.push(cx === lb.x || cy === lb.y ? lb : near(lb.x, lb.y, cx, cy, 6 - E));
  c.push(clampBox(SEA_FARM_BRIDGE, x, y));
  let best: Pt | null = null;
  let bd = Infinity;
  for (const q of c) {
    const k = Math.hypot(q.x - x, q.y - y);
    if (k < bd && seaFarmDeckAt(q.x, q.y)) {
      bd = k;
      best = q;
    }
  }
  return best ?? { x, y };
}
/** 이보다 멀리 한 번에 옮겼으면 순간이동(친구 이동·다시 접속·서버 내려보내기)으로 보고 막지 않는다 */
export const SEA_FARM_WALK_JUMP = 48;
/** 걷는 사람 발밑 몸 상자 네 모서리 (발 기준 — 화면 Player 몸 상자 8×5, 발이 아래 가운데) */
const BODY_K: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, -5],
  [-4, 0],
  [4, 0],
  [-4, -5],
  [4, -5],
];
/** 12/13 발밑 몸 상자가 통째로 판 위인지 (예전 둘레 막이가 몸 상자를 멈추던 자리와 같게 — 몸 그림이 판 밖 물 위로 나오지 않게) */
export const seaFarmWalkOk = (x: number, y: number): boolean => BODY_K.every(([dx, dy]) => seaFarmDeckAt(x + dx, y + dy));
/** (x,y)에서 몸 상자가 판 위에 다 들어가는 가까운 발 자리 (판 밖 모서리를 판 안으로 밀어 넣기를 몇 번 — 못 찾으면 null) */
function walkClamp(x: number, y: number): Pt | null {
  let q = seaFarmDeckClamp(x, y);
  for (let i = 0; i < 8; i++) {
    if (seaFarmWalkOk(q.x, q.y)) return q;
    let mx = 0;
    let my = 0;
    for (const [dx, dy] of BODY_K) {
      const c = seaFarmDeckClamp(q.x + dx, q.y + dy);
      const ex = c.x - (q.x + dx);
      const ey = c.y - (q.y + dy);
      if (Math.abs(ex) > Math.abs(mx)) mx = ex;
      if (Math.abs(ey) > Math.abs(my)) my = ey;
    }
    q = { x: q.x + mx * 1.02, y: q.y + my * 1.02 };
  }
  return seaFarmWalkOk(q.x, q.y) ? q : null;
}
/**
 * 12/13 판 위에 있던 걷는 사람이 판 밖(물)으로 나가려는 걸음이면 몸 상자가 판 안에 다 들어가는 가장 가까운 자리, 아니면 null (그대로).
 * 사다리로 내려가는 걸음(ladder — 화면은 사다리를 타는 중, 서버는 사다리 칸)과 순간이동은 그대로. 좌대 판 안팎이 바뀌는 자리로는 붙이지 않는다(직전 자리)
 */
export function seaFarmWalkFix(prev: Pt, next: Pt, ladder: boolean): Pt | null {
  if (seaFarmWalkOk(next.x, next.y) || !onSeaFarmDeck(prev.x, prev.y)) return null;
  if (Math.hypot(next.x - prev.x, next.y - prev.y) > SEA_FARM_WALK_JUMP) return null;
  if (ladder && (inSeaFarmLadderGap(next.x, next.y) || inSeaFarmLadderGap(prev.x, prev.y))) return null;
  const pen = seaFarmPenAt(prev.x, prev.y);
  const fits = (q: Pt | null): q is Pt => !!q && seaFarmWalkOk(q.x, q.y) && seaFarmPenAt(q.x, q.y) === pen;
  // 가까운 판 안 자리 → 넘어간 축만 되돌리기 → 직전 자리 (좌대 목·마루 모서리처럼 밀어 넣기가 안 맞는 곳)
  const q = walkClamp(next.x, next.y);
  if (fits(q)) return q;
  const ax = { x: next.x, y: prev.y };
  if (fits(ax)) return ax;
  const ay = { x: prev.x, y: next.y };
  if (fits(ay)) return ay;
  return { x: prev.x, y: prev.y };
}

/** 서버가 양식장 좌대에서 내려보낸 까닭 → 한 줄 안내 */
export function farmOutText(n: number, why: RaftOutWhy): string {
  if (why === "end") return "입장권 시간이 끝나 양식장 좌대에서 내려왔어요.";
  if (why === "sold") return `${n}번 양식장 좌대 입장권을 산 사람이 있어 내려왔어요.`;
  return `입장권이 있어야 ${n}번 양식장 좌대에 들어갈 수 있어요.`;
}

/** 하루(KST) 계정마다 쓸 수 있는 양식장 시간 (분) — 캠핑장 좌대(RAFT_DAILY_MIN)와 따로 센다 */
export const FARM_DAILY_MIN = 480;

// ── 12/9 양식장 전용 코디 (운영자: 캠핑장 좌대 코디 공유 대신 양식장 전용 바다 코디 세트 — 좌대와 같은 구조로 따로) ──
// 확률·기간 단계는 좌대와 같다 (raft.ts RAFT_GEAR_ODDS · raftGearTier — 양식장 자동 낚시에서 걸린 한 마리마다). 양식장 자동 낚시에서만 나오고
// 캠핑장 좌대 코디는 양식장에서 안 나온다 (반대도). 그림 web game/sprites/farmGear.ts · 카탈로그 items.ts (farm: true — 상점에 없다)
// 7일 = 부표 비니 · 30일 = 방수 작업 앞치마·전복 망태 · 영구 = 물결 방수모·진주 부표 목걸이·은물결 작업복·황금 넙치 그물 망토 (넷이 한 벌)
export const FARM_GEAR = [
  { id: "fm_buoycap", name: "부표 비니", slot: "head", tier: "d7" },
  { id: "fm_apron", name: "방수 작업 앞치마", slot: "back", tier: "d30" },
  { id: "fm_creel", name: "전복 망태", slot: "pack", tier: "d30" },
  { id: "fm_sowester", name: "물결 방수모", slot: "head", tier: "perm" },
  { id: "fm_pearl", name: "진주 부표 목걸이", slot: "neck", tier: "perm" },
  { id: "fm_oilskin", name: "은물결 작업복", slot: "back", tier: "perm" },
  { id: "fm_netcape", name: "황금 넙치 그물 망토", slot: "pack", tier: "perm" },
] as const satisfies readonly { id: string; name: string; slot: string; tier: "d7" | "d30" | "perm" }[];
export type FarmGearId = (typeof FARM_GEAR)[number]["id"];
export const FARM_GEAR_IDS: readonly FarmGearId[] = FARM_GEAR.map((g) => g.id);
/** 영구 한 벌 (넷을 함께 입으면 세트 연출 「은빛 물결」 + 칭호 「양식장의 전설」) */
export const FARM_SET_IDS: readonly FarmGearId[] = FARM_GEAR.filter((g) => g.tier === "perm").map((g) => g.id);
export const FARM_SET_NAME = "은빛 물결";
export const farmGearOfTier = (tier: "d7" | "d30" | "perm"): FarmGearId[] => FARM_GEAR.filter((g) => g.tier === tier).map((g) => g.id);
export const isFarmGearId = (id: string): id is FarmGearId => (FARM_GEAR_IDS as readonly string[]).includes(id);
/** 양식장 영구 한 벌 넷을 함께 입었다 (착용 목록만 — 영구로만 나와서 입었으면 영구) */
export function farmSetWorn(look: readonly string[]): boolean {
  return FARM_SET_IDS.every((id) => look.includes(id));
}
