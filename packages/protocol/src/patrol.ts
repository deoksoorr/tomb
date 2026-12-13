import { yachtToWorld, type YachtDock } from "./yachtDeck";
import { yachtDockAt, yachtWetRect, type YachtPose } from "./yachtSail";

// 12/13 운영자 어업지도단속선 (단속정) 물대포·조명탄 — 서버(실시간 channel)·화면·시험이 같이 쓰는 숫자와 판정.
// 운영자 확정: 물대포 = 뱃머리 방향 · 쿨타임 1초(12/13 6초 → 1초) · 피해·밀림 없음. 사람(걷기·헤엄·놀거리·좌대·양식장 낚시 자리)과 배(선체에 물 튐 + 갑판 위 사람 젖음) 모두 맞는다.
//  맞으면 3초 젖은 효과(물방울) + 짧은 「첨벙」 (말풍선 없음, 낚시는 끊지 않는다 — 재미 연출만). 맞은 대상은 서버가 서버 위치로 정하고 채널 바닷가에 방송.
//  조명탄 = 쿨타임 30초 · 하늘에서 터져 몇 초 주변을 밝힌다 (밤 특히) · 채널 방송.
//  운영자 계정·어업지도단속선 선장·키 앞(정박·운전 중)에서만 — 서버가 다시 본다.

export const PATROL_JET_COOL_MS = 1_000;
export const PATROL_FLARE_COOL_MS = 30_000;
/** 젖은 효과 (물방울) */
export const PATROL_WET_MS = 3_000;
/** 조명탄: 오르는 시간 · 터진 뒤 밝히는 시간 · 오르는 높이 (화면 px) · 밝히는 반지름 */
export const PATROL_FLARE_RISE_MS = 900;
export const PATROL_FLARE_LIGHT_MS = 6_000;
export const PATROL_FLARE_UP = 150;
export const PATROL_FLARE_R = 300;
/** 물줄기: 옆모습 가로 사거리 · 앞·뒷모습 세로 사거리 (화면 px) · 맞는 띠 폭 */
export const PATROL_JET_LEN = 130;
export const PATROL_JET_LEN_V = 96;
/** 맞는 띠 (옆모습: 배 물높이 기준 위·아래 — 앞 갑판 높이 줄 앞쪽 물·부잔교 · 앞·뒷모습: 노즐 기준 좌우) */
export const PATROL_JET_BAND_UP = 58;
export const PATROL_JET_BAND_DN = 14;
export const PATROL_JET_HALF_W = 24;
/** 노즐 끝 (patrol1 옆모습 그림 좌표 — game/sea/yacht/yachtArt PATROL_PARTS: 조타실 지붕 앞 물대포 끝 lx 76 · 갑판 가운데 줄 · 갑판 위 높이) */
export const PATROL_NOZZLE_ART = { x: 90, y: 76, h: 21 } as const;
/** 첨벙 글씨 */
export const PATROL_SPLASH_TEXT = "첨벙";
/** 서버가 받지 않은 까닭 (선장에게만 — 쿨타임이면 남은 ms) */
export type PatrolFxKind = "jet" | "flare";

type Pt = { x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };

/** 한 발: 노즐 끝(월드) · 가는 쪽(단위) · 맞는 상자 · 아무것도 안 맞으면 떨어지는 곳 */
export type PatrolJetShot = { from: Pt; dir: Pt; box: Rect; end: Pt };

/** 노즐 끝 월드 자리 (배 자리 pose — 정박·운전·앞뒷모습 모두. base = 칸 자리표) */
export function patrolNozzle(base: YachtDock, pose: YachtPose): Pt {
  const d = yachtDockAt(base, pose);
  const w = yachtToWorld(d, PATROL_NOZZLE_ART.x, PATROL_NOZZLE_ART.y);
  return { x: w.x, y: w.y - PATROL_NOZZLE_ART.h };
}

/** 물대포 한 발 (뱃머리 방향 — 옆모습 f · 앞모습 아래 · 뒷모습 위) */
export function patrolJetShot(base: YachtDock, pose: YachtPose): PatrolJetShot {
  const from = patrolNozzle(base, pose);
  if (pose.o) {
    const s = pose.o;
    const y0 = from.y;
    const y1 = from.y + s * PATROL_JET_LEN_V;
    return { from, dir: { x: 0, y: s }, box: { x: from.x - PATROL_JET_HALF_W, y: Math.min(y0, y1), w: PATROL_JET_HALF_W * 2, h: Math.abs(y1 - y0) }, end: { x: from.x, y: y1 } };
  }
  const f = pose.f;
  const x1 = from.x + f * PATROL_JET_LEN;
  const top = pose.y - PATROL_JET_BAND_UP;
  return { from, dir: { x: f, y: 0 }, box: { x: Math.min(from.x, x1), y: top, w: PATROL_JET_LEN, h: PATROL_JET_BAND_UP + PATROL_JET_BAND_DN }, end: { x: x1, y: from.y + 22 } };
}

const inBox = (r: Rect, p: Pt) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const hitBox = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** 사람 발 자리가 물줄기에 맞는지 */
export const patrolJetHitsPerson = (s: PatrolJetShot, foot: Pt): boolean => inBox(s.box, foot);

/** 다른 배 (자리표·배 자리)의 물에 닿는 선체가 물줄기에 맞는지 — 맞으면 물 튀는 곳 (물줄기 쪽 가장 가까운 선체 끝), 아니면 null */
export function patrolJetHitsBoat(s: PatrolJetShot, base: YachtDock, pose: YachtPose): Pt | null {
  const r = yachtWetRect(base.g, pose);
  if (!hitBox(s.box, r)) return null;
  if (s.dir.x > 0) return { x: Math.max(r.x, s.from.x), y: Math.min(Math.max(s.from.y + 8, r.y + 6), r.y + r.h - 4) };
  if (s.dir.x < 0) return { x: Math.min(r.x + r.w, s.from.x), y: Math.min(Math.max(s.from.y + 8, r.y + 6), r.y + r.h - 4) };
  const cx = Math.min(Math.max(s.from.x, r.x + 4), r.x + r.w - 4);
  return { x: cx, y: s.dir.y > 0 ? Math.max(r.y + 6, s.from.y) : Math.min(r.y + r.h - 6, s.from.y) };
}

/** 물줄기가 떨어지는 곳: 맞은 곳 중 노즐에서 가장 가까운 곳 (없으면 사거리 끝) */
export function patrolJetLand(s: PatrolJetShot, hits: readonly Pt[]): Pt {
  let best: Pt | null = null;
  let bd = Infinity;
  for (const h of hits) {
    const d = (h.x - s.from.x) * s.dir.x + (h.y - s.from.y) * s.dir.y;
    if (d < bd) {
      bd = d;
      best = h;
    }
  }
  return best ?? s.end;
}

/** 조명탄 쏘는 곳 (배 가운데 위 — 고물 조명탄 통 높이쯤) */
export function patrolFlareFrom(pose: YachtPose): Pt {
  return { x: pose.x, y: pose.y - 44 };
}
