import { DIR, STATE, type DirId, type Sid } from "./types";
import { MARINA_ALL_BERTHS, isDinghyBerth, marinaBerth, type MarinaBerth } from "./seaMarina";
import type { FishingSpot, SeatSlot } from "./world";
import { YACHT_GEOM_RAW } from "./yachtDeckGeom";
import type { YachtSailView } from "./yachtSail";
import { yachtFlipY, yachtViewToArt, yachtViewToWorld } from "./yachtView";
import { DINGHY_DESIGNS, DINGHY_RIDERS, isDinghyDesign, type DinghyDesign } from "./dinghy";

export { YACHT_GEOM_RAW };

// 12/9 달물결 마리나 요트 1차 — 정박한 요트 갑판 (타기·초대·내리기·갑판 낚시). 서버·화면이 같이 쓰는 숫자와 판정.
// 기획 「달물결 요트 선착장 기획안」 타기와 초대 · 배에서 내리기 · 낚시 (운영자 확정):
//  - 배에는 주인만 들어간다. 주인은 자기 칸 앞 부잔교에서 E로 탄다. 남의 배 칸 앞은 「남의 배예요」.
//  - 친구는 주인이 배 위에서 [초대]해야 탄다 (주인 접속·탑승 중, 탑승 인원 3·5·7명까지 — 꽉 차면 초대 잠금). [타기] → 선착장을 거쳐 갑판에.
//  - 주인이 내리거나 나가면 손님은 모두 그 칸 앞 부잔교로. 정박 중엔 손님이 스스로 내릴 수 있다. 주인은 손님을 [내려 주기]로 부잔교에.
//  - 친구 창 [이동하기]로는 배에 못 탄다 — 그 칸 앞 부잔교까지만 (실시간 서버가 위치를 부잔교로 알린다).
//  - 정박 중 갑판 낚시 자리(그림 seats)에서 손낚시·자동 낚시 (바닷가 일반 속도·바닷가 물고기). 2명 이상 타 있으면 모두 「함께 낚시」 +10% (낚이는 속도).
// 갑판 좌표: 그림(game/sea/yacht/yachtArt) 기준 — 고물 왼쪽 · 뱃머리 오른쪽, 원점 = 그림 왼쪽 위. 서쪽 칸(W)은 좌우를 뒤집어 놓는다 (마리나 그림과 같은 자리).
// 사람은 월드 좌표로 다닌다 (정박 중이라 배가 움직이지 않는다 — 다른 사람 화면에도 배 위에 서 있는 것이 보인다). 2차 출항 때는 배 기준 좌표로 보낸다 (isAtSea).

/** 갑판 자리표 한 장 (yachtDeckGeom.ts — 그림에서 뽑은 것). 12/11 sp = 걷는 칸 줄여 쓰기 [같은 줄 수, 토막 수 k, 북1, 남1, … 북k, 남k] (k = 0 못 걷는 줄) */
export type YachtGeomRaw = { w: number; h: number; hb: [number, number, number, number]; x0: number; sp: number[]; seats: [number, number, number][]; board: [number, number]; /** 12/10 키 (주인이 서는 곳 [x, y, 들어 올림]) */ helm?: [number, number, number]; /** 12/10 물에 닿는 선체 그림 상자 [x, y, w, h] (선체 층 갑판 위 끝부터 아래 — 돛대·조타실 빼고, 뱃머리 난간·고물 발판 포함) */ wb?: [number, number, number, number] };

/** 판매 디자인 5종 (분양·디자인 바꾸기) */
export const YACHT_DECK_DESIGNS = ["modern", "runabout", "catamaran", "trawler", "party"] as const;
/**
 * 12/13 운영자 어업지도단속선 디자인 (1단계 한 장 — 분양 목록엔 없다. 칸은 seaMarina PATROL_BERTH_N).
 * 갑판 자리표·돌기 그림은 다른 요트와 같은 길 (yachtDeckGeom patrol1 · public/yacht-turn/patrol1.bin)
 */
export const YACHT_PATROL_DESIGN = "patrol" as const;
/** 12/16 쪽배 디자인 3안도 같은 표 (protocol dinghy — 칸 11~14 · 1단계) */
export type YachtDeckDesign = (typeof YACHT_DECK_DESIGNS)[number] | typeof YACHT_PATROL_DESIGN | DinghyDesign;
export type YachtDeckTier = 1 | 2 | 3;
export const isYachtDeckDesign = (s: unknown): s is YachtDeckDesign =>
  typeof s === "string" && ((YACHT_DECK_DESIGNS as readonly string[]).includes(s) || s === YACHT_PATROL_DESIGN || isDinghyDesign(s));
/** 모든 갑판 디자인 (요트 5 · 어업지도단속선 · 쪽배 3) */
export const YACHT_ALL_DECK_DESIGNS: readonly YachtDeckDesign[] = [...YACHT_DECK_DESIGNS, YACHT_PATROL_DESIGN, ...DINGHY_DESIGNS];
/** 12/13 어업지도단속선 배 이름 (이름표는 주인 이름 없이 「어업지도단속선」) · 단계 (1단계만) */
export const PATROL_SHIP_NAME = "어업지도단속선";
export const PATROL_OWNER_LABEL = "운영자";
export const PATROL_TIER = 1 as const;
/** 어업지도단속선 배 id (채널마다 하나 — YACHT_ID_RE 12자) */
export const patrolYachtId = (ch: number): string => `patrolch${String(Math.max(0, Math.min(9999, Math.floor(ch)))).padStart(4, "0")}`;
export const isPatrolYachtId = (id: string): boolean => /^patrolch\d{4}$/.test(id);
export const isYachtDeckTier = (n: unknown): n is YachtDeckTier => n === 1 || n === 2 || n === 3;

/** 단계별 탑승 인원 (주인 포함 — web lib/yacht/catalog YACHT_TIERS riders와 같다) */
export const YACHT_RIDERS: Record<YachtDeckTier, number> = { 1: 3, 2: 5, 3: 7 };
/** 12/16 그 배 탑승 인원 (쪽배는 주인 혼자) */
export const yachtRiders = (d: string, tier: YachtDeckTier): number => (isDinghyDesign(d) ? DINGHY_RIDERS : YACHT_RIDERS[tier]);
/** 초대가 유효한 시간 (알림 [타기]를 이 안에 눌러야 한다) */
export const YACHT_INVITE_MS = 3 * 60_000;
/** 같은 사람에게 다시 초대를 보낼 수 있는 간격 (알림 도배 막기) */
export const YACHT_REINVITE_MS = 10_000;
/** 부잔교(칸 앞)에서 E로 탈 수 있는 거리 · 서버가 받아 주는 거리 (서버 위치는 조금 늦을 수 있어 넉넉히) */
export const YACHT_BOARD_R = 18;
export const YACHT_BOARD_SERVER_R = 64;
/** 「함께 낚시」: 배에 이만큼 이상 타 있으면 모두 낚이는 속도 +10% */
export const YACHT_TOGETHER_MIN = 2;
export const YACHT_TOGETHER_SPEED = 0.1;
/** 낚이는 속도 +10% = 입질 기다림 × 1/1.1 → 기다림 줄이는 비율 (자동 낚시 효과 일정·직접 낚시 입질 대기에 더한다) */
export const YACHT_TOGETHER_BITE_CUT = 1 - 1 / (1 + YACHT_TOGETHER_SPEED);
/** 탑승 수락 창 안내 (기획 확정 문구) */
export const YACHT_BOARD_NOTICE = "배가 출항하면 선장님이 내려 주거나 선착장에 돌아올 때까지 내릴 수 없어요.";
/** 2차: 항해 중 막힌 행동 안내 (출항 뒤 — 1차엔 쓰지 않는다) */
export const YACHT_AT_SEA_BLOCKED = "항해 중이에요. 선장님이 내려 주거나 선착장에 돌아와야 내릴 수 있어요.";
/** 12/10 운영자: 정박 중이라도 요트에 타 있으면(선장·손님) 친구한테 가기·초대 수락 이동을 막는다 — 정박 중 안내 */
export const YACHT_ABOARD_BLOCKED = "배에서 내린 뒤에 갈 수 있어요. 트랩 앞에서 [내리기]로 내려요.";
/** 배 이름 글자 수 (그림 이름표 · 알림 — web YACHT_NAME_MAX + 기본 이름 여유) */
export const YACHT_SHIP_NAME_MAX = 16;
export const YACHT_ID_RE = /^[A-Za-z0-9_-]{12}$/;

/** 내린 까닭: self 손님이 스스로 · kick 주인이 내려 줌 · owner 주인이 내리거나 나감 · guard 탄 사람이 아닌데 칸 안 · rejoin 다시 접속 · gone 배가 칸을 떠남(분양 바뀜)
 *  · 12/10 idle 선장이 5분 넘게 조작 없음 → 손님이 [내려 달라고 하기]로 돌아옴 · captain 항해 중 선장이 끊겨 배가 돌아옴 (손님 화면 연출)
 *  · 12/10 home 선장이 [귀항]을 눌러 칸에 정박 → 선장·손님 모두 부잔교로 (운영자 「귀항을 누르면 자동으로 그냥 다 배에서 내리게」 — 4시간 자동 귀항·선장 끊김은 갑판에 그대로) */
export const YACHT_OUT_WHYS = ["self", "kick", "owner", "guard", "rejoin", "gone", "idle", "captain", "home"] as const;
export type YachtOutWhy = (typeof YACHT_OUT_WHYS)[number];
/** 초대를 못 보낸 까닭: notAboard 주인이 배에 없음 · full 인원 꽉 참 · off 친구가 접속 안 함 · nf 친구 목록에 없음 · here 이미 탐 · busy 너무 잦음 · err 서버 */
/** 12/16 solo = 쪽배 (혼자 타는 배 — 초대 없음) */
export const YACHT_INV_DENY = ["notAboard", "full", "off", "nf", "here", "busy", "err", "solo"] as const;
export type YachtInvDeny = (typeof YACHT_INV_DENY)[number];
/** 못 탄 까닭: noInvite 초대가 없거나 지남 · full 꽉 참 · gone 주인이 배에 없음 · far 칸 앞이 아님 · none 내 배가 아님(주인 증서) · sea 출항 중(2차) */
export const YACHT_JOIN_DENY = ["noInvite", "full", "gone", "far", "none", "sea"] as const;
export type YachtJoinDeny = (typeof YACHT_JOIN_DENY)[number];

/** 마리나 갑판 위 한 척 (채널 sea 맵 사람에게 yachts로 — 늦게 온 사람도 입장 때 받는다) */
export type YachtRosterEntry = {
  id: string;
  /** 칸 번호 1~12 */
  b: number;
  tier: YachtDeckTier;
  d: YachtDeckDesign;
  /** 배 이름 (이름표와 같은 말) · 주인 닉네임 */
  nm: string;
  ow: string;
  /** 주인 sid (유예 중이면 그대로) · 타 있는 sid (주인 포함) */
  o: Sid;
  on: Sid[];
  /** 2차: 출항 중 (손님이 스스로 못 내리는 때 — warn 동안은 없다) */
  sea?: true;
  /** 12/10 항해 상태 (출항 5초 전부터 귀항이 끝날 때까지 — protocol yachtSail) */
  sl?: YachtSailView;
};

// ── 갑판 자리표 ──

export type YachtGeom = {
  key: string;
  w: number;
  h: number;
  hb: { x: number; y: number; w: number; h: number };
  /** 걷는 줄: x0부터 x마다 가장 북쪽 y · 가장 남쪽 y (-1 = 못 걷는 줄). 12/11 실제 걷는 칸은 iv (한 줄에 여러 토막 — 키·쿠션 둘레) */
  x0: number;
  n: Int16Array;
  s: Int16Array;
  /** 12/11 x0부터 x마다 걷는 토막 [북1, 남1, 북2, 남2, …] (빈 배열 = 못 걷는 줄) */
  iv: readonly Int16Array[];
  seats: { x: number; y: number; facing: "down" | "right" | "up" | "left" }[];
  board: { x: number; y: number };
  /** 12/10 키 (주인이 키를 잡고 서는 곳 — 2·3단계는 2층 조타석이라 lift만큼 들어 올려 그린다). 걷는 줄 밖일 수 있다 */
  helm: { x: number; y: number; lift: number };
  /** 12/10 물에 닿는 선체 그림 상자 (헤엄·튜브·제트스키·카약이 못 들어가는 곳 — protocol yachtSail yachtWetRect) */
  wet: { x: number; y: number; w: number; h: number };
};

const FACING = ["down", "right", "up", "left"] as const;
const geomMemo = new Map<string, YachtGeom>();

/** 디자인 × 단계 갑판 자리표 (모르는 디자인·단계면 null) */
export function yachtGeom(design: string, tier: number): YachtGeom | null {
  if (!isYachtDeckDesign(design) || !isYachtDeckTier(tier)) return null;
  const key = `${design}${tier}`;
  const memo = geomMemo.get(key);
  if (memo) return memo;
  const raw = YACHT_GEOM_RAW[key];
  if (!raw) return null;
  const iv: Int16Array[] = [];
  for (let i = 0; i < raw.sp.length; ) {
    const cnt = raw.sp[i];
    const k = raw.sp[i + 1];
    const pairs = Int16Array.from(raw.sp.slice(i + 2, i + 2 + 2 * k));
    for (let j = 0; j < cnt; j++) iv.push(pairs);
    i += 2 + 2 * k;
  }
  const n = new Int16Array(iv.length);
  const s = new Int16Array(iv.length);
  iv.forEach((p, k) => {
    n[k] = p.length ? p[0] : -1;
    s[k] = p.length ? p[p.length - 1] : -1;
  });
  const g: YachtGeom = {
    key,
    w: raw.w,
    h: raw.h,
    hb: { x: raw.hb[0], y: raw.hb[1], w: raw.hb[2], h: raw.hb[3] },
    x0: raw.x0,
    n,
    s,
    iv,
    seats: raw.seats.map(([x, y, f]) => ({ x, y, facing: FACING[f] ?? "down" })),
    board: { x: raw.board[0], y: raw.board[1] },
    helm: raw.helm ? { x: raw.helm[0], y: raw.helm[1], lift: raw.helm[2] } : { x: raw.board[0] + 20, y: raw.board[1], lift: 0 },
    wet: raw.wb ? { x: raw.wb[0], y: raw.wb[1], w: raw.wb[2], h: raw.wb[3] } : { x: raw.hb[0], y: raw.hb[1], w: raw.hb[2], h: raw.hb[3] },
  };
  geomMemo.set(key, g);
  return g;
}

/** 그림 x 줄의 걷는 토막 [북1, 남1, 북2, 남2, …] (없으면 null) */
export function yachtSpansAt(g: Pick<YachtGeom, "x0" | "iv">, ax: number): Int16Array | null {
  const i = Math.round(ax) - g.x0;
  const p = i >= 0 && i < g.iv.length ? g.iv[i] : null;
  return p && p.length ? p : null;
}

/** 그림 좌표 (ax, ay)가 걷는 칸인지 (반 칸 여유) */
export function yachtArtWalkable(g: Pick<YachtGeom, "x0" | "iv">, ax: number, ay: number): boolean {
  const p = yachtSpansAt(g, ax);
  if (!p) return false;
  for (let k = 0; k < p.length; k += 2) if (ay >= p[k] - 0.5 && ay <= p[k + 1] + 0.5) return true;
  return false;
}

/** 그 x 줄에서 ay에 가장 가까운 걷는 y (없으면 null) */
function nearestYAt(g: Pick<YachtGeom, "x0" | "iv">, ax: number, ay: number): number | null {
  const p = yachtSpansAt(g, ax);
  if (!p) return null;
  let best: number | null = null;
  for (let k = 0; k < p.length; k += 2) {
    const y = Math.max(p[k], Math.min(p[k + 1], ay));
    if (best === null || Math.abs(y - ay) < Math.abs(best - ay)) best = y;
  }
  return best;
}

// ── 마리나 칸에 놓인 배 (그림 ↔ 월드) ──

/**
 * 정박한 배: 칸 · 자리표 · 뒤집힘(서쪽 칸) · 그림 왼쪽 위 월드 자리 (game/sea/marina 정박 그림과 같은 계산).
 * 12/10 ph = 보는 각 (도 — 없거나 0 = 옆모습, 90 앞모습, −90 뒷모습, 그 사이 돌기 — protocol yachtView): 그림 좌표 ↔ 월드가 돌린 자리로
 */
export type YachtDock = { berth: MarinaBerth; g: YachtGeom; flip: boolean; ox: number; oy: number; ph?: number };

/** n번 칸에 design·tier 배를 놓은 자리 (모르는 칸·디자인이면 null). 고물(선체 상자 왼쪽 끝)을 손가락 쪽 sternX에, 선체 아래 끝을 물높이에 */
export function yachtDock(berthN: number, design: string, tier: number): YachtDock | null {
  const berth = marinaBerth(berthN);
  const g = yachtGeom(design, tier);
  if (!berth || !g) return null;
  const flip = berth.side === "W";
  const ox = flip ? berth.sternX - (g.w - 1 - g.hb.x) : berth.sternX - g.hb.x;
  const oy = berth.waterY - (g.hb.y + g.hb.h);
  return { berth, g, flip, ox, oy };
}

/**
 * 그림 좌표 → 월드 (12/10 앞·뒷모습·돌기면 돌린 자리).
 * 12/12 서쪽(flip)은 배를 실제로 180° 돌린 자리: x는 좌우 뒤집고 y는 배 가운데 줄 기준으로 뒤집는다 (yachtFlipY — 서쪽 옆모습 그림과 같은 자리)
 */
export function yachtToWorld(d: YachtDock, ax: number, ay: number): { x: number; y: number } {
  if (d.ph) return yachtViewToWorld(d, d.ph, ax, ay);
  return d.flip ? { x: d.ox + (d.g.w - 1 - ax), y: d.oy + yachtFlipY(d.g, ax, ay) } : { x: d.ox + ax, y: d.oy + ay };
}
/** 월드 → 그림 좌표 */
export function yachtToArt(d: YachtDock, wx: number, wy: number): { x: number; y: number } {
  if (d.ph) return yachtViewToArt(d, d.ph, wx, wy);
  if (!d.flip) return { x: wx - d.ox, y: wy - d.oy };
  const x = d.g.w - 1 - (wx - d.ox);
  return { x, y: yachtFlipY(d.g, x, wy - d.oy) };
}

/** 월드 (x,y)가 그 배 갑판의 걷는 자리인지 (발 자리) */
export function onYachtDeck(d: YachtDock, wx: number, wy: number): boolean {
  const a = yachtToArt(d, wx, wy);
  return yachtArtWalkable(d.g, a.x, a.y);
}

/** 한 프레임에 가장자리를 따라 y를 맞춰 주는 만큼 (기운 난간·뱃머리 — 이보다 멀면 벽으로 막는다) */
export const YACHT_DECK_SNAP = 3;

/**
 * 갑판 밖으로 나가려는 걸음을 되돌린다 (벽처럼 — 걷는 칸 밖으로는 못 가고 가장자리를 따라 미끄러진다).
 * 12/11 운영자 「배 위에서 위치가 계속 튕겨져 나간다, 앞쪽으로 가려니까」: 예전엔 새 x 줄의 걷는 범위로 y를 바로 옮겨, 의자·쿠션·선실 줄에 들어서면
 * 남쪽으로 10~50px 순간 이동했다 → 이제는 ① 새 자리에서 y를 YACHT_DECK_SNAP 안에서만 맞추고 ② 옆으로만(지난 y) ③ 위아래로만(지난 x) 중 가장 가까운 곳, 다 안 되면 그 자리
 */
export function clampYachtDeck(d: YachtDock, x: number, y: number, lastX: number, lastY: number): { x: number; y: number } {
  if (onYachtDeck(d, x, y)) return { x, y };
  const g = d.g;
  const a = yachtToArt(d, x, y);
  const l = yachtToArt(d, lastX, lastY);
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  const take = (ax: number, ay: number) => {
    if (!yachtArtWalkable(g, ax, ay)) return;
    const dd = (ax - a.x) ** 2 + (ay - a.y) ** 2;
    if (dd < bd) {
      bd = dd;
      best = { x: ax, y: ay };
    }
  };
  const sy = nearestYAt(g, a.x, a.y);
  if (sy !== null && Math.abs(sy - a.y) <= YACHT_DECK_SNAP) take(a.x, sy);
  take(a.x, l.y);
  take(l.x, a.y);
  if (!best) {
    if (yachtArtWalkable(g, l.x, l.y)) return { x: lastX, y: lastY };
    return yachtNearestDeck(d, lastX, lastY) ?? { x: lastX, y: lastY };
  }
  const b: { x: number; y: number } = best;
  return yachtToWorld(d, b.x, b.y);
}

/** (x,y)에서 가장 가까운 갑판 자리 (월드) */
export function yachtNearestDeck(d: YachtDock, wx: number, wy: number): { x: number; y: number } | null {
  const a = yachtToArt(d, wx, wy);
  const w = walkDist(d.g, a.x, a.y);
  return w.d < Infinity ? yachtToWorld(d, w.x, w.y) : null;
}

/** 오르는 곳 (고물 쪽 — 부잔교 바로 옆 갑판, 월드). 그림 board에서 조금 안쪽의 걷는 자리 */
export function yachtBoardPoint(d: YachtDock): { x: number; y: number } {
  // 12/17 쪽배는 오르면 바로 가운데 자리(키 = 낚시 자리)
  const w = isDinghyGeom(d.g) ? yachtToWorld(d, d.g.helm.x, d.g.helm.y) : yachtToWorld(d, d.g.board.x + 6, d.g.board.y);
  return yachtNearestDeck(d, w.x, w.y) ?? w;
}

/**
 * 12/10 트랩 (승강 발판 — 고물 가장자리, 부잔교 쪽). 탈 때 서는 곳(yachtBoardPoint)이 트랩 바로 앞이고, 정박 중 [내리기]는 트랩 자리 YACHT_TRAP_R 안에서만.
 * 갑판 상호작용 반지름 (서로 안 겹치게 — 낚시 자리는 yachtArt pickSeats가, 가구 칸은 deckGrid가 이 숫자로 비켜 둔다): 트랩 10 · 키 12 (2층 조타석 +4) · 낚시 10 · 가구 9(+윗층)
 */
export const YACHT_TRAP_R = 10;
export const YACHT_HELM_R = 12;
export const YACHT_HELM_LIFT_R = 4;
export const YACHT_FISH_R = 10;
export const YACHT_FURN_R = 9;
/**
 * 12/17 쪽배 E 반지름: 자리는 배 가운데 하나 (오르는 곳 = 키 = 낚시 — 갑판 낚시 자리 없음, 키 자리 낚시 YACHT_HELM_SEAT).
 * 38px 안팎 배라 요트보다 조금 좁게 (가운데 자리에 앉아 있으면 늘 닿는다)
 */
export const DINGHY_E_R = 8;
/** 그 자리표가 쪽배인지 (key = 디자인 + 단계) */
export const isDinghyGeom = (g: { key?: string }): boolean => !!g.key && isDinghyDesign(g.key.replace(/\d+$/, ""));
/** 키 E 반지름 (2층 조타석은 아래 갑판에서 닿게 조금 넓게 · 12/16 쪽배 DINGHY_E_R) */
export const yachtHelmR = (g: Pick<YachtGeom, "helm"> & { key?: string }): number => (isDinghyGeom(g) ? DINGHY_E_R : YACHT_HELM_R + (g.helm.lift ? YACHT_HELM_LIFT_R : 0));
/** 12/16 트랩(오르는 곳)·갑판 낚시 자리 E 반지름 (쪽배는 DINGHY_E_R) */
export const yachtTrapR = (g: { key?: string }): number => (isDinghyGeom(g) ? DINGHY_E_R : YACHT_TRAP_R);
export const yachtFishR = (g: { key?: string }): number => (isDinghyGeom(g) ? DINGHY_E_R : YACHT_FISH_R);
/** 그림 좌표 (x,y)에서 가장 가까운 걷는 자리까지 거리 (걷는 토막 iv) */
function walkDist(g: Pick<YachtGeom, "x0" | "iv">, x: number, y: number): { d: number; x: number; y: number } {
  let best = { d: Infinity, x, y };
  for (let i = 0; i < g.iv.length; i++) {
    const p = g.iv[i];
    const wx = g.x0 + i;
    for (let k = 0; k < p.length; k += 2) {
      const wy = Math.max(p[k], Math.min(p[k + 1], y));
      const d = Math.hypot(wx - x, wy - y);
      if (d < best.d) best = { d, x: wx, y: wy };
    }
  }
  return best;
}
const helmStandMemo = new WeakMap<object, { x: number; y: number }>();
/**
 * 키 E 자리 (그림 좌표 — 이 자리에서 yachtHelmR 안이면 [키 잡기]·[연안 출항]). 보통은 키 자리 그대로.
 * 12/10 런어바웃 2·3단계는 키(조타석)가 걷는 줄에서 11~14px 떨어져 키 앞 버튼이 거의·아예 안 떴다 →
 * 키에 닿는 데 반지름이 모자라면(걷는 줄까지 반지름 − 4 넘게) 걷는 줄 위에서 키에 가장 가까운 자리 — 낚시 자리(10)·트랩(10) E 범위와 안 겹치는 곳
 */
export function yachtHelmStand(g: Pick<YachtGeom, "helm" | "x0" | "iv" | "seats" | "board"> & { key?: string }): { x: number; y: number } {
  const hit = helmStandMemo.get(g);
  if (hit) return hit;
  const R = yachtHelmR(g);
  const h = { x: g.helm.x, y: g.helm.y };
  let out = h;
  if (!g.helm.lift && walkDist(g, h.x, h.y).d > R - 4) {
    const clear = (x: number, y: number) => g.seats.every((s) => Math.hypot(s.x - x, s.y - y) >= R + yachtFishR(g)) && Math.hypot(g.board.x - x, g.board.y - y) >= R + yachtTrapR(g);
    let best: { x: number; y: number; d: number } | null = null;
    for (let i = 0; i < g.iv.length; i++) {
      const p = g.iv[i];
      const x = g.x0 + i;
      for (let k = 0; k < p.length; k += 2)
        for (let y = p[k]; y <= p[k + 1]; y++) {
          if (!clear(x, y)) continue;
          const d = Math.hypot(x - h.x, y - h.y);
          if (!best || d < best.d) best = { x, y, d };
        }
    }
    if (best) out = { x: best.x, y: best.y };
  }
  helmStandMemo.set(g, out);
  return out;
}
/** 트랩 E 자리 (그림 좌표 — 오르는 곳 board, 고물 끝) */
export const yachtTrapArtPoint = (g: Pick<YachtGeom, "board">): { x: number; y: number } => ({ x: g.board.x, y: g.board.y });
/** 트랩 E 자리 (월드) */
export function yachtTrapPoint(d: YachtDock): { x: number; y: number } {
  const a = yachtTrapArtPoint(d.g);
  return yachtToWorld(d, a.x, a.y);
}

/** 칸 앞 부잔교 (내릴 자리 · 탈 때 서는 곳) */
export function yachtFront(berthN: number): { x: number; y: number } | null {
  const b = marinaBerth(berthN);
  return b ? { ...b.front } : null;
}

/** (x,y)가 들어 있는 정박 칸 번호 (칸 물 상자 — 없으면 null) */
export function marinaBerthAt(x: number, y: number): number | null {
  for (const b of MARINA_ALL_BERTHS) if (x >= b.box.x0 && x <= b.box.x1 && y >= b.box.y0 && y <= b.box.y1) return b.n;
  return null;
}

/** 부잔교에서 E로 탈 칸 (칸 앞 YACHT_BOARD_R 안 — 가장 가까운 칸) */
export function marinaBerthFrontNear(x: number, y: number, r = YACHT_BOARD_R): number | null {
  let best: number | null = null;
  let bd = r;
  for (const b of MARINA_ALL_BERTHS) {
    const dd = Math.hypot(b.front.x - x, b.front.y - y);
    if (dd <= bd) {
      bd = dd;
      best = b.n;
    }
  }
  return best;
}

// ── 갑판 낚시 자리 ──

/** 갑판 낚시 자리 id: f_y{칸}_{자리} (낚시 자리 id처럼 f_로 시작 — 좌석·낚시 API가 같은 길) */
const SEAT_RE = /^f_y(\d{1,2})_(\d)$/;
/** 12/10 키 자리 낚시 (선장 — 키를 잡은 채 배가 멈춰 닻이 내려가면 그 자리에서 낚시): 자리 번호 7 (갑판 자리 0~6 다음) */
export const YACHT_HELM_SEAT = YACHT_RIDERS[3];
export const yachtSeatId = (berthN: number, i: number): string => `f_y${berthN}_${i}`;
export function parseYachtSeatId(id: string): { berth: number; i: number } | null {
  const m = SEAT_RE.exec(id);
  if (!m) return null;
  const berth = Number(m[1]);
  const i = Number(m[2]);
  return marinaBerth(berth) && i <= YACHT_HELM_SEAT ? { berth, i } : null;
}
export const isYachtSeatId = (id: string): boolean => parseYachtSeatId(id) !== null;
/** 12/16 갑판 낚시 자리 E 반지름 (쪽배 칸 11~ → DINGHY_E_R, 요트 YACHT_FISH_R) */
export const yachtSeatR = (id: string): number => (isDinghyBerth(parseYachtSeatId(id)?.berth ?? 0) ? DINGHY_E_R : YACHT_FISH_R);
/** 모든 갑판 낚시 자리 id (6칸 × (7자리 + 키 자리) — 웹 낚시 API 입력 검증) */
export const YACHT_SEAT_IDS: readonly string[] = MARINA_ALL_BERTHS.flatMap((b) => Array.from({ length: YACHT_HELM_SEAT + 1 }, (_, i) => yachtSeatId(b.n, i)));

const FACE_DIR: Record<"down" | "right" | "up" | "left", DirId> = { down: DIR.down, right: DIR.right, up: DIR.up, left: DIR.left };
const FLIP_FACE = { down: "up", up: "down", right: "left", left: "right" } as const;
/** 찌가 떨어지는 기본 거리 (Foraging CAST_DIST와 같다) */
const CAST_MIN = 24;

/** 갑판 낚시 자리 (월드 — 발 자리·보는 쪽·찌 거리). cast = 찌가 선체 밖 물에 떨어지게 (선체 끝 + 6px, 적어도 24) */
export type YachtSeatSpot = FishingSpot & { cast: number };
export function yachtSeatSpots(d: YachtDock): YachtSeatSpot[] {
  const { g } = d;
  const hb = g.hb;
  return g.seats.map((s, i) => {
    const w = yachtToWorld(d, s.x, s.y);
    // 12/12 서쪽은 실제로 돌린 배라 보는 쪽도 반대 (오른쪽 ↔ 왼쪽 · 아래 ↔ 위) — 화면 자리(돌린 y)에서 그쪽 선체 끝까지
    const face = d.flip ? FLIP_FACE[s.facing] : s.facing;
    const sy = d.flip ? yachtFlipY(g, s.x, s.y) : s.y;
    const edge = face === "down" ? hb.y + hb.h - sy : face === "up" ? sy - hb.y : s.facing === "right" ? hb.x + hb.w - s.x : s.x - hb.x;
    return { id: yachtSeatId(d.berth.n, i), water: "sea", x: w.x, y: w.y, facing: FACE_DIR[face], cast: Math.max(CAST_MIN, edge + 6) };
  });
}

/**
 * 12/10 키 자리 낚시 (선장만 — 배가 멈춰 닻이 내려간 동안). 발 자리 = 키 (2층 조타석이면 그림만 lift만큼 들어 올린다), 남쪽 뱃전 너머로 던진다
 */
export function yachtHelmSpot(d: YachtDock): YachtSeatSpot {
  const { g } = d;
  const w = yachtToWorld(d, g.helm.x, g.helm.y);
  // 12/12 서쪽(돌린 배)은 키가 반대 뱃전 쪽이라 북쪽(위) 뱃전 너머로
  if (d.flip) return { id: yachtSeatId(d.berth.n, YACHT_HELM_SEAT), water: "sea", x: w.x, y: w.y, facing: DIR.up, cast: Math.max(CAST_MIN, yachtFlipY(g, g.helm.x, g.helm.y) - g.hb.y + 6) };
  return { id: yachtSeatId(d.berth.n, YACHT_HELM_SEAT), water: "sea", x: w.x, y: w.y, facing: DIR.down, cast: Math.max(CAST_MIN, g.hb.y + g.hb.h - g.helm.y + 6) };
}

/** 좌석 판정용 (실시간 서버): 그 배의 i번 낚시 자리 (없으면 undefined — 7번은 키 자리) */
export function yachtSeatSlot(d: YachtDock, i: number): SeatSlot | undefined {
  const s = i === YACHT_HELM_SEAT ? yachtHelmSpot(d) : yachtSeatSpots(d)[i];
  return s ? { id: s.id, kind: "fish", x: s.x, y: s.y, facing: s.facing, state: STATE.sitGround, furnitureId: null } : undefined;
}

/** 2차 출항: 항해 중이면 손님이 스스로 내리거나 순간이동하지 못한다 (1차엔 늘 false — 막는 틀만) */
export function yachtAtSea(e: Pick<YachtRosterEntry, "sea"> | null | undefined): boolean {
  return e?.sea === true;
}

/** 위치 칩·친구 창 장소 말 */
export const YACHT_PLACE_LABEL = "달물결 포구 · 마리나";
export const yachtFriendPlace = (shipName: string): string => `마리나 · ${shipName}`;
