import { SEA_CHANNEL_BUOYS, SEA_DECKS, SEA_FISHING_LEDGES, SEA_GHOST_BERTH, SEA_HEIGHT, SEA_JETSKIS, SEA_PIER, SEA_ROCKS, SEA_WIDTH, TIDE_LOW_Y, SEA_BUOY_BOXES, seaBuoyHit } from "./sea";
import { SEA_FARM_BOAT, SEA_FARM_C, SEA_FARM_H, SEA_FARM_W, SEA_FARM_X0, SEA_FARM_Y0, seaFarmRectHit } from "./seaFarm";
import { MARINA_AREA, MARINA_BERTHS, MARINA_FINGERS, MARINA_PITCH, MARINA_POST_BOXES, MARINA_RESTS, MARINA_ROW0, MARINA_SLOT_LEN, MARINA_SPINE, isDinghyBeachBerth, isDinghyBerth, isPatrolBerth, marinaBerth } from "./seaMarina";
import { DINGHY_AUTO_BACK, DINGHY_SAIL_LIMIT_MS, DINGHY_SAIL_SPEED, DINGHY_STAY_ADD_MS, DINGHY_STAY_DONE, isDinghyDesign } from "./dinghy";
import { OPEN_SEA_XMAS_BUOY_BOX, openSeaStart } from "./openSea";
import { YACHT_GEOM_RAW, yachtToArt, yachtToWorld, type YachtDock, type YachtDeckTier, type YachtGeom } from "./yachtDeck";
import { isYachtFace, yachtFacePhi, yachtFaceRect, type YachtFace } from "./yachtView";

// 12/10 요트 2차 「운전 핵심」 — 출항·연안 항해·귀항 상태 기계, 배 자리(pose), 배 기준 좌표, 금지 구역 (서버·화면·테스트 공통 순수 함수).
// 기획 「달물결 요트 선착장 기획안」 운전과 출항 · 연출·소리 · 연안 항해 · 배에서 내리기 · 선장 조작 (운영자 확정):
//  - 운전은 주인만. 배 자리는 주인만 보내고(yDrv) 실시간 서버가 속도·금지 구역을 보고 받아 같은 채널 바닷가 사람에게 중계(yPos).
//  - 탄 사람 위치는 「배 기준 좌표」(그림 좌표 — 고물 왼쪽·뱃머리 오른쪽): 배가 어디로 가든·방향을 틀든 갑판에 붙어 있다 (뒤집힘은 YachtDock flip이 맡는다).
//    MOVE·스냅샷에서 YACHT_REL_BASE 위의 값 = 배 기준 좌표 (u16 안 — 월드 좌표는 2000을 넘지 않는다).
//  - 상태: 정박(sail 없음) → depart(출항 — 먼바다 출항 연출) → sail(운전, 닻) → return(귀항) → 정박.
//    12/10 운영자 「부둣가에서 연안 출항할 때도 그냥 이동 바로 시작」: 연안은 depart 없이 칸 자리에서 바로 sail (선장이 칸에서 직접 몰고 나간다 — yachtCoastOkFor). 빠른 출항(q)은 옛 저장만
//    12/10 운영자 「출항·귀항 딜레이가 너무 심함, 바로 출발」: 출항 전 안내(warn — 연안 3초·먼바다 5초)는 없앴다 (누르는 즉시 depart).
//    손님은 출항 뒤에도 칩 [내려 달라고 하기]로 내릴 수 있다. warn은 옛 저장을 되살릴 때만 남는다.
//    연출 길이는 주인의 그날 첫 출항·귀항이면 전체(12/11 출항 6.4초·귀항 5.6초), 아니면 짧은 판(3.4초). 손님은 장면(연출)만 자기 기준, 배 위치는 주인 시간표를 같이 쓴다.
//  - [먼바다로]도 지금은 연안 항해와 같은 상태 기계 (물보라가 다 덮인 순간 화면이 맵 바꾸기 훅을 부른다 — 먼바다 맵은 다음 작업).

type Rect = { x: number; y: number; w: number; h: number };

export const YACHT_SAIL_MODES = ["coast", "open"] as const;
export type YachtSailMode = (typeof YACHT_SAIL_MODES)[number];
export const isYachtSailMode = (s: unknown): s is YachtSailMode => s === "coast" || s === "open";
export type YachtSailPhase = "warn" | "depart" | "sail" | "return";

/**
 * 배 자리: x = 선체 가운데(월드), y = 물높이(선체 아래 끝, 월드), f = 뱃머리 동쪽 1 · 서쪽 -1.
 * 12/10 o = 운전 중 위·아래 방향 (1 앞모습 — 뱃머리 아래 · −1 뒷모습 — 뱃머리 위 · 없음 옆모습). 돌아도 x·y(배 가운데)는 그대로 — protocol yachtView
 */
export type YachtPose = { x: number; y: number; f: 1 | -1; o?: YachtFace };

/**
 * 화면에 보낼 항해 상태 (yachts 표 sl). t0 = 지금 단계가 시작된 서버 시각(ms), s = 주인의 짧은 판, x·y·f = 지금(또는 마지막으로 받은) 배 자리, anc = 닻 내림.
 * 12/10 4시간 귀항: dl = 자동 귀항 시각, wa = 「5분 뒤 귀항」 안내를 띄우는 시각 (선장 [좀 더 머물기]로 늘어난다), au = 시간이 다 돼 저절로 귀항하는 중
 */
export type YachtSailView = { m: YachtSailMode; ph: YachtSailPhase; t0: number; s?: true; x: number; y: number; f: 1 | -1; o?: YachtFace; anc?: true; dl?: number; wa?: number; au?: true; q?: true; fr?: true; /** 12/10 먼바다 출항 중: 서버가 정한 시작 자리 (칸 자리가 아닐 때만) */ st?: [number, number]; /** 12/10 연안 귀항 자동 항해 (서버가 몬다 — x·y·f·o = 시작한 때 자리, 그 뒤는 yPos · protocol yachtHome) */ nv?: true; /** 12/10 선장이 나가 서버가 칸까지 모는 배 (닿으면 손님은 부잔교로) */ cg?: true };
// 12/10 운영자 「연안 항해는 바로 앞바다 나가는 건데 무슨 애니메이션이 필요해」:
//  q = 연출 없는 빠른 출항·귀항 (연안 — 안내 3초 뒤 물보라·지도 카드 없이 마리나 물길을 따라 3~5초 미끄러져 나가고 들어온다)
//  fr = 바다에서 바로 다른 바다로 (연안 ↔ 먼바다 — 출항 단계를 지금 자리에서 시작: 뱃머리 쪽으로 나아가다 물보라가 덮이면 그 바다 시작 자리)

// ── 시간표 (초) — web game/sea/yacht/departArt DEPART_CUES·RETURN_CUES와 같은 숫자 (어긋남 시험: yachtSail.test) ──

/** 출항 5초 전 손님 안내 「곧 출항해요. 내리려면 지금 내리세요.」 */
export const YACHT_WARN_MS = 5_000;
export const YACHT_DEPART_SOON = "곧 출항해요. 내리려면 지금 내리세요.";
/** 출항: move = 칸에서 빠져나가기 시작, cover = 물보라가 다 덮임(맵 바꾸기·연안 시작 자리로), end = 끝 (운전 시작) */
// 12/11 운영자 「먼바다로 갈 때나 귀항할 때 딜레이를 없애 줘, 바로바로 애니메이션으로」: 앞 대기(첫 번 2.6초·짧은 판 0.8초 칸에 서 있기)를 빼고 누르는 즉시 움직인다
export const YACHT_DEPART_T = { full: { move: 0, cover: 4.8, end: 6.4 }, short: { move: 0, cover: 1.95, end: 3.4 } } as const;
/** 12/11 바다에서 바로 다른 바다로 (fr — [먼바다로]·[연안으로]): 칸 출항 장면(밧줄·시동·손 흔들기) 없이 바로 가속 → 물보라 */
export const YACHT_HOP_T = { full: { cover: 1.5, end: 3.0 }, short: { cover: 0.85, end: 2.3 } } as const;
/** 귀항: cover = 물보라가 다 덮임(칸 앞으로), dock = 칸에 닿음, end = 끝 (정박). 12/11 물보라가 바로 (앞 1.7초·0.8초 대기를 0.3초·0.2초로) */
export const YACHT_RETURN_T = { full: { cover: 0.9, dock: 4.0, end: 5.6 }, short: { cover: 0.6, dock: 2.4, end: 3.4 } } as const;
/** 선장이 이만큼 아무 조작이 없으면 손님이 [내려 달라고 하기]로 바로 선착장에 돌아간다 (갇힘 방지) */
export const YACHT_IDLE_FREE_MS = 5 * 60_000;
/** [내려 달라고 하기] 다시 누르기 간격 */
export const YACHT_ASK_GAP_MS = 15_000;
/**
 * 12/10 운영자 확정 「4시간마다 귀항」: 출항(연안·먼바다)하고 이만큼 지나면 저절로 귀항 (귀항 연출·짧은 판 규칙 그대로 — 배는 칸으로).
 * 귀항 YACHT_BACK_WARN_MS 전부터 선장 칩에 [좀 더 머물기] (누를 때마다 YACHT_STAY_ADD_MS 더 — 몇 번이든), 손님 칩엔 「5분 뒤 귀항해요」.
 * 선장이 못 누르면 그대로 귀항하고, 자동 낚시를 켜 뒀던 사람은 정박한 갑판 낚시 자리에서 자동 낚시를 이어서 켠다 (일반 속도 — 화면 game/sea/yacht/SeaYachtSail)
 */
export const YACHT_SAIL_LIMIT_MS = 4 * 3_600_000;
export const YACHT_BACK_WARN_MS = 5 * 60_000;
export const YACHT_STAY_ADD_MS = YACHT_SAIL_LIMIT_MS;
/** 지금 「곧 귀항」 안내를 띄울 때인지 (운전 단계 · 안내 시각이 지남) */
export const yachtBackSoon = (v: Pick<YachtSailView, "ph" | "wa"> | null | undefined, now: number): boolean => !!v && v.ph === "sail" && typeof v.wa === "number" && now >= v.wa;

// ── 속도 ──

/** 연안 운전 속도 (px/s): 단계별 (2단계 +15%, 3단계 +30%), Shift = 전속 */
export const YACHT_SAIL_SPEED: Record<YachtDeckTier, number> = { 1: 60, 2: 69, 3: 78 };
export const YACHT_FULL_MUL = 1.55;
/** 12/16 그 배의 운전 속도 (쪽배는 노 젓는 빠르기 — 요트 1단계보다 느리게, protocol dinghy DINGHY_SAIL_SPEED) */
export const yachtSailSpeed = (tier: YachtDeckTier, g?: Pick<YachtGeom, "key"> | null): number => (g && isDinghyDesign(g.key.replace(/\d+$/, "")) ? DINGHY_SAIL_SPEED : YACHT_SAIL_SPEED[tier]);
/** 위아래(남북)로는 조금 느리게 (옆에서 보는 배) */
export const YACHT_VY_MUL = 0.6;
/** 서버가 받아 주는 가장 빠른 걸음 (px/s — 전속 3단계 + 여유) */
export const YACHT_SPEED_MAX = YACHT_SAIL_SPEED[3] * YACHT_FULL_MUL * 1.3;

// ── 배 기준 좌표 (MOVE·스냅샷) ──

/** 이 값 이상이면 배 기준 좌표 (그림 좌표 + YACHT_REL_PAD) */
export const YACHT_REL_BASE = 0xf000;
const YACHT_REL_PAD = 64;
export const encodeYachtRel = (a: number): number => YACHT_REL_BASE + YACHT_REL_PAD + Math.round(a);
/** 배 기준 좌표면 그림 좌표, 아니면 null */
export const decodeYachtRel = (v: number): number | null => (v >= YACHT_REL_BASE ? v - YACHT_REL_BASE - YACHT_REL_PAD : null);
export const isYachtRel = (x: number, y: number): boolean => x >= YACHT_REL_BASE && y >= YACHT_REL_BASE;

// ── 배 자리 ↔ 그림 자리표 ──

const hullCx = (g: YachtGeom) => g.hb.x + g.hb.w / 2;

/** 정박한 배(YachtDock)의 배 자리 */
export function yachtDockPose(d: YachtDock): YachtPose {
  const cx = hullCx(d.g);
  return { x: d.flip ? d.ox + (d.g.w - 1 - cx) : d.ox + cx, y: d.oy + d.g.hb.y + d.g.hb.h, f: d.flip ? -1 : 1 };
}

/** 배 자리에 놓은 자리표 (칸·그림은 base 그대로 — 갑판 걷기·낚시 자리 함수가 그대로 쓴다). 12/10 ph = 보는 각 (없으면 방향 o로 — 돌기 중엔 화면이 그 장 각을 넣는다) */
export function yachtDockAt(base: YachtDock, p: YachtPose, ph?: number): YachtDock {
  const g = base.g;
  const cx = hullCx(g);
  const flip = p.f < 0;
  const a = ph ?? yachtFacePhi(p.o);
  return { berth: base.berth, g, flip, ox: flip ? p.x - (g.w - 1 - cx) : p.x - cx, oy: p.y - (g.hb.y + g.hb.h), ...(a ? { ph: a } : {}) };
}

/** 선체 상자 (월드 — 12/10 앞·뒷모습이면 세로로 긴 상자) */
export function yachtHullRect(g: YachtGeom, p: YachtPose): Rect {
  if (p.o) return yachtFaceRect(g, p, p.o);
  return { x: p.x - g.hb.w / 2, y: p.y - g.hb.h, w: g.hb.w, h: g.hb.h };
}

/**
 * 12/10 운영자 「튜브·제트스키·카약(헤엄도)이 요트에 겹치면 안 된다」: 물에 닿는 선체 그림 상자 (월드 — 돛대·조타실 빼고 뱃머리 난간·고물 발판 포함, 뒤집힘 반영).
 * 헤엄·놀거리는 이 상자에 못 들어가고, 배가 다가오면 밖으로 밀려난다 (화면 game/sea/yachtShove · 서버 channel yachtHullBlocked)
 */
export function yachtWetRect(g: YachtGeom, p: YachtPose): Rect {
  if (p.o) return yachtFaceRect(g, p, p.o, true);
  const cx = hullCx(g);
  const x = p.f < 0 ? p.x + cx - (g.wet.x + g.wet.w) + 1 : p.x - cx + g.wet.x;
  return { x, y: p.y - (g.hb.y + g.hb.h) + g.wet.y, w: g.wet.w, h: g.wet.h };
}

/** 12/10 실시간 서버 MOVE 판정 여유 (화면은 남의 배를 조금 늦게 본다 — 선체 상자 가장자리에서 이만큼 안쪽으로 들어온 발 자리만 막는다) */
export const YACHT_WET_SERVER_SLACK = 6;
/** 발 자리 (x,y)가 선체 상자 r 안인지 (shrink = 가장자리 여유만큼 안쪽만) */
export function inYachtWet(r: Rect, x: number, y: number, shrink = 0): boolean {
  return x > r.x + shrink && x < r.x + r.w - shrink && y > r.y + shrink && y < r.y + r.h - shrink;
}

/** 배 기준 좌표 ↔ 월드 (자리표 d 기준) */
export const yachtRelToWorld = (d: YachtDock, ax: number, ay: number) => yachtToWorld(d, ax, ay);
export const yachtWorldToRel = (d: YachtDock, wx: number, wy: number) => yachtToArt(d, wx, wy);

// ── 금지 구역 (연안 항해) ──

/**
 * 12/11 운영자 「요트 탈 때도 금지 구역이 너무 많은데??」 → 실제로 있는 물체에 닿을 때만 막는다 (넓은 여백은 선체가 그림상 겹치지 않을 만큼만).
 * 물가: 선체 상자 위 끝이 이 줄보다 뭍 쪽이면 못 간다 — 간조 물가(TIDE_LOW_Y 620)에서 10px 바다 쪽 (모래·갯벌에 선체가 올라타지 않는 선).
 * 예전 「수영 구역」(y 780 위 전부 — 헤엄·튜브·카약 자리)은 없앴다: 헤엄·놀거리는 배가 다가오면 밀려난다 (화면 yachtShove)
 */
export const YACHT_SHORE_Y = TIDE_LOW_Y + 10;
/** (옛 이름 — 길찾기 격자 북쪽 끝) */
export const YACHT_SWIM_EDGE_Y = YACHT_SHORE_Y;
/** 지나가는 배 길 북쪽 끝 (화물선·유조선·오징어잡이배 — 그림 물높이 SEA_HEIGHT-64부터 배 높이만큼 위) */
export const YACHT_LANE_Y = SEA_HEIGHT - 104;
/** 12/11 양식장 둘레 여유 (가두리·부잔교·관리 마루 그림 사각형 바깥 — 예전 24 → 선체가 그림에 닿지 않을 만큼) */
export const YACHT_FARM_PAD = 3;
const pad = (r: Rect, k: number): Rect => ({ x: r.x - k, y: r.y - k, w: r.w + k * 2, h: r.h + k * 2 });

export type YachtNoGo = { id: "shore" | "marina" | "farm" | "lane" | "ghost"; name: string; r: Rect };
/** 연안 항해 금지 구역 (선체 상자가 닿으면 못 간다 — 닻도 그 밖에서만). 「다른 배 칸」은 칸을 모르는 판정(귀항 자동 항해의 바다 길찾기)에서만 */
export const YACHT_NO_GO: readonly YachtNoGo[] = [
  { id: "shore", name: "얕은 물", r: { x: 0, y: 0, w: SEA_WIDTH, h: YACHT_SHORE_Y } },
  { id: "marina", name: "다른 배 칸", r: pad({ x: MARINA_AREA.x0, y: MARINA_AREA.y0, w: MARINA_AREA.x1 - MARINA_AREA.x0 + 1, h: MARINA_AREA.y1 - MARINA_AREA.y0 + 1 }, 10) },
  { id: "farm", name: "양식장", r: pad({ x: SEA_FARM_X0, y: SEA_FARM_Y0, w: SEA_FARM_W, h: SEA_FARM_H }, YACHT_FARM_PAD) },
  { id: "lane", name: "지나가는 배 길", r: { x: 0, y: YACHT_LANE_Y, w: SEA_WIDTH, h: SEA_HEIGHT - YACHT_LANE_Y } },
  // 12/11 유령선 자리는 배 그림 상자 + 2 (예전 빈 물 둘레 178×98)
  { id: "ghost", name: "유령선 자리", r: { x: SEA_GHOST_BERTH.ship.x - SEA_GHOST_BERTH.w / 2 - 2, y: SEA_GHOST_BERTH.ship.y - SEA_GHOST_BERTH.h - 2, w: SEA_GHOST_BERTH.w + 4, h: SEA_GHOST_BERTH.h + 4 } },
];
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * 12/10 운영자 「배가 바위를 뚫고 지나간다」 → 선체가 닿으면 못 가는 고정물 (금지 구역 말고 하나하나):
 * 바위(발밑 타원) · 갯바위 낚시 발판 · 부표(물에 뜬 몸 — sea SEA_BUOY_BOXES) · 부두 판(선착장·방파제·잠수 정류장 다리 등 SEA_DECKS) · 선착장 옆 말뚝 줄 ·
 * 12/11 매어 둔 제트스키 (부잔교 옆 — 12/16 카약은 뺐다)
 */
export type YachtObstacle = "rock" | "buoy" | "pier" | "moored";
/** (옛 시험용) 부표 둘레 */
export const YACHT_BUOY_R = 5;
const YACHT_ROCK_PAD = 3;
/** 12/11 선착장 몸통 양옆 말뚝 (web seaLayout SEA_PIER_POSTS — 몸통 가장자리에서 4px 바깥 기둥) */
const PIER_POSTS: Rect = { x: SEA_PIER.x - 8, y: SEA_PIER.y, w: SEA_PIER.w + 16, h: SEA_PIER.h };
/** 12/11 매어 둔 제트스키(옆모습 34×8) 물에 뜬 몸 (12/16 카약은 뺐다) */
const MOORED: readonly Rect[] = SEA_JETSKIS.map((j) => ({ x: j.x - 17, y: j.y - 4, w: 34, h: 8 }));
/** 12/11 물에 닿는 선체(yachtWetRect — 뱃머리 난간·고물 발판 포함) 상자 w가 닿는 작은 물체 상자 (부표·매어 둔 놀거리 — 튕김 방향을 셈한다) */
export function yachtWetObstacleBox(w: Rect): Rect | null {
  const b = seaBuoyHit(w);
  if (b) return b;
  for (const m of MOORED) if (hit(w, m)) return m;
  return null;
}
/** 12/11 물에 닿는 선체 상자 w가 닿는 작은 물체 (부표·매어 둔 놀거리) */
export function yachtWetObstacleAt(w: Rect): "buoy" | "moored" | null {
  if (seaBuoyHit(w)) return "buoy";
  for (const m of MOORED) if (hit(w, m)) return "moored";
  return null;
}
/** 선체 상자 r이 닿는 고정물 (없으면 null) */
export function yachtObstacleAt(r: Rect): YachtObstacle | null {
  for (const k of SEA_ROCKS) {
    // 상자 안에서 타원 가운데에 가장 가까운 점이 타원 안이면 닿음
    const cx = Math.max(r.x, Math.min(k.x, r.x + r.w));
    const cy = Math.max(r.y, Math.min(k.y, r.y + r.h));
    const dx = (cx - k.x) / (k.rx + YACHT_ROCK_PAD);
    const dy = (cy - k.y) / (k.ry + YACHT_ROCK_PAD);
    if (dx * dx + dy * dy < 1) return "rock";
  }
  for (const l of SEA_FISHING_LEDGES) if (hit(r, l)) return "rock";
  const w = yachtWetObstacleAt(r);
  if (w) return w;
  for (const d of SEA_DECKS) if (hit(r, d)) return "pier";
  if (hit(r, PIER_POSTS)) return "pier";
  return null;
}
/** 12/11 먼바다 크리스마스 장식 부표에 물에 닿는 선체가 닿는지 (크리스마스 판 화면만 — 서버는 판을 모른다) */
export function openSeaXmasBuoyHit(g: YachtGeom, p: YachtPose): boolean {
  return hit(yachtWetRect(g, p), OPEN_SEA_XMAS_BUOY_BOX);
}
/** 12/11 물에 닿는 선체가 부표 몸에 겹친 넓이 (이미 겹친 배는 덜 겹치는 쪽으로만 — 부표를 뚫고 지나가지 않게) */
export function yachtBuoyDepth(g: YachtGeom, p: YachtPose): number {
  const w = yachtWetRect(g, p);
  let a = 0;
  for (const b of SEA_BUOY_BOXES) {
    const ox = Math.min(w.x + w.w, b.x + b.w) - Math.max(w.x, b.x);
    const oy = Math.min(w.y + w.h, b.y + b.h) - Math.max(w.y, b.y);
    if (ox > 0 && oy > 0) a += ox * oy;
  }
  return a;
}

/**
 * 12/10 운영자 「부둣가에서 연안 출항할 때도 그냥 이동 바로 시작하는 거지, 빨리감기해서 내보내지 마」: [연안 출항]은 칸 자리에서 바로 선장이 몬다.
 * 그래서 내 칸을 아는 연안 운전(berthN)은 마리나 안 물도 다닌다 — 금지 구역 「다른 배 칸」(마리나 전체) 대신 하나하나 막는다:
 *  - 부잔교·손가락·쉼터·광장·다리 판 (부두 — SEA_DECKS에 마리나 판이 들어 있다) · 칸 번호 말뚝 (손가락 가장자리 — 물로 조금 나온 기둥, MARINA_POST_BOXES)
 *  - 12/11 운영자 「금지 구역이 너무 많은데??」: 예전 「몸통 위쪽 물 통째」·「다른 칸 물 통째(비어 있어도)」는 없앴다 — 판·말뚝 같은 실제 물체만.
 *    다른 칸에 서 있는 배는 화면이 그 선체로 막는다 (서버는 주인이 오르지 않은 배를 몰라 판정하지 않는다)
 * 서버(실시간 yachts drive·부딪힘)·화면(운전 한 걸음)이 같은 판정. 귀항 자동 항해 길찾기(yachtHome)는 strict로 예전처럼 다른 칸 물을 피한다 (서 있는 배를 모르는 서버가 모니까)
 */
export type YachtMarinaBlock = "marinaPier" | "post" | "berth";
export const YACHT_MARINA_NORTH: Rect = { x: MARINA_AREA.x0 - 10, y: MARINA_AREA.y0 - 10, w: MARINA_AREA.x1 - MARINA_AREA.x0 + 21, h: MARINA_SPINE.y1 + 1 - (MARINA_AREA.y0 - 10) };
export const YACHT_MARINA_POSTS: readonly Rect[] = MARINA_POST_BOXES;
/** n번 칸 물 (끝 포함 상자 → 사각형) */
export function yachtBerthRect(n: number): Rect | null {
  const b = marinaBerth(n);
  return b ? { x: b.box.x0, y: b.box.y0, w: b.box.x1 - b.box.x0 + 1, h: b.box.y1 - b.box.y0 + 1 } : null;
}
const BERTH_RECTS: readonly Rect[] = MARINA_BERTHS.map((b) => yachtBerthRect(b.n)!);
/** 12/11 선체 상자 r이 걸친 다른 칸 번호 (몸통 위쪽 물이면 -1도) — 자동 항해가 거기서 시작하면 빠져나가게 */
export function yachtBerthsUnder(r: Rect, berthN: number): number[] {
  const out: number[] = [];
  if (hit(r, YACHT_MARINA_NORTH)) out.push(-1);
  for (let i = 0; i < BERTH_RECTS.length; i++) if (i + 1 !== berthN && hit(r, BERTH_RECTS[i])) out.push(i + 1);
  return out;
}

/**
 * 선체 상자 r가 닿는 연안 금지 (맵 끝·금지 구역·고정물). berthN이 있으면 그 배의 칸 — 마리나 안 물을 다니는 판정 (위 설명),
 * 없으면 예전 그대로 마리나 전체가 금지 구역 (귀항 자동 항해의 바다 길찾기 · 옛 시험). strict = 자동 항해 길찾기 (다른 칸 물·몸통 위쪽 물도 피한다)
 */
/** 12/11 allow = strict에서도 지나가도 되는 다른 칸 번호 (자동 항해가 그 칸 물 안에서 시작했을 때 — 빠져나가는 길, -1은 몸통 위쪽 물) */
export function yachtCoastBoxNoGo(r: Rect, berthN?: number, strict = false, allow?: readonly number[]): YachtNoGo["id"] | YachtObstacle | YachtMarinaBlock | "edge" | null {
  if (r.x < 8 || r.x + r.w > SEA_WIDTH - 8 || r.y + r.h > SEA_HEIGHT - 8) return "edge";
  const own = berthN !== undefined && marinaBerth(berthN) ? berthN : 0;
  for (const z of YACHT_NO_GO) {
    if (own && z.id === "marina") continue;
    // 12/12 둥근 양식장은 그림 모양 그대로 (바깥 원 · 입구 마루·다리 · 관리선 + 여유) — 상자 z.r은 겉 둘레(길찾기·안내용)
    if (z.id === "farm" ? seaFarmRectHit(r, YACHT_FARM_PAD) : hit(r, z.r)) return z.id;
  }
  if (own) {
    if (strict) {
      if (hit(r, YACHT_MARINA_NORTH) && !allow?.includes(-1)) return "marinaPier";
      for (let i = 0; i < BERTH_RECTS.length; i++) if (i + 1 !== own && !allow?.includes(i + 1) && hit(r, BERTH_RECTS[i])) return "berth";
    }
    for (const q of YACHT_MARINA_POSTS) if (hit(r, q)) return "post";
  }
  const o = yachtObstacleAt(r);
  // 마리나 안 판은 「마리나 부잔교」 (안내 문구만 다르다)
  if (o === "pier" && own && hit(r, { x: MARINA_AREA.x0, y: MARINA_AREA.y0, w: MARINA_AREA.x1 - MARINA_AREA.x0 + 1, h: MARINA_AREA.y1 - MARINA_AREA.y0 + 1 })) return "marinaPier";
  return o;
}

/** 그 배 자리에서 선체가 닿는 금지 구역·고정물 (맵 밖이면 "edge", 괜찮으면 null). berthN = 내 칸 (있으면 마리나 안 물도 다닌다 — 연안 운전) */
export function yachtNoGoAt(g: YachtGeom, p: YachtPose, berthN?: number): YachtNoGo["id"] | YachtObstacle | YachtMarinaBlock | "edge" | null {
  // 12/11 부표·매어 둔 놀거리는 물에 닿는 선체 그림 상자(뱃머리 난간·고물 발판까지)로 — 선체 상자만 보면 뱃머리가 부표를 넘어갔다
  // 12/12 둥근 양식장도 물에 닿는 선체 그림 상자로 (선체 상자만 보면 비스듬히 들이받을 때 뱃머리 난간이 둘레를 10px쯤 넘었다 — 실제 플레이)
  const w = yachtWetRect(g, p);
  return yachtCoastBoxNoGo(yachtHullRect(g, p), berthN) ?? yachtWetObstacleAt(w) ?? (seaFarmRectHit(w) ? "farm" : null);
}
export const yachtCoastOk = (g: YachtGeom, p: YachtPose, berthN?: number): boolean => yachtNoGoAt(g, p, berthN) === null;
/** 12/10 n번 칸 배의 연안 운전 판정 (칸에서 바로 몰고 나간다 — 마리나 안 물도 다닌다) */
export const yachtCoastOkFor =
  (berthN: number) =>
  (g: YachtGeom, p: YachtPose): boolean =>
    yachtNoGoAt(g, p, berthN) === null;

/** 12/10 연안 물길 부표 한 쌍 (sea SEA_CHANNEL_BUOYS — 운전 중엔 부딪힌다: yachtObstacleAt) */
export const YACHT_CHANNEL_BUOYS = SEA_CHANNEL_BUOYS;

/**
 * 연안 항해 시작 자리 (출항 물보라가 걷힐 때 · 빠른 출항이 끝나는 곳 — 칸마다 달라 같이 나가도 겹치지 않는다).
 * 12/10 마리나 6칸: 4~6번(손가락 B 동쪽)은 칸 줄 그대로 동쪽으로 곧게 나와 한 줄(x 1090 — 6번은 1~3번 줄과 띄우게 16px 위).
 * 12/10 운영자 「바로 출발」·「갇힌 느낌 없게」: 1~3번은 마리나 아래 물길(YACHT_QUICK_LANE_Y)을 1.2초 안쪽으로 미끄러져, 마리나 남동쪽 넓은 물 한 줄
 * (x 1110·1296·1484, 물높이 1346)에서 운전 시작 — 가장 큰 배도 사방으로 배 높이(82) 넘게 몰 수 있다(마리나·양식장·바위·큰 배 길과 안 겹침).
 * 어느 배의 물길도 다른 칸의 시작 자리를 지나지 않는다 (시험 yachtMarinaRoutes.test — 6칸 × 15척, 가장 큰 선체 184×82 기준)
 * 12/12 둥근 양식장(가운데 1480,1108 · 반지름 222)이 남쪽으로 커져 2·3번 자리(물높이 1346)에 걸린다 → 양식장 아래 물길(물높이 1424 — 큰 배 길 바로 위)로.
 * 2·3번은 위(양식장)·아래(큰 배 길)가 막혀 옆으로만 넓다 (3번 동쪽은 바위) · 3번 빠른 출항 물길은 2번 시작 자리를 지난다 (양식장 아래 한 줄뿐 — 시험이 이 둘만 봐준다)
 * 12/13 맵을 아래로 160px: 1번은 아래로 (물높이 1346 → 1500 — 손가락 B 동쪽 넷째 줄 앞과 큰 배 길 사이 넓은 물).
 * 12/16 손가락 B 동쪽 넷째 줄(옛 닫힌 9번 요트 칸)은 쪽배 4칸 (11~14번) — 쪽배는 연안에 안 나가지만(먼바다만) 귀항 길 계산이 칸 앞 동쪽 넓은 물 자리를 쓴다 (x 1000 · 칸 물높이)
 *  7·8번(손가락 B 서쪽 셋째·넷째 줄)은 마리나 바로 아래 넓은 물(손가락 B 쉼터 아래 · 큰 배 길 위)에 나란히 — 마리나 아래 물길 한 줄을 같이 쓰는 1~3·8번
 *  빠른 출항 물길이 이 둘을 지난다 (빠른 출항은 옛 저장·자동 항해가 막혔을 때만 — 시험이 이것만 봐준다)
 */
/** 12/13 어업지도단속선 연안 시작·귀항 들어가는 자리 x (칸 서쪽 — 같은 물높이) */
export const PATROL_ENTRY_X = 1150;
export const YACHT_COAST_STARTS: readonly YachtPose[] = [
  { x: 1110, y: 1500, f: 1 },
  { x: 1300, y: 1424, f: 1 },
  { x: 1496, y: 1424, f: 1 },
  { x: 1090, y: 1018, f: 1 },
  { x: 1090, y: 1148, f: 1 },
  { x: 1090, y: 1262, f: 1 },
  { x: 560, y: 1556, f: 1 },
  { x: 780, y: 1556, f: 1 },
];
/** 12/13 10번 어업지도단속선: 칸 서쪽 같은 물높이 (등대 데크·튜브 사이 넓은 물 — 귀항·먼바다 복귀는 여기서 고물부터 칸으로) */
export const PATROL_COAST_START: YachtPose = { x: PATROL_ENTRY_X, y: 706, f: -1 };
export function yachtCoastStart(berthN: number): YachtPose {
  if (isPatrolBerth(berthN)) return PATROL_COAST_START;
  // 12/17 해변 쪽배 계류장(15~18): 먼바다 출항 길과 같은 물길 끝 (칸 남쪽 → 동쪽 물길 → 남쪽 — DINGHY_BEACH_*)
  if (isDinghyBeachBerth(berthN)) return { x: DINGHY_BEACH_LANE_X, y: marinaBerth(berthN)!.waterY + DINGHY_BEACH_OUT + DINGHY_BEACH_SOUTH, f: 1 };
  if (isDinghyBerth(berthN)) return { x: 1000, y: marinaBerth(berthN)!.waterY, f: 1 };
  const i = Math.max(0, Math.min(YACHT_COAST_STARTS.length - 1, berthN - 1));
  return YACHT_COAST_STARTS[i];
}

// ── 운전 한 걸음 (주인 화면 — 서버는 속도·구역만 본다) ──

export type YachtMotion = { x: number; y: number; vx: number; vy: number; f: 1 | -1; o?: YachtFace };
export type YachtDriveInput = { ax: number; ay: number; run: boolean };
const approach = (v: number, to: number, dtMs: number, tau: number) => to + (v - to) * Math.exp(-dtMs / tau);

/** 12/10 운영자 「멈추면 바로 낚시」: 방향키를 놓으면 0.3초 안쪽에 멈춘다 (미끄러짐 시간 상수 ms · 이 아래 속도는 0) */
export const YACHT_STOP_TAU = 60;
const STOP_SNAP = 3;
/**
 * 한 걸음: 방향키 쪽으로 천천히 붙는 속도(무거운 배), 놓으면 짧게 미끄러지다 바로 멈춤 (12/10 — 멈추는 그 프레임에 닻이 내려간다).
 * 금지 구역에 닿으면 그 축은 멈춘다 (미끄러지듯). 뱃머리는 옆으로 일정 속도 넘게 반대로 가면 돌아선다. 돌려줌: 막혔는지
 */
/** 12/11 depth = 지금 자리가 막힌 자리일 때 얼마나 걸쳤는지 (부표 겹친 넓이 — 이보다 더 걸치는 쪽으로는 빠져나가기로 보지 않는다. 없으면 어디로든) */
export function stepYacht(m: YachtMotion, input: YachtDriveInput, dtMs: number, tier: YachtDeckTier, g: YachtGeom, ok: (p: YachtPose) => boolean = (p) => yachtCoastOk(g, p), depth?: (p: YachtPose) => number): { blocked: boolean } {
  const dt = Math.min(100, Math.max(0, dtMs));
  const len = Math.hypot(input.ax, input.ay);
  const ax = len > 1 ? input.ax / len : input.ax;
  const ay = len > 1 ? input.ay / len : input.ay;
  const pushing = len > 0.1;
  const top = yachtSailSpeed(tier, g) * (input.run ? YACHT_FULL_MUL : 1);
  m.vx = approach(m.vx, ax * top, dt, pushing ? 650 : YACHT_STOP_TAU);
  m.vy = approach(m.vy, ay * top * YACHT_VY_MUL, dt, pushing ? 650 : YACHT_STOP_TAU);
  if (Math.abs(m.vx) < STOP_SNAP && !pushing) m.vx = 0;
  if (Math.abs(m.vy) < STOP_SNAP && !pushing) m.vy = 0;
  const nx = m.x + (m.vx * dt) / 1000;
  const ny = m.y + (m.vy * dt) / 1000;
  let blocked = false;
  const P = (x: number, y: number): YachtPose => (m.o ? { x, y, f: m.f, o: m.o } : { x, y, f: m.f });
  // 12/10 지금 자리가 이미 막힌 자리면(고정물이 늘기 전 자리·시작 자리) 빠져나가게 받는다 (12/11 부표는 덜 걸치는 쪽으로만)
  const cur = P(m.x, m.y);
  const stuck = !ok(cur);
  const out = (q: YachtPose) => stuck && (!depth || depth(q) <= depth(cur) + 0.5);
  if (ok(P(nx, ny)) || out(P(nx, ny))) {
    m.x = nx;
    m.y = ny;
  } else {
    blocked = true;
    if (ok(P(nx, m.y))) m.x = nx;
    else m.vx = 0;
    if (ok(P(m.x, ny))) m.y = ny;
    else m.vy = 0;
  }
  // 뱃머리: 방향키가 반대쪽이고 그쪽으로 움직이기 시작하면 돌아선다 (선체 가운데 기준이라 자리는 그대로)
  if (pushing && Math.abs(ax) > 0.3 && Math.sign(ax) !== m.f && Math.sign(m.vx) === Math.sign(ax) && Math.abs(m.vx) > 6) m.f = m.f > 0 ? -1 : 1;
  // 12/10 위·아래 방향 (운영자 확정): 움직일 때만 — 방향키가 위아래에 더 가까우면 앞·뒷모습, 옆에 더 가까우면 옆모습, 딱 대각선이면 그대로.
  // 멈추면(속도 0 — 닻이 내려가는 그 프레임) 옆모습. 돌린 상자가 바위·부두·금지 구역에 걸리면 돌지 않는다 (돌다가 끼이지 않게 — 그 방향 그대로 몬다)
  const want = yachtWantFace(m.o, input.ax, input.ay, pushing, m.vx === 0 && m.vy === 0);
  if (want !== m.o) {
    const q: YachtPose = want ? { x: m.x, y: m.y, f: m.f, o: want } : { x: m.x, y: m.y, f: m.f };
    if (ok(q) || !ok(P(m.x, m.y))) {
      if (want) m.o = want;
      else delete m.o;
    }
  }
  return { blocked };
}

/** 12/10 운전 방향키로 원하는 위·아래 방향 (cur = 지금 · stopped = 배가 섰다). 없음 = 옆모습 */
export function yachtWantFace(cur: YachtFace | undefined, ax: number, ay: number, pushing: boolean, stopped: boolean): YachtFace | undefined {
  if (!pushing) return stopped ? undefined : cur;
  const h = Math.abs(ax);
  const v = Math.abs(ay);
  if (v > h + 0.05) return ay > 0 ? 1 : -1;
  if (h > v + 0.05) return undefined;
  return cur;
}

/** 서버가 지나온 길을 보지 않는 한 걸음 (px — 화면이 100ms마다 보내는 전속 한 걸음보다 넉넉히) */
export const YACHT_SWEEP_FREE = 16;
/** 서버: 주인이 보낸 배 자리를 받아 줄지 (dtMs = 지난번 받은 뒤). 너무 멀면 가장 먼 데까지로 줄여 준다 · 금지 구역이면 null */
/** ok = 갈 수 있는 자리 (없으면 연안 — 12/10 먼바다는 protocol openSea openSeaOk) */
/** 12/10 berthN = 연안 운전하는 배의 칸 (ok를 안 주면 그 칸 기준 연안 판정 — 마리나 안 물도 다닌다) */
export function yachtAcceptPose(g: YachtGeom, from: YachtPose, to: YachtPose, dtMs: number, ok?: (g: YachtGeom, p: YachtPose) => boolean, berthN?: number): YachtPose | null {
  const coast = !ok;
  const okFn = ok ?? ((gg: YachtGeom, p: YachtPose) => yachtCoastOk(gg, p, berthN));
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  const max = (YACHT_SPEED_MAX * Math.min(2_000, Math.max(50, dtMs))) / 1000 + 4;
  const k = d > max ? max / d : 1;
  const p: YachtPose = { x: Math.round((from.x + (to.x - from.x) * k) * 10) / 10, y: Math.round((from.y + (to.y - from.y) * k) * 10) / 10, f: to.f < 0 ? -1 : 1, ...(isYachtFace(to.o) ? { o: to.o } : {}) };
  // 12/10 칸에서 바로 몰고 나가며 마리나 안 물도 다니게 돼서: 한 번에 멀리(16px 넘게) 온 자리는 지나온 길도 본다 (부잔교·말뚝을 뛰어넘지 않게 — 화면은 100ms마다 몇 px씩 보낸다)
  const swept = (q: YachtPose) => {
    const L = Math.hypot(q.x - from.x, q.y - from.y);
    if (L <= YACHT_SWEEP_FREE) return true;
    const n = Math.ceil(L / 8);
    for (let i = 1; i < n; i++) if (!okFn(g, { ...q, x: from.x + ((q.x - from.x) * i) / n, y: from.y + ((q.y - from.y) * i) / n })) return false;
    return true;
  };
  if (okFn(g, p)) return swept(p) ? p : null;
  // 12/10 연안: 바위·부표·부두에만 걸린 자리에서 빠져나가는 중이면 받는다 (stepYacht와 같이 — 금지 구역·맵 끝·다른 칸은 그대로 막는다)
  const onlyObstacle = (q: YachtPose) => {
    const z = yachtNoGoAt(g, q, berthN);
    return z === "rock" || z === "buoy" || z === "pier" || z === "marinaPier" || z === "post" || z === "moored";
  };
  // 12/11 부표에 걸친 채면 덜 겹치는 쪽으로만 (부표를 뚫고 지나가지 않게)
  return (coast || ok === yachtCoastOk) && onlyObstacle(from) && onlyObstacle(p) && yachtBuoyDepth(g, p) <= yachtBuoyDepth(g, from) + 0.5 ? p : null;
}

// ── 출항·귀항 길 (모두의 화면에서 같은 시계로 같은 자리) ──

/** 출항 빠르기 (px/s, t초) — 전체 판은 누르자마자 아주 천천히 칸을 빠져 → 1.4초부터 조금씩 → 2.8초부터 가속 (12/11 시안 path.py의 앞 2.6초 대기를 뺌) */
// 12/11 누르는 즉시 움직인다: 첫 프레임부터 칸을 빠져나가기 시작 (예전 첫 번 2.6초·짧은 판 0.8초 칸에 서 있던 것을 뺌).
// 물보라가 덮일 때까지 가는 거리는 예전과 같다 (첫 번 앞 1.4초는 12px/s로 바로 움직이되 같은 24px · 짧은 판 앞 1.5초도 같은 거리 — 동쪽 칸 앞 양식장까지 안 간다)
function departSpeed(short: boolean, t: number): number {
  if (t < 0) return 0;
  // 짧은 판: 20px/s로 바로 움직여 1.5초에 190px/s (1.5초까지 가는 거리는 예전 0→190 곡선과 같은 약 133px)
  if (short) return 20 + 170 * Math.min(1, t / 1.5) ** 1.485;
  if (t < 1.4) return 12 + 28 * (t / 1.4) ** 4.16;
  if (t < 2.8) return 40 + (40 * (t - 1.4)) / 1.4;
  return 80 + 110 * Math.min(1, (t - 2.8) / 1.5) ** 0.8;
}
const distMemo: Record<"full" | "short", Float64Array | null> = { full: null, short: null };
const DIST_STEP = 1 / 120;
/** 출항 t초까지 간 거리 (미리 쌓은 표) */
export function yachtDepartDist(short: boolean, t: number): number {
  const k = short ? "short" : "full";
  let tab = distMemo[k];
  if (!tab) {
    const n = Math.ceil(12 / DIST_STEP) + 2;
    tab = new Float64Array(n);
    for (let i = 1; i < n; i++) tab[i] = tab[i - 1] + departSpeed(short, (i - 0.5) * DIST_STEP) * DIST_STEP;
    distMemo[k] = tab;
  }
  const f = Math.max(0, t) / DIST_STEP;
  const i = Math.min(tab.length - 2, Math.floor(f));
  return tab[i] + (tab[i + 1] - tab[i]) * Math.min(1, f - i);
}
export const yachtDepartSpeed = departSpeed;

/**
 * 출항 길 꺾은선 (칸마다): 뱃머리 쪽으로 칸을 빠져 → (윗줄 1~3번) 남쪽으로 마리나 아래 물길까지 → 뱃머리 쪽.
 * 손가락 B 동쪽 칸(4~6)은 바로 탁 트인 앞바다라 뱃머리 쪽으로 곧게
 */
function departLegs(base: YachtPose, berthN: number): { dx: number; dy: number; len: number }[] {
  const f = base.f;
  // 12/13 어업지도단속선 (먼바다 출항 연출): 서쪽으로 칸을 빠져 → 남쪽 넓은 물 (서쪽 곧게 가면 잠수 정류장·튜브 쪽)
  if (isPatrolBerth(berthN)) return [{ dx: f, dy: 0, len: 110 }, { dx: 0, dy: 1, len: Infinity }];
  // 12/16 해변 쪽배 계류장 (판 남쪽에 나란히 — 옆 칸 배가 동쪽에 있다): 남쪽으로 빠져 → 동쪽 물길(유령선 자리와 선착장 끝 데크 사이)까지 → 남쪽으로 조금 (그 뒤는 물보라)
  if (isDinghyBeachBerth(berthN))
    return [
      { dx: 0, dy: 1, len: DINGHY_BEACH_OUT },
      { dx: 1, dy: 0, len: Math.max(0, DINGHY_BEACH_LANE_X - base.x) },
      { dx: 0, dy: 1, len: DINGHY_BEACH_SOUTH },
    ];
  // 12/10 마리나 6칸: 4~6번(손가락 B 동쪽)은 칸 줄 그대로 동쪽으로 곧게 (칸 줄 사이에 물길 부표 — 비스듬히 가면 부표를 지난다)
  if (yachtOpenBerth(berthN)) return [{ dx: f, dy: 0, len: Infinity }];
  // 12/13 3·7·8번: 마리나 안 빈 물길(yachtMarinaExit)을 따라 서쪽 빈 물까지 → 남쪽 물길까지 → 동쪽 (서쪽은 맵 끝이 가깝다)
  const ex = yachtMarinaExit(base, berthN);
  if (ex) {
    const pts = [...ex.slice(0, -1), { x: ex[ex.length - 1].x, y: Math.max(base.y, YACHT_MARINA_EXIT_Y) }];
    const legs: { dx: number; dy: number; len: number }[] = [];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      const L = Math.hypot(dx, dy);
      if (L > 0.01) legs.push({ dx: dx / L, dy: dy / L, len: L });
    }
    legs.push({ dx: 1, dy: 0, len: Infinity });
    return legs;
  }
  // 1~3번(윗줄): 뱃머리 쪽으로 칸을 빠져 → 빈 물을 따라 남쪽 물길까지 → 뱃머리 쪽 (물보라가 덮기 전에 남쪽 물길까지 가지 않는다)
  const out = 24;
  const south = Math.max(0, YACHT_MARINA_EXIT_Y - base.y);
  return [
    { dx: f, dy: 0, len: out },
    { dx: 0, dy: 1, len: south },
    { dx: f, dy: 0, len: Infinity },
  ];
}
function alongLegs(base: YachtPose, legs: { dx: number; dy: number; len: number }[], d: number): { x: number; y: number } {
  let x = base.x;
  let y = base.y;
  let left = d;
  for (const L of legs) {
    const n = Math.hypot(L.dx, L.dy) || 1;
    const s = Math.min(left, L.len);
    x += (L.dx / n) * s;
    y += (L.dy / n) * s;
    left -= s;
    if (left <= 0) break;
  }
  return { x, y };
}

/** 출항 중 배 자리 (t = 출항 단계 시작부터 초). cover 뒤로는 연안 시작 자리 */
/** 12/10 open = [먼바다로] (덮인 뒤 자리는 먼바다 시작 자리 — protocol openSea) */
/** 12/10 start = 서버가 정한 먼바다 시작 자리 (칸 자리에 다른 배가 떠 있으면 다른 자리 — protocol yachtMeet openSeaStartFree · 표 sl.st) */
export function yachtDepartPose(base: YachtPose, berthN: number, short: boolean, t: number, open = false, start?: YachtPose | null): YachtPose {
  const T = short ? YACHT_DEPART_T.short : YACHT_DEPART_T.full;
  if (t >= T.cover) return open ? (start ?? openSeaStart(berthN)) : yachtCoastStart(berthN);
  const legs = departLegs(base, berthN);
  const d = yachtDepartDist(short, t);
  let p = alongLegs(base, legs, d);
  // 12/12 둥근 양식장이 4~6번 물길 앞까지 커져 — 물보라가 덮기 전 양식장 앞에서 멈춘다 (가장 큰 선체 기준)
  if (farmHullHit(p)) {
    let lo = 0;
    let hi = d;
    for (let i = 0; i < 16; i++) {
      const m = (lo + hi) / 2;
      if (farmHullHit(alongLegs(base, legs, m))) hi = m;
      else lo = m;
    }
    p = alongLegs(base, legs, lo);
  }
  return { x: p.x, y: p.y, f: base.f };
}

const ease = (k: number) => {
  const u = Math.max(0, Math.min(1, k));
  return 1 - (1 - u) ** 3;
};
/** 12/16 해변 쪽배 계류장 출항 길: 남쪽으로 빠지는 거리 · 동쪽 물길 배 가운데 x (유령선 자리 끝 722 ~ 선착장 끝 데크 812 가운데) · 물길에서 남쪽으로 더 가는 거리 (마리나 몸통 870 앞에서 멈춤) */
export const DINGHY_BEACH_OUT = 50;
export const DINGHY_BEACH_LANE_X = 766;
export const DINGHY_BEACH_SOUTH = 130;
/** 귀항 때 칸 앞에서 뒤로 들어오기 시작하는 자리 (뱃머리 쪽으로 이만큼 — 가운데 물길 칸은 짧게) */
export function yachtApproachPose(dock: YachtPose, berthN: number): YachtPose {
  // 12/16 해변 쪽배 계류장: 칸 바로 남쪽에서 북쪽으로 들어온다 (옆 칸 배를 지나지 않게)
  if (isDinghyBeachBerth(berthN)) return { x: dock.x, y: dock.y + DINGHY_BEACH_OUT, f: dock.f };
  const b = marinaBerth(berthN);
  // 12/10 1번(손가락 A 서쪽)은 맵 서쪽 끝이 가까워 조금만
  const k = b && b.finger === 1 && b.side === "E" ? 90 : b && b.finger === 0 && b.side === "W" ? 14 : 30;
  return { x: dock.x + dock.f * k, y: dock.y, f: dock.f };
}
/**
 * 귀항 중 배 자리 (t = 귀항 단계 시작부터 초, from = 귀항을 누른 때 배 자리, dock = 칸 정박 자리):
 * 물보라가 덮일 때까지는 뱃머리 쪽으로 천천히 돌아 나가고, 덮이면 칸 앞으로 → dock 때까지 뒤로 천천히 들어와 닿는다
 */
export function yachtReturnPose(from: YachtPose, dock: YachtPose, berthN: number, short: boolean, t: number): YachtPose {
  const T = short ? YACHT_RETURN_T.short : YACHT_RETURN_T.full;
  if (t < T.cover) {
    const s = Math.min(t, T.cover);
    const d = 34 * s - 4 * s * s;
    return { x: from.x + from.f * d, y: from.y + s * 6, f: from.f };
  }
  const a = yachtApproachPose(dock, berthN);
  if (t >= T.dock) return dock;
  const k = ease((t - T.cover) / (T.dock - T.cover));
  return { x: a.x + (dock.x - a.x) * k, y: a.y + (dock.y - a.y) * k, f: dock.f };
}

// ── 12/10 빠른 출항·귀항 (연안 — 연출 없음) ──
// 운영자 「연안 항해는 바로 앞바다 나가는 건데 무슨 애니메이션이 필요해」·「화면 어둡게 순간이동 대신 물길을 따라 미끄러져」·
// 12/10 「출항·귀항할 때 딜레이가 너무 심함, 바로 출발」: 누르는 즉시 칸에서 빠져나와 1초 안쪽에 운전 (안내·물보라·카드 없이 배만 움직임).
//  - 칸 4~6 (손가락 B 동쪽): 바로 앞이 앞바다 → 뱃머리 쪽으로 곧게 (연안 시작 자리가 같은 줄).
//  - 칸 1~3 (윗줄): 칸에서 뱃머리 쪽으로 조금 (손가락 끝 쉼터를 비키게) → 아래 빈 물을 따라 남쪽으로 마리나 아래 물길 → 동쪽 → 넓은 물 시작 자리.
//    (배는 돌지 않고 좌우만 뒤집힌다 — 12/10 마리나 6칸: 남쪽 빈 물에는 칸이 없어 다른 배를 지나지 않는다. 길이 약 1,500px도 1.2초 안쪽 — 천천히 붙었다 천천히 선다)
//  - 귀항도 즉시: 지금 자리 → 시작 자리 → 출항 길을 거꾸로 → 칸 (멀어도 1.2초 안쪽).

/** 물길을 미끄러지는 빠르기 (px/s) · 걸리는 시간 범위 (초) */
const QUICK_SPEED = 1300;
const QUICK_DEPART_DUR: [number, number] = [0.5, 1.2];
const QUICK_RETURN_DUR: [number, number] = [0.6, 1.2];
/** 12/10 1~3번 칸이 마리나 아래를 지나는 물길 물높이 (가장 큰 선체도 마리나 둘레·시작 자리 줄과 안 닿고 큰 배 길 바로 위). 12/13 맵을 아래로 160px — 1430 → 1590 */
export const YACHT_QUICK_LANE_Y = 1590;
/** 바로 앞이 탁 트인 앞바다인 칸 (손가락 B 동쪽 4~6 — 뱃머리 쪽으로 미끄러져 나가면 연안) */
export const yachtOpenBerth = (berthN: number): boolean => {
  const b = marinaBerth(berthN);
  // 12/13 어업지도단속선 칸(10번)도 바로 앞(서쪽)이 트인 물 — 같은 물높이로 곧게 나가고 고물부터 들어온다
  return !!b && ((b.finger === 1 && b.side === "E") || b.finger === 2);
};
/** 마리나 아래 물길의 물높이 y (손가락 끝 쉼터 아래 · 지나가는 큰 배 길 위) */
export const YACHT_MARINA_EXIT_Y = MARINA_AREA.y1 + 88;

/**
 * 12/13 마리나 9칸: 손가락 B 서쪽에 칸이 셋(3번 윗줄 · 7·8번 셋째·넷째 줄)이라 그 줄 배는 곧게 남쪽으로 못 빠진다 → 서쪽 빈 물길로.
 *  - 서쪽 빈 물길 x = 손가락 A 쉼터 동쪽 끝 ~ 7·8번 칸 서쪽 끝 가운데 (배 가운데 — 가장 큰 선체 옆모습도 양쪽 25px 넘게 빈다)
 *  - 3번은 칸에서 뱃머리 쪽(서쪽)으로 조금 → 바로 아래 빈 줄(둘째 줄 — 3번 배가 빠지는 길이라 칸을 두지 않았다)까지 내려가 → 서쪽 빈 물길 → 남쪽
 *  - 7·8번은 칸에서 곧게 서쪽 빈 물길까지 → 남쪽
 */
export const YACHT_MARINA_POOL_X = Math.round((MARINA_RESTS[0].x1 + (MARINA_FINGERS[1].x0 - 1 - MARINA_SLOT_LEN)) / 2);
/** 12/13 3번 칸 바로 아래 빈 줄(손가락 B 서쪽 둘째 줄) 물높이 — 위(2·3번 칸 배)·아래(7번 칸 배) 가운데 */
export const YACHT_MARINA_BAND_Y = MARINA_ROW0 + MARINA_PITCH + 104;
/** 같은 손가락·같은 쪽 아래 줄에 칸이 있는 윗줄 칸 · 그 아래 줄 칸 (손가락 B 서쪽 — 3·7·8번) */
const poolBerth = (berthN: number): "top" | "low" | null => {
  const b = marinaBerth(berthN);
  if (!b || yachtOpenBerth(berthN)) return null;
  if (b.row > 0) return "low";
  return MARINA_BERTHS.some((o) => o.finger === b.finger && o.side === b.side && o.row > b.row) ? "top" : null;
};
/** 12/13 3·7·8번 칸 → 마리나 아래 물길(YACHT_QUICK_LANE_Y)까지 마리나 안 물길 (꺾이는 점들 — 마지막이 물길 위). 다른 칸은 null (예전 그대로) */
export function yachtMarinaExit(home: YachtPose, berthN: number): YachtPose[] | null {
  const k = poolBerth(berthN);
  if (!k) return null;
  const x = YACHT_MARINA_POOL_X;
  if (k === "low") return [home, { x, y: home.y, f: home.f }, { x, y: YACHT_QUICK_LANE_Y, f: home.f }];
  const a: YachtPose = { x: home.x + home.f * 24, y: home.y, f: home.f };
  return [home, a, { x: a.x, y: YACHT_MARINA_BAND_Y, f: home.f }, { x, y: YACHT_MARINA_BAND_Y, f: home.f }, { x, y: YACHT_QUICK_LANE_Y, f: home.f }];
}

/** 빠른 출항 물길 (칸 자리 → 연안 시작 자리, 꺾이는 점들) */
export function yachtQuickRoute(home: YachtPose, berthN: number): YachtPose[] {
  const end = yachtCoastStart(berthN);
  // 12/17 해변 쪽배 계류장: 칸 남쪽으로 빠져 → 동쪽 물길 → 남쪽 연안 시작 자리 (귀항은 거꾸로 — 칸 바로 남쪽에서 북쪽으로 들어온다)
  if (isDinghyBeachBerth(berthN)) {
    const a = yachtApproachPose(home, berthN);
    return [home, a, { x: end.x, y: a.y, f: 1 }, end];
  }
  // 열린 칸: (12/10 6번은 칸 안에서 16px 위로 — 1~3번 시작 자리 줄과 띄운다) → 뱃머리 쪽으로 곧게 마리나 밖 → 연안 시작 자리
  if (yachtOpenBerth(berthN)) return [home, { x: home.x, y: end.y, f: home.f }, end];
  // 12/13 3·7·8번: 서쪽 빈 물길로 마리나 아래 물길까지 → 시작 자리 쪽 → 시작 자리
  const ex = yachtMarinaExit(home, berthN);
  if (ex) {
    const lx = ex[ex.length - 1].x;
    return [...ex, { x: end.x, y: YACHT_QUICK_LANE_Y, f: end.x >= lx ? 1 : -1 }, end];
  }
  // 손가락 끝 쉼터(손가락 양옆 18px)를 비키게 뱃머리 쪽으로 (12/10 1번 칸도 24 — 쉼터와 12px 띄우고 맵 끝까지 10px) → 남쪽으로 마리나 아래 물길 → 동쪽 → 시작 자리
  const slide = 24;
  const p1: YachtPose = { x: home.x + home.f * slide, y: home.y, f: home.f };
  const p2: YachtPose = { x: p1.x, y: YACHT_QUICK_LANE_Y, f: home.f };
  const p3: YachtPose = { x: end.x, y: YACHT_QUICK_LANE_Y, f: 1 };
  return [home, p1, p2, p3, end];
}
/** 빠른 출항이 끝나는 자리 (운전을 시작하는 곳) */
export function yachtQuickStart(home: YachtPose, berthN: number): YachtPose {
  const r = yachtQuickRoute(home, berthN);
  return r[r.length - 1];
}
/**
 * 12/10 운영자 「보트 타고 양식장 뚫어 버리는데?」 → 저절로 미끄러지는 길(빠른 귀항 · 먼바다로 넘어가기)이 양식장을 지나지 않게.
 * 배 자리(선체 가운데·물높이) 기준으로 본 양식장 둘레: 금지 구역 「양식장 둘레」(YACHT_NO_GO farm)에 가장 큰 선체 반 폭·높이와 여유 6을 더한 곳
 * (배마다 선체가 달라도 화면·서버가 같은 길을 그리게 가장 큰 선체로 — 양식장 크기는 seaFarm 상수를 따라간다)
 */
const HULL_MAX = Object.values(YACHT_GEOM_RAW).reduce((a, g) => ({ hw: Math.max(a.hw, g.hb[2] / 2), h: Math.max(a.h, g.hb[3]) }), { hw: 0, h: 0 });
const FARM_PAD = YACHT_FARM_PAD;
export const YACHT_FARM_ROUTE_BOX = {
  x0: SEA_FARM_X0 - FARM_PAD - HULL_MAX.hw - 6,
  x1: SEA_FARM_X0 + SEA_FARM_W + FARM_PAD + HULL_MAX.hw + 6,
  y0: SEA_FARM_Y0 - FARM_PAD - 6,
  y1: SEA_FARM_Y0 + SEA_FARM_H + FARM_PAD + HULL_MAX.h + 6,
} as const;
/** 선분 a→b가 상자를 지나는지 (Liang–Barsky) */
function segHitsBox(a: { x: number; y: number }, b: { x: number; y: number }, r: { x0: number; x1: number; y0: number; y1: number }): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const [p, q] of [
    [-dx, a.x - r.x0],
    [dx, r.x1 - a.x],
    [-dy, a.y - r.y0],
    [dy, r.y1 - a.y],
  ] as const) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}
/**
 * 12/12 배 자리 p에 선 가장 큰 선체(+ 옆 여유 14 · 위아래 6)가 둥근 양식장 몸(+ 3)에 닿는지 — 저절로 가는 길 판정 (배마다 선체가 달라도 같은 길).
 * 옆 여유 14 = 뱃머리 난간·고물 발판까지 (물 닿는 선체 그림이 선체 상자보다 앞뒤로 최대 12 — 실제 플레이에서 뱃머리가 둘레에 걸쳐 보였다)
 */
const farmHullHit = (p: { x: number; y: number }): boolean => seaFarmRectHit({ x: p.x - HULL_MAX.hw - 14, y: p.y - HULL_MAX.h - 6, w: HULL_MAX.hw * 2 + 28, h: HULL_MAX.h + 12 }, FARM_PAD);
/** 곧은 길 a→b가 양식장 몸에 닿는지 (4px마다) */
function segHitsFarm(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
  for (let i = 0; i <= n; i++) if (farmHullHit({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return true;
  return false;
}
/**
 * 지금 자리 → 연안 시작 자리 곧은 길이 양식장에 닿으면 서쪽으로 돌아간다: 같은 높이로 둘레 서쪽 밖까지 → (시작 자리가 동쪽이면) 둘레 남쪽 밖(양식장 아래 물길)까지 내려가 → 시작 자리.
 * 같은 높이로 옆으로만 가는 동안은 지금 자리(금지 구역 밖)와 같은 줄이라 양식장에 닿지 않는다.
 * 12/12 둥근 양식장: 닿는지는 모양 그대로 (상자는 돌아갈 자리만) · 입구 마루 동쪽 물(등대 데크와 사이)에 있으면 먼저 입구 마루 위 끝 위로 올라가 서쪽으로
 */
export function yachtFarmDetour(from: YachtPose, to: YachtPose): YachtPose[] {
  if (!segHitsFarm(from, to)) return [];
  const B = YACHT_FARM_ROUTE_BOX;
  const out: YachtPose[] = [];
  let cur: YachtPose = from;
  const northY = SEA_FARM_Y0 - FARM_PAD - 1;
  if (cur.x > B.x0 && cur.y > northY && cur.y < SEA_FARM_C.y && segHitsFarm(cur, { ...cur, x: B.x0 - 2 })) {
    // 관리선 동쪽 좁은 물(작은 배만)에서는 관리선 동쪽으로 비켜 올라간다 (12/12 74 = 작은 배 물 닿는 선체 반 폭 65 + 여유 — 뱃머리 난간이 관리선에 걸치지 않게)
    const bx = SEA_FARM_BOAT.x1 + FARM_PAD + 74;
    if (cur.y > SEA_FARM_BOAT.y0 && cur.x > SEA_FARM_BOAT.x0 - 60 && cur.x < bx) {
      cur = { x: bx, y: cur.y, f: 1 };
      out.push(cur);
    }
    cur = { x: cur.x, y: northY, f: cur.f };
    out.push(cur);
  }
  // 양식장 남동쪽(아래 물길 위)에서는 먼저 아래 물길 높이로 내려가 서쪽으로
  if (cur.x > B.x0 && cur.y >= SEA_FARM_C.y && cur.y < B.y1 + 2 && segHitsFarm(cur, { ...cur, x: B.x0 - 2 })) {
    cur = { x: cur.x, y: B.y1 + 2, f: cur.f };
    out.push(cur);
  }
  const xw = Math.min(cur.x, B.x0 - 2);
  const w: YachtPose = { x: xw, y: cur.y, f: xw < cur.x ? -1 : cur.f };
  out.push(w);
  if (to.x <= xw && !segHitsFarm(w, to)) return out;
  out.push({ x: xw, y: Math.max(cur.y, B.y1 + 2), f: w.f });
  return out;
}
/** 빠른 귀항 물길 (지금 자리 → 연안 시작 자리 → 출항 길을 거꾸로 → 칸). 12/10 지금 자리에서 시작 자리로 가는 길이 양식장을 지나면 돌아간다 */
export function yachtQuickReturnRoute(from: YachtPose, home: YachtPose, berthN: number): YachtPose[] {
  const out = yachtQuickRoute(home, berthN);
  const back = [...out].reverse();
  // 칸 줄 안(마지막 두 구간)은 뒤로 들어가 닿는다 — 뱃머리는 칸 자리 쪽 그대로
  return [from, ...yachtFarmDetour(from, back[0]), ...back.map((p, i) => (i >= back.length - 3 ? { ...p, f: home.f } : p))];
}
const routeLen = (r: readonly YachtPose[]) => r.reduce((t, p, i) => (i ? t + Math.hypot(p.x - r[i - 1].x, p.y - r[i - 1].y) : 0), 0);
const durOf = (len: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, len / QUICK_SPEED));
/** 빠른 출항·귀항에 걸리는 시간 (초) */
export const yachtQuickDepartDur = (home: YachtPose, berthN: number): number => durOf(routeLen(yachtQuickRoute(home, berthN)), QUICK_DEPART_DUR);
export const yachtQuickReturnDur = (from: YachtPose, home: YachtPose, berthN: number): number => durOf(routeLen(yachtQuickReturnRoute(from, home, berthN)), QUICK_RETURN_DUR);
const easeIO = (k: number) => {
  const u = Math.max(0, Math.min(1, k));
  return u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
};
/** 물길 위 자리 (k = 0..1 — 지나간 거리 비율). 뱃머리: 가로로 움직이는 구간은 가는 쪽, 세로 구간은 그 점의 f */
function alongRoute(r: readonly YachtPose[], k: number): YachtPose {
  const L = routeLen(r);
  let left = L * k;
  for (let i = 1; i < r.length; i++) {
    const a = r[i - 1];
    const c = r[i];
    const seg = Math.hypot(c.x - a.x, c.y - a.y);
    if (left <= seg || i === r.length - 1) {
      const u = seg > 0 ? Math.min(1, left / seg) : 1;
      return { x: a.x + (c.x - a.x) * u, y: a.y + (c.y - a.y) * u, f: c.f };
    }
    left -= seg;
  }
  return r[r.length - 1];
}
/** 빠른 출항 중 배 자리 (t = 출항 단계 시작부터 초) */
export function yachtQuickDepartPose(home: YachtPose, berthN: number, t: number): YachtPose {
  return alongRoute(yachtQuickRoute(home, berthN), easeIO(t / yachtQuickDepartDur(home, berthN)));
}
/** 빠른 귀항 중 배 자리 (t = 귀항 단계 시작부터 초, from = 귀항을 누른 때 자리, home = 칸 정박 자리) */
export function yachtQuickReturnPose(from: YachtPose, home: YachtPose, berthN: number, t: number): YachtPose {
  const d = yachtQuickReturnDur(from, home, berthN);
  if (t >= d) return home;
  return alongRoute(yachtQuickReturnRoute(from, home, berthN), easeIO(t / d));
}

/** 바다에서 다른 바다로 (연안 ↔ 먼바다, fr) 출항 중 배 자리: 물보라가 덮일 때까지 지금 자리에서 뱃머리 쪽으로, 덮이면 그 바다 시작 자리 */
/** 12/10 g = 그 배 자리표 (있으면 연안에서 나아가다 마리나 판·다른 칸·고정물 앞에서 멈춘다 — 칸에서 바로 몰고 나와 마리나 안에서 [먼바다로]를 눌러도 겹치지 않게) */
export function yachtHopPose(from: YachtPose, berthN: number, short: boolean, t: number, open: boolean, start?: YachtPose | null, g?: YachtGeom | null): YachtPose {
  const T = short ? YACHT_HOP_T.short : YACHT_HOP_T.full;
  if (t >= T.cover) return open ? (start ?? openSeaStart(berthN)) : yachtCoastStart(berthN);
  // 12/11 누르는 즉시 앞으로 치고 나간다 (물보라가 덮일 때까지 75px 안팎 — 예전 7.4초 동안 가던 만큼 · 양식장·섬 둘레로 파고들지 않게)
  const s = Math.max(0, t);
  let d = 24 * s + 16 * s * s;
  // 12/10 양식장 옆에서 그쪽으로 나가면 양식장 둘레 앞에서 멈춘다 (연안에서만 — 먼바다는 따로 된 자리). 12/12 둥근 양식장 모양 그대로 (가장 큰 선체 기준)
  {
    let k = 0;
    while (k < d && !farmHullHit({ x: from.x + from.f * Math.min(d, k + 2), y: from.y })) k += 2;
    d = Math.min(d, k);
  }
  const side: YachtPose = { x: from.x, y: from.y, f: from.f };
  if (g && yachtCoastOk(g, side, berthN)) {
    let k = 0;
    while (k < d && yachtCoastOk(g, { ...side, x: from.x + from.f * Math.min(d, k + 2) }, berthN)) k += 2;
    d = Math.min(d, k);
  }
  return { x: from.x + from.f * d, y: from.y, f: from.f };
}

/** 지금 단계에서 다음 단계로 넘어가는 시각 (ms — 서버가 이때 상태를 바꾼다). sail은 끝이 없다(null). quickSec = 빠른 출항·귀항(q)에 걸리는 시간 (yachtQuickDepartDur·ReturnDur) */
export function yachtPhaseEnd(v: { ph: YachtSailPhase; t0: number; s?: boolean; q?: boolean; fr?: boolean }, quickSec = 1): number | null {
  // 12/10 warn은 옛 저장에서만 (지금은 누르는 즉시 depart — 남아 있으면 바로 넘긴다)
  if (v.ph === "warn") return v.t0;
  // 12/11 바다에서 바로 다른 바다로(fr)는 짧은 표 (YACHT_HOP_T)
  if (v.ph === "depart") return v.t0 + (v.q ? quickSec : (v.fr ? (v.s ? YACHT_HOP_T.short : YACHT_HOP_T.full) : v.s ? YACHT_DEPART_T.short : YACHT_DEPART_T.full).end) * 1000;
  if (v.ph === "return") return v.t0 + (v.q ? quickSec : (v.s ? YACHT_RETURN_T.short : YACHT_RETURN_T.full).end) * 1000;
  return null;
}

/** 손님이 스스로 내릴 수 없는 때 (출항 뒤 — 칩 [내려 달라고 하기]로 선장에게 말한다) */
export const yachtSailLocked = (v: Pick<YachtSailView, "ph"> | null | undefined): boolean => !!v && v.ph !== "warn";
/**
 * 12/10 닻 자동: 배가 멈추면 저절로 닻을 내린다 (낚시 가능) — 다시 몰면 저절로 올린다.
 * 12/10 운영자 「멈추면 바로 낚시할 수 있게」: 기다리지 않고 속도가 0이 된 그 프레임에 (방향키를 놓으면 0.3초 안쪽에 멈춘다 — YACHT_STOP_TAU)
 */
export const YACHT_AUTO_ANCHOR_MS = 0;
/** 낚시할 수 있는 때 (닻을 내리고 멈춤) */
export const yachtSailFishable = (v: Pick<YachtSailView, "ph" | "anc"> | null | undefined): boolean => !v || (v.ph === "sail" && v.anc === true);

/**
 * 12/10 운영자 「배 끝에 왔는데 왜 내리기가 없음?」 — [연안 출항]이 칸 자리에서 바로 운전이라, 칸을 안 떠났거나 칸에 다시 몰고 들어와 멈춰도 「항해 중」이라 트랩이 접혀 있었다.
 * → 연안 운전 중 배가 내 칸 정박 자리 가까이(옆모습 · 가로 YACHT_BERTH_DOCK_TOL.x · 세로 .y 안)에서 YACHT_BERTH_DOCK_MS 넘게 서 있으면 그 자리에서 정박 (연출 없음 · 트랩 펼침 · 4시간 귀항 끝 · 손님은 그대로).
 * 출항 직후 바로 되돌아가지 않게: 칸을 한 번 벗어났거나(정박 자리에서 YACHT_BERTH_ARM_PX 넘게) 선장이 키를 놓았을 때만 (화면이 보낸다 — 서버는 자리·멈춘 시간을 다시 본다)
 */
export const YACHT_BERTH_DOCK_TOL = { x: 12, y: 10 } as const;
export const YACHT_BERTH_DOCK_MS = 1_500;
export const YACHT_BERTH_ARM_PX = 24;
/** 배 자리 p가 정박 자리 home 가까이(내 칸 자리)인지 */
export const yachtAtBerth = (home: YachtPose, p: YachtPose): boolean => !p.o && Math.abs(p.x - home.x) <= YACHT_BERTH_DOCK_TOL.x && Math.abs(p.y - home.y) <= YACHT_BERTH_DOCK_TOL.y;
/** 정박 자리에서 칸을 벗어났다고 볼 만큼 멀어졌는지 */
export const yachtLeftBerth = (home: YachtPose, p: YachtPose): boolean => Math.hypot(p.x - home.x, p.y - home.y) > YACHT_BERTH_ARM_PX;

/** 칸 길이를 넘는 배는 없다 (시험용 상수) */
export const YACHT_MAX_HULL = MARINA_SLOT_LEN;

// ── 안내 문구 ──
/**
 * 12/11 선장 [출항]·[먼바다로]·[연안으로](ySail)를 서버가 못 받은 까닭 (선장에게만 ySailNo — 화면은 먼저 시작한 연출을 바로 거두고 이 까닭을 알린다).
 * wait 너무 잦음 · notOwner 서버가 아는 내 배가 없음(다시 이어진 직후 등) · depart 이미 출항 중 · return 귀항 중 · same 이미 그 바다 · none 배 자리를 모름
 */
export const YACHT_SAIL_DENY = ["wait", "notOwner", "depart", "return", "same", "none"] as const;
export type YachtSailDeny = (typeof YACHT_SAIL_DENY)[number];
export const isYachtSailDeny = (v: unknown): v is YachtSailDeny => typeof v === "string" && (YACHT_SAIL_DENY as readonly string[]).includes(v);
/** 그 까닭 알림 (pc · 폰 한 줄) */
export const YACHT_SAIL_DENY_TEXT: Record<YachtSailDeny, { pc: string; touch: string }> = {
  wait: { pc: "너무 빨리 눌렀어요. 잠깐 뒤 다시 눌러 주세요.", touch: "잠깐 뒤 다시 눌러 주세요" },
  notOwner: { pc: "배 정보를 다시 받는 중이에요. 잠시 뒤 다시 눌러 주세요.", touch: "배 정보를 받는 중 · 다시 눌러 주세요" },
  depart: { pc: "이미 출항하는 중이에요.", touch: "이미 출항하는 중이에요" },
  return: { pc: "귀항 중이라 출항할 수 없어요.", touch: "귀항 중이라 출항할 수 없어요" },
  same: { pc: "이미 그 바다에 있어요.", touch: "이미 그 바다에 있어요" },
  none: { pc: "지금은 출항할 수 없어요.", touch: "지금은 출항할 수 없어요" },
};
export const YACHT_ANCHOR_UP_STOP = "배가 움직여서 낚시를 잠깐 멈췄어요. 배가 멈추면 자동 낚시는 저절로 이어져요.";
export const YACHT_CAPTAIN_GONE = "선장님이 떠나서 배가 돌아왔어요";
/** 12/10 연안에서 선장이 나갔다 — 서버가 자동 항해로 칸까지 몬다 (손님 화면 알림) */
export const YACHT_CAPTAIN_GONE_NAV = "선장님이 떠나서 배가 마리나로 돌아가요";
export const YACHT_IDLE_FREED = "선장님이 5분 넘게 자리를 비워서 선착장으로 돌아왔어요.";
/** 12/10 4시간 귀항 (칩 안내 · 알림) */
export const YACHT_BACK_SOON_CAPTAIN = "5분 뒤 마리나로 돌아가요";
export const YACHT_BACK_SOON_GUEST = "5분 뒤 귀항해요";
export const YACHT_STAY_BTN = "좀 더 머물기";
export const YACHT_STAY_DONE = "4시간 더 머물러요.";
export const YACHT_AUTO_BACK = "4시간이 지나 마리나로 돌아가요.";
/** 12/16 그 배의 자동 귀항 시간 · [좀 더 머물기]로 더하는 시간 · 문구 (쪽배 2시간 — protocol dinghy) */
export const yachtSailLimitMs = (d: string): number => (isDinghyDesign(d) ? DINGHY_SAIL_LIMIT_MS : YACHT_SAIL_LIMIT_MS);
export const yachtStayAddMs = (d: string): number => (isDinghyDesign(d) ? DINGHY_STAY_ADD_MS : YACHT_STAY_ADD_MS);
export const yachtStayDoneText = (d: string): string => (isDinghyDesign(d) ? DINGHY_STAY_DONE : YACHT_STAY_DONE);
export const yachtAutoBackText = (d: string): string => (isDinghyDesign(d) ? DINGHY_AUTO_BACK : YACHT_AUTO_BACK);
export const yachtStayHours = (d: string): number => Math.round(yachtStayAddMs(d) / 3_600_000);
export const YACHT_NO_GO_TEXT: Record<YachtNoGo["id"] | YachtObstacle | YachtMarinaBlock | "edge", string> = {
  rock: "바위예요. 돌아서 가요.",
  buoy: "부표예요. 비켜서 가요.",
  pier: "부두예요. 배는 들어갈 수 없어요.",
  shore: "물이 얕아요. 배는 더 들어갈 수 없어요.",
  moored: "매어 둔 놀거리예요. 비켜서 가요.",
  marina: "마리나 안이에요. [귀항]을 누르면 내 칸으로 들어가요.",
  marinaPier: "부잔교예요. 배는 들어갈 수 없어요.",
  post: "말뚝이에요. 비켜서 가요.",
  berth: "다른 배 칸이에요. 배는 들어갈 수 없어요.",
  farm: "양식장이에요. 배는 들어갈 수 없어요.",
  lane: "지나가는 큰 배 길이에요.",
  ghost: "여기는 배를 댈 수 없어요.",
  edge: "더는 못 가요.",
};
