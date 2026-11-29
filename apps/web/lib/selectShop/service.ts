import "server-only";
import { itemById, PERMANENT_UNTIL, selectBody, type CosmeticSlot } from "@tomb/protocol";
import { changed } from "../dye/service";
import { env } from "../env";
import { gameDay } from "../gameDay";
import { HttpError } from "../http";
import { isStaff } from "../staff";
import { getAccounts } from "../store";
import { loadMe } from "../store/accounts";
import { getStyleStore } from "../store/style";
import type { CartView } from "../carts/view";
import type { Me } from "../types";
import {
  SELECT_CLOSED_MSG,
  SELECT_COPY,
  SELECT_FAR_MSG,
  SELECT_GOODS,
  SELECT_OPEN_MS,
  SELECT_SPOTS,
  selectGoods,
  selectGoodsName,
  selectNear,
  selectOpenSlot,
  selectOpenSpot,
  selectUpcoming,
  selectView,
  type SelectKind,
  type SelectSlot,
  type SelectSpot,
} from "./schedule";

// 11/29 비밀 수레 「밤의 셀렉트숍」 (서버). 일정은 lib/selectShop/schedule (서버 전용), 목록·문구는 lib/selectShop/cart. 붕어빵 수레(lib/bungeo/service)와 같은 흐름:
//  ① 열려 있는지 (아니면 409 SELECT_CLOSED, 포인트 그대로) ② 화면이 보낸 맵·자리가 수레 가까이인지 (아니면 403 SELECT_FAR)
//  ③ 판매 목록에 있는지 ④ 이미 가졌는지 ⑤ 차감 + 소장 — 꾸미기·펫 = 영구 꾸미기 저장소 한 번 (style buyPermanent — 원자적),
//     외형 = 외형 선택권과 같은 reshape(unlock) 한 번 (값을 내고 소장 기록에 더하며 그 모습으로 바뀐다)
// 값은 고정 (칭호·포인트왕 할인 없음). 운영자 계정도 그대로 값을 낸다. 일반 계정 응답에는 다음 출현 일정을 절대 싣지 않는다 (selectSchedule — 운영자만)

export type SelectRow = {
  kind: SelectKind;
  id: string;
  name: string;
  group: string;
  price: number;
  owned: boolean;
};
export type SelectStatus = {
  open: boolean;
  /** 닫혀 있으면 빈 목록 (무엇을 파는지도 열린 동안에만) */
  items: SelectRow[];
  points: number;
};
export type SelectBuyResult = SelectStatus & {
  me: Me;
  lookGrant: string;
  got: string;
};
export type SelectScheduleSlot = {
  day: string;
  opensAt: number;
  closesAt: number;
  /** 자리 이름 (운영자 화면용) */
  spot: string;
  map: string;
  /** 11/29 자리 id · 수레 바닥 가운데 월드 좌표 (운영자 미니맵 표시) */
  spotId: string;
  x: number;
  y: number;
};
export type SelectSchedule = {
  now: number;
  open: boolean;
  /** 11/29 지금 열린 회차 (개발 강제 열기 포함 — 닫혀 있으면 null) */
  current: SelectScheduleSlot | null;
  next: SelectScheduleSlot[];
};
/** 화면이 보내는 내 맵·자리 (수레에 말을 건 곳) */
export type SelectAt = { map: string; x: number; y: number };

// ── 개발 전용: 수레를 지금 그 자리에 연다 (운영 빌드는 늘 꺼짐 — POST /api/dev/selectshop) ──
const g = globalThis as typeof globalThis & {
  __tombSelectForce?: string | null;
  /** 강제로 연 시각 (운영자 일정의 지금 회차 — 그때부터 SELECT_OPEN_MS) */
  __tombSelectForceAt?: number;
};
/** 개발 서버에서 강제로 연 자리 id (운영은 늘 null) */
export function devForcedSpot(): string | null {
  return env.isProd() ? null : (g.__tombSelectForce ?? null);
}
export function setDevForcedSpot(id: string | null): void {
  if (env.isProd()) throw new HttpError(404, "NOT_FOUND", "없는 경로예요.");
  g.__tombSelectForce = id;
  g.__tombSelectForceAt = Date.now();
}
/** 지금 열린 자리 (개발 강제 포함) */
const openSpot = (now: number): SelectSpot | null => selectOpenSpot(now, devForcedSpot());

/** 이미 가진 꾸미기·펫(영구) · 외형 */
async function owned(accountId: string, me: Me): Promise<Set<string>> {
  const out = new Set<string>();
  for (const e of [...me.equipped, ...me.stash]) if (e.until >= PERMANENT_UNTIL) out.add(e.itemId);
  const st = await getStyleStore(getAccounts()).get(accountId);
  for (const b of st.bodies) out.add(b);
  if (me.body && selectBody(me.body)) out.add(me.body);
  return out;
}

export async function selectStatus(accountId: string, now = Date.now()): Promise<SelectStatus> {
  const me = await loadMe(getAccounts(), accountId, now);
  if (!openSpot(now)) return { open: false, items: [], points: me.points };
  const have = await owned(accountId, me);
  return {
    open: true,
    items: SELECT_GOODS.map((g) => ({
      kind: g.kind,
      id: g.id,
      name: selectGoodsName(g),
      group: g.group,
      price: g.price,
      owned: have.has(g.id),
    })),
    points: me.points,
  };
}

/** 수레에서 사기 (id = 꾸미기·펫 id 또는 외형 id) */
export async function buySelect(accountId: string, id: string, at: SelectAt | null, now = Date.now()): Promise<SelectBuyResult> {
  const spot = openSpot(now);
  if (!spot) throw new HttpError(409, "SELECT_CLOSED", SELECT_CLOSED_MSG);
  if (!selectNear(spot, at)) throw new HttpError(403, "SELECT_FAR", SELECT_FAR_MSG);
  const g = selectGoods(id);
  if (!g) throw new HttpError(400, "INVALID_INPUT", SELECT_COPY.notSold);
  const store = getStyleStore(getAccounts());
  let res: { me: Me; lookGrant: string };
  if (g.kind === "body") {
    if (!selectBody(g.id)) throw new HttpError(400, "INVALID_INPUT", SELECT_COPY.notSold);
    if ((await store.get(accountId)).bodies.includes(g.id)) throw new HttpError(409, "ALREADY_OWNED", SELECT_COPY.owned);
    const r = await store.reshape(accountId, g.id, now, {
      price: g.price,
      reason: `shop:셀렉트숍 ${g.id}`,
    });
    if (r === "insufficient") throw new HttpError(409, "NOT_ENOUGH_POINTS", SELECT_COPY.notEnough);
    if (r === "same") throw new HttpError(409, "ALREADY_OWNED", SELECT_COPY.owned);
    res = await changed(accountId, now);
  } else {
    const item = itemById(g.id);
    if (!item?.select || !item.slot || g.price <= 0) throw new HttpError(400, "INVALID_INPUT", SELECT_COPY.notSold);
    const r = await store.buyPermanent(accountId, g.id, item.slot as CosmeticSlot, g.price, PERMANENT_UNTIL, `shop:셀렉트숍 ${g.id}`, now);
    if (r === "owned") throw new HttpError(409, "ALREADY_OWNED", SELECT_COPY.owned);
    if (r === "ticket") throw new HttpError(409, "HAS_TICKET", "가방에 같은 꾸미기 이용권이 있어요. 먼저 입은 뒤에 사요.");
    if (r === "insufficient") throw new HttpError(409, "NOT_ENOUGH_POINTS", SELECT_COPY.notEnough);
    res = await changed(accountId, now);
  }
  const status = await selectStatus(accountId, now);
  return {
    ...status,
    me: res.me,
    lookGrant: res.lookGrant,
    got: selectGoodsName(g),
  };
}

const slotRow = (s: SelectSlot): SelectScheduleSlot => ({
  day: s.day,
  opensAt: s.opensAt,
  closesAt: s.closesAt,
  spot: s.spot.name,
  map: s.spot.map,
  spotId: s.spot.id,
  x: s.spot.x,
  y: s.spot.y,
});

/** 지금 열린 회차 (개발 강제 열기면 연 시각부터 SELECT_OPEN_MS — 운영은 일정 그대로) */
export function selectCurrentSlot(now: number): SelectSlot | null {
  const forced = devForcedSpot();
  if (forced) {
    const spot = SELECT_SPOTS.find((s) => s.id === forced);
    const at = Math.min(now, g.__tombSelectForceAt ?? now);
    if (spot) return { day: gameDay(now), opensAt: at, closesAt: Math.max(at + SELECT_OPEN_MS, now + 60_000), spot };
  }
  return selectOpenSlot(now);
}

/** 운영자 전용: 다음 출현 일정 (일반 계정은 403 — 일정은 운영자 화면에만) */
export async function selectSchedule(accountId: string, now = Date.now()): Promise<SelectSchedule> {
  if (!(await isStaff(accountId))) throw new HttpError(403, "FORBIDDEN", "운영자 계정만 볼 수 있어요.");
  const cur = selectCurrentSlot(now);
  return {
    now,
    open: !!cur,
    current: cur ? slotRow(cur) : null,
    next: selectUpcoming(now, 6).map(slotRow),
  };
}

/** 11/29 화면에 주는 지금 상태 (개발 강제 열기 포함 — 화면은 이 자리로 수레를 세운다. 다음 출현은 안 싣는다) */
export function selectViewNow(now = Date.now()): CartView {
  return selectView(now, selectCurrentSlot(now));
}
