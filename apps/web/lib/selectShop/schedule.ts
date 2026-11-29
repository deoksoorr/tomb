import "server-only";
import type { MapId } from "@tomb/protocol";
import { bungeoSpotOf, bungeoWindow, isBungeoDay } from "../bungeo/schedule";
import { cartSeedSecret } from "../carts/seed";
import { CART_CALL_LATE_MS, cartNextCheck, type CartView } from "../carts/view";
import { addDays, dayStartMs, gameDay, weekOfDay } from "../gameDay";
import { SELECT_BUY_RADIUS, SELECT_COPY } from "./cart";

export * from "./cart";

// 11/29 비밀 수레 「밤의 셀렉트숍」 일정 (서버 전용 — 화면은 GET /api/selectshop?view=1로 지금 상태만 받는다. 시험 cart.test).
//  - 언제: 게임 날짜마다 30% 확률로 하루 한 번, 밤 8시 ~ 새벽 1시 사이 무작위 1시간 30분 (게임 날짜는 새벽 5시에 바뀌어 같은 하루 안).
//    한 주(월요일 새벽 5시부터 7일) 동안 한 번도 안 나왔으면 그 주의 하루를 골라 꼭 연다 (주 1회 보장).
//  - 어디서: 회차마다 맵 하나(마을·바닷가·캠핑장)를 고르고 그 맵 후보 자리 중 하나. 모든 채널이 같다 (씨앗 = 게임 날짜 + 서버 비밀값 CART_SEED_SECRET — lib/carts/seed)
//  - 붕어빵 수레와 겹치지 않는다: 붕어빵 수레가 나오는 날은 그 수레가 여는 밤 10시 전에 닫히고(20:00~20:30에 열기), 붕어빵 수레 맵은 고르지 않는다
//  - 지도·가이드·FAQ·개발자 노트·마을 소식·커밋 메시지 어디에도 자리·일정·실마리를 적지 않는다. 일정 목록은 운영자 화면에만 (GET /api/selectshop/schedule)

const MIN_MS = 60_000;
const HOUR_MS = 60 * MIN_MS;

/** 처음 여는 게임 날짜 (이날부터 뽑는다 — 배포 날짜에 맞춘다) */
export const SELECT_FIRST_DAY = "20261129";
/** 하루에 나올 확률 */
export const SELECT_CHANCE = 0.3;
/** 여는 시간 (1시간 30분) */
export const SELECT_OPEN_MS = 90 * MIN_MS;
/** 가장 이른 여는 시각 = 게임 날짜 시작(새벽 5시) + 15시간 (밤 8시) · 가장 늦게 닫는 시각 = +20시간 (새벽 1시) */
const EARLIEST_AFTER_MS = 15 * HOUR_MS;
const LATEST_CLOSE_AFTER_MS = 20 * HOUR_MS;
/** 여는 시각은 10분 단위 */
const START_STEP_MS = 10 * MIN_MS;

/** 수레 자리: 어느 맵 · 월드 좌표(수레 바닥 가운데) · 운영자 일정에 보이는 자리 이름 (일반 화면·문서에는 안 쓴다) */
export type SelectSpot = {
  readonly id: string;
  readonly map: MapId;
  readonly x: number;
  readonly y: number;
  readonly name: string;
};

/**
 * 맵마다 후보 자리 2~3곳 (회차마다 그 맵 안에서 하나 — selectSlotOf). 시안 10·11 확인 자리.
 * 자리를 더할 때는 { id, map, x, y, name } 한 줄만 (화면·서버는 그대로 따라간다). 기존 id는 바꾸지 않는다 (지난 회차 기록과 이어진다)
 */
export const SELECT_SPOTS: readonly SelectSpot[] = [
  { id: "vRiver", map: "village", x: 322, y: 600, name: "등불 골목 아래 강변 산책길 (바닷가 버스 정류장 동쪽)" },
  // 11/29 호숫가(의뢰 게시판 옆 — 사람이 많이 지난다) 대신 조용한 구석: 유령 잡화점 뒤 담 밑 (달빛 연못과 우물 사이 — 위쪽 갈림길에서 걸어 들어간다)
  { id: "vNook", map: "village", x: 548, y: 82, name: "유령 잡화점 뒤 담 밑 (달빛 연못 옆)" },
  { id: "sPromenade", map: "sea", x: 1405, y: 358, name: "백사장 산책로 전구 줄 아래 (모닥불 앞)" },
  { id: "sPromenadeW", map: "sea", x: 630, y: 358, name: "가운데 백사장 산책로 전구 줄 아래 (5번 터 아래)" },
  { id: "cStream", map: "camp", x: 708, y: 548, name: "개울 동쪽 둑 (분양 터 사이)" },
  { id: "cForest", map: "camp", x: 905, y: 112, name: "좌대 매표소 뒤 숲속 공터" },
];
export const SELECT_MAPS: readonly MapId[] = ["village", "sea", "camp"];
// ── 일정 (씨앗 = 게임 날짜 + 서버 비밀값) ──

/** FNV-1a 32비트 */
function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
/** 32비트 섞기 (작은 수로 나눌 때 고르게) */
function mix32(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
/** 씨앗 = 서버 비밀값 + 이름 (첫날이 lib/carts/seed CART_SECRET_FROM 뒤라 모든 회차에 비밀값이 섞인다) */
const roll = (seed: string) => mix32(fnv1a(`${cartSeedSecret()}|${seed}`));
/** 0 이상 1 미만 */
const unit = (seed: string) => roll(seed) / 2 ** 32;

/** 그 게임 날짜의 확률 뽑기 (주 1회 보장 전) */
function rolled(day: string): boolean {
  return day >= SELECT_FIRST_DAY && unit(`select:${day}:chance`) < SELECT_CHANCE;
}
/** 그 주(월요일 YYYYMMDD)에 꼭 여는 날 (뽑기로 하루도 안 나왔을 때만 — 아니면 null). 첫 주는 첫날부터 남은 날 중에서 */
/** 기억은 비밀값마다 따로 (시험이 비밀값을 바꿔 끼워도 섞이지 않게) */
const memos = new Map<string, { forced: Map<string, string | null>; slot: Map<string, SelectSlot | null> }>();
function memoOf() {
  const key = cartSeedSecret();
  let m = memos.get(key);
  if (!m) memos.set(key, (m = { forced: new Map(), slot: new Map() }));
  return m;
}
function forcedDayOf(week: string): string | null {
  const forcedMemo = memoOf().forced;
  const hit = forcedMemo.get(week);
  if (hit !== undefined) return hit;
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).filter((d) => d >= SELECT_FIRST_DAY);
  const out = !days.length || days.some(rolled) ? null : days[roll(`select:${week}:week`) % days.length];
  forcedMemo.set(week, out);
  return out;
}

/** 그 게임 날짜에 수레가 나오는지 */
export function isSelectDay(day: string): boolean {
  if (day < SELECT_FIRST_DAY) return false;
  return rolled(day) || forcedDayOf(weekOfDay(day)) === day;
}

export type SelectSlot = {
  day: string;
  opensAt: number;
  closesAt: number;
  spot: SelectSpot;
};
/**
 * 그 게임 날짜의 회차 (안 나오는 날이면 null): 여는 시각(밤 8시 ~ 11시 30분 중 10분 단위) · 맵 · 자리.
 * 붕어빵 수레가 나오는 날은 밤 8시 ~ 8시 30분에 열어 붕어빵 수레가 여는 밤 10시 전에 닫고, 붕어빵 수레 맵은 고르지 않는다
 */
export function selectSlotOf(day: string): SelectSlot | null {
  const slotMemo = memoOf().slot;
  const hit = slotMemo.get(day);
  if (hit !== undefined) return hit;
  let out: SelectSlot | null = null;
  if (isSelectDay(day)) {
    const start = dayStartMs(day);
    const bungeo = isBungeoDay(day);
    const latestClose = bungeo ? Math.min(start + LATEST_CLOSE_AFTER_MS, bungeoWindow(day).opensAt) : start + LATEST_CLOSE_AFTER_MS;
    const steps = Math.floor((latestClose - SELECT_OPEN_MS - (start + EARLIEST_AFTER_MS)) / START_STEP_MS) + 1;
    const opensAt = start + EARLIEST_AFTER_MS + (roll(`select:${day}:time`) % steps) * START_STEP_MS;
    const maps = bungeo ? SELECT_MAPS.filter((m) => m !== bungeoSpotOf(day).map) : SELECT_MAPS;
    const map = maps[roll(`select:${day}:map`) % maps.length];
    const spots = SELECT_SPOTS.filter((s) => s.map === map);
    const spot = spots[roll(`select:${day}:spot`) % spots.length];
    out = { day, opensAt, closesAt: opensAt + SELECT_OPEN_MS, spot };
  }
  slotMemo.set(day, out);
  return out;
}

/** 지금 열려 있는 회차 (닫혀 있으면 null) */
export function selectOpenSlot(now: number): SelectSlot | null {
  const s = selectSlotOf(gameDay(now));
  return s && now >= s.opensAt && now < s.closesAt ? s : null;
}
/** 지금 수레가 서 있는 자리 (닫혀 있으면 null). force = 개발 전용으로 연 자리 id (운영에서는 늘 null) */
export function selectOpenSpot(now: number, force: string | null = null): SelectSpot | null {
  if (force) return SELECT_SPOTS.find((s) => s.id === force) ?? null;
  return selectOpenSlot(now)?.spot ?? null;
}
/** 서버 구매 자리 확인: 지금 자리와 같은 맵이고 수레에서 SELECT_BUY_RADIUS 안인지 */
export function selectNear(spot: SelectSpot | null, at: { map?: string; x?: number; y?: number } | null | undefined): boolean {
  if (!spot || !at || at.map !== spot.map || typeof at.x !== "number" || typeof at.y !== "number") return false;
  return Math.hypot(at.x - spot.x, at.y - spot.y) <= SELECT_BUY_RADIUS;
}

/** now 다음(지금 열려 있으면 이번 것부터) 출현 n번 — 운영자 화면 전용 (일반 API 응답에는 싣지 않는다). 앞으로 최대 120일까지 본다 */
export function selectUpcoming(now: number, n = 5): SelectSlot[] {
  const out: SelectSlot[] = [];
  let day = gameDay(now);
  if (day < SELECT_FIRST_DAY) day = SELECT_FIRST_DAY;
  for (let i = 0; i < 120 && out.length < n; i++, day = addDays(day, 1)) {
    const s = selectSlotOf(day);
    if (s && s.closesAt > now) out.push(s);
  }
  return out;
}

// ── 지나가는 손님 외침 (채팅 — 자리·시간 실마리 없음) ──

/** 지나가는 손님 외침 (이름·말은 SELECT_COPY) — 여는 시각 · 45분 뒤 */
const CALL_AT_MS: readonly number[] = [0, 45 * MIN_MS];
/** 정각이 지난 뒤 이만큼 안에 물어본 화면에만 띄운다 */
export const SELECT_CALL_LATE_MS = CART_CALL_LATE_MS;
export function selectCalls(day: string): { at: number; text: string; key: string }[] {
  const s = selectSlotOf(day);
  if (!s) return [];
  return CALL_AT_MS.map((d, i) => ({
    at: s.opensAt + d,
    text: SELECT_COPY.calls[i % SELECT_COPY.calls.length],
    key: `selectshop:${day}:${i}`,
  }));
}
/** 지금 띄울 외침 (맵과 상관없다 — 같은 key는 한 번만) */
export function selectCallsDue(now: number): { text: string; key: string }[] {
  return selectCalls(gameDay(now))
    .filter((c) => now >= c.at && now < c.at + SELECT_CALL_LATE_MS)
    .map(({ text, key }) => ({ text, key }));
}


/** 11/29 화면에 주는 지금 상태 (GET /api/selectshop?view=1). cur = 지금 열린 회차 (서비스가 개발 강제 열기까지 넣어 준다 — selectCurrentSlot). 다음 출현은 안 싣는다 */
export function selectView(now: number, cur: SelectSlot | null): CartView {
  const nextCall = cur ? (selectCalls(gameDay(now)).find((c) => c.at > now && c.at < cur.closesAt)?.at ?? null) : null;
  return {
    now,
    open: !!cur,
    spot: cur ? { map: cur.spot.map, x: cur.spot.x, y: cur.spot.y } : null,
    closesAt: cur ? cur.closesAt : null,
    last: null,
    calls: cur ? selectCallsDue(now) : [],
    nextCheck: cartNextCheck(now, cur ? cur.closesAt : null, nextCall),
  };
}
