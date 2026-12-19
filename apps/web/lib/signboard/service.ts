import { nanoid } from "nanoid";
import { env } from "../env";
import { HttpError } from "../http";
import { getAccounts } from "../store";
import { kstDay } from "../store/accounts";
import {
  adjacentMine,
  canCancel,
  cancelRefund,
  hourStart,
  isBookable,
  SIGN_ADJACENT_REASON,
  SIGN_MAP_NAME,
  SIGN_MAPS,
  SIGN_PER_USER,
  signPrice,
  slotLive,
  type SignBoard,
  type SignBoardMe,
  type SignMap,
} from "./rules";
import { getSignStore, type SignBooking, type SignLogEntry, type SignRemoved, type SignStore } from "./store";
import { checkSignText } from "./text";

// 12/17 맵 전광판 (서버 전용): 판 읽기 · 예약(결제) · 취소(90%) · 운영자 내리기 · 운영자 환불.
// 전 채널 공통: 판은 맵마다 저장소 하나라 어느 채널에서 읽어도 같은 문구다 (실시간 방송 없이 화면이 짧게 다시 묻는다 — lib/signboard/client).
//  - 같은 칸 동시 예약: 저장소 HSETNX로 하나만 잡힌다 (늦은 쪽은 낸 포인트를 바로 돌려받는다)
//  - 한 사람 2칸 한도: 한 사람 잠금(SET NX) 안에서 세고 잡는다 · 포인트 차감은 계정 저장소 spend(원자적)
//  - 돌려주기는 예약마다 한 번 (claimMoney) — 취소·운영자 환불이 겹쳐도 두 번 나가지 않는다
//  - 처리 기록: sign:log (관리자 전광판 탭) + 계정 포인트 사용 기록(spend·refund reason)

export const signStore = (): SignStore => getSignStore(env.redis());

const LOCK_MS = 5_000;
type Opts = { store?: SignStore };

/** 끝나지 않은 칸 (시작 순). 끝난 칸은 지운다 (실패해도 무시) */
async function liveBookings(store: SignStore, map: SignMap, now: number): Promise<SignBooking[]> {
  const all = await store.list(map);
  const old = all.filter((b) => !slotLive(b.start, now)).map((b) => b.start);
  if (old.length) await store.prune(map, old).catch(() => {});
  return all.filter((b) => slotLive(b.start, now)).sort((a, b) => a.start - b.start);
}

/** 한 맵 전광판 판 (모두에게 같은 것 — 이름·문구만) */
export async function signBoard(map: SignMap, now = Date.now(), opts: Opts = {}): Promise<SignBoard> {
  const store = opts.store ?? signStore();
  const live = await liveBookings(store, map, now);
  return {
    map,
    now,
    slots: live.map((b) => ({ start: b.start, text: b.text, name: b.name })),
  };
}

/** 창에서 보는 판: 내 칸 표시 · 낸 값 · 취소 가능 · 내 포인트 */
export async function signBoardMe(acct: string, map: SignMap, now = Date.now(), opts: Opts = {}): Promise<SignBoardMe> {
  const store = opts.store ?? signStore();
  const [live, a] = await Promise.all([liveBookings(store, map, now), getAccounts().get(acct, kstDay(now), now)]);
  return {
    map,
    now,
    points: a.points,
    slots: live.map((b) => ({
      start: b.start,
      text: b.text,
      name: b.name,
      ...(b.acct === acct
        ? {
            mine: true as const,
            paid: b.paid,
            cancelable: canCancel(b.start, now),
          }
        : {}),
    })),
  };
}

/** 문구 검사: 30자 + 확성기 검사 그대로 (링크·금칙어·운영 낱말·같은 글자 8번 반복) */
export { checkSignText };

const logSafe = (store: SignStore, e: SignLogEntry) => store.log(e).catch((x) => console.error("[signboard] 기록 실패", x));

export type SignBookResult = {
  points: number;
  price: number;
  board: SignBoardMe;
};

/** 칸 잡기: 문구 검사 → 잡을 수 있는 칸인지 → (한 사람 잠금) 빈 칸·2칸 한도 → 값 → 차감 → HSETNX (늦으면 돌려준다) */
export async function bookSign(acct: string, input: { map: SignMap; start: number; text: unknown }, now = Date.now(), opts: Opts = {}): Promise<SignBookResult> {
  const store = opts.store ?? signStore();
  const { map, start } = input;
  const t = checkSignText(input.text);
  if (!t.ok) throw new HttpError(400, "BAD_TEXT", t.reason);
  if (!isBookable(start, now)) throw new HttpError(400, "BAD_SLOT", "그 시간은 지금 잡을 수 없어요. 시간표를 다시 확인해 주세요.");
  if (!(await store.lock(acct, LOCK_MS))) throw new HttpError(409, "BUSY", "앞의 예약을 처리하고 있어요. 잠시 뒤 다시 눌러 주세요.");
  try {
    const live = await liveBookings(store, map, now);
    if (live.some((b) => b.start === start)) throw new HttpError(409, "TAKEN", "이미 잡힌 시간이에요. 다른 시간을 골라 주세요.");
    if (live.filter((b) => b.acct === acct).length >= SIGN_PER_USER) throw new HttpError(409, "LIMIT", `한 사람이 한 전광판에 동시에 ${SIGN_PER_USER}칸까지 잡을 수 있어요.`);
    // 12/18 연속 두 시간 금지 (한 사람 잠금 안이라 동시에 눌러도 둘 다 잡히지 않는다)
    if (
      adjacentMine(
        start,
        live.filter((b) => b.acct === acct).map((b) => b.start),
      )
    )
      throw new HttpError(409, "ADJACENT", SIGN_ADJACENT_REASON);
    const price = signPrice(
      start,
      live.map((b) => b.start),
      now,
    );
    const accounts = getAccounts();
    const name = (await accounts.get(acct, kstDay(now), now)).name ?? "이름 없음";
    const left = await accounts.spend(acct, price, `sign:${SIGN_MAP_NAME[map]} 전광판 ${price}P`, now);
    if (left === null) throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
    const b: SignBooking = {
      id: nanoid(10),
      map,
      start,
      acct,
      name,
      text: t.text,
      paid: price,
      at: now,
    };
    let ok = false;
    try {
      ok = await store.claim(b);
    } catch (e) {
      console.error("[signboard] 칸 잡기 실패 — 돌려줌", e);
    }
    if (!ok) {
      await accounts.refund(acct, price, `sign:전광판 예약 실패 환불`, now).catch((x) => console.error("[signboard] 환불 실패", x));
      throw new HttpError(409, "TAKEN", "방금 다른 사람이 그 시간을 잡았어요. 포인트는 돌려 드렸어요.");
    }
    await logSafe(store, {
      at: now,
      act: "book",
      map,
      start,
      acct,
      name,
      text: b.text,
      amount: price,
    });
    return {
      points: left,
      price,
      board: await signBoardMe(acct, map, now, { store }),
    };
  } finally {
    await store.unlock(acct).catch(() => {});
  }
}

export type SignCancelResult = {
  points: number;
  refund: number;
  board: SignBoardMe;
};

/** 내 칸 취소: 시작 1시간 전까지 · 낸 값의 90% (칸을 비운 쪽만 돌려받는다) */
export async function cancelSign(acct: string, map: SignMap, start: number, now = Date.now(), opts: Opts = {}): Promise<SignCancelResult> {
  const store = opts.store ?? signStore();
  const b = (await store.list(map)).find((x) => x.start === start);
  if (!b || b.acct !== acct) throw new HttpError(404, "NOT_FOUND", "내 예약을 찾지 못했어요.");
  if (!canCancel(b.start, now)) throw new HttpError(409, "TOO_LATE", "시작 1시간 전까지만 취소할 수 있어요.");
  if (!(await store.drop(map, start, b.id))) throw new HttpError(409, "GONE", "이미 처리된 예약이에요.");
  const refund = cancelRefund(b.paid);
  let points = 0;
  if (refund > 0 && (await store.claimMoney(b.id))) points = await getAccounts().refund(acct, refund, `sign:${SIGN_MAP_NAME[map]} 전광판 취소 ${refund}P`, now);
  await logSafe(store, {
    at: now,
    act: "cancel",
    map,
    start,
    acct,
    name: b.name,
    text: b.text,
    amount: refund,
  });
  return {
    points,
    refund,
    board: await signBoardMe(acct, map, now, { store }),
  };
}

// ── 운영자 ──

export type AdminSignRow = Omit<SignBooking, "acct"> & {
  acctTail: string;
  acct: string;
  showing: boolean;
};
export type AdminSignResponse = {
  now: number;
  maps: { map: SignMap; rows: AdminSignRow[] }[];
  removed: (SignRemoved & { acctTail: string })[];
  logs: SignLogEntry[];
};

/** 관리자 전광판 탭: 맵마다 지금·예약 · 내린 것(14일) · 처리 기록 */
export async function adminSigns(now = Date.now(), opts: Opts = {}): Promise<AdminSignResponse> {
  const store = opts.store ?? signStore();
  const h = hourStart(now);
  const [maps, removed, logs] = await Promise.all([
    Promise.all(
      SIGN_MAPS.map(async (map) => ({
        map,
        rows: (await liveBookings(store, map, now)).map((b) => ({
          ...b,
          acctTail: b.acct.slice(0, 6),
          showing: b.start === h,
        })),
      })),
    ),
    store.removed(now),
    store.logs(100),
  ]);
  return {
    now,
    maps,
    removed: removed.map((r) => ({ ...r, acctTail: r.acct.slice(0, 6) })),
    logs,
  };
}

/** 운영자 내리기: 칸을 비우고(다시 팔 수 있다) 내린 목록에 남긴다. 환불은 하지 않는다 ([환불]은 따로) */
export async function adminRemoveSign(map: SignMap, start: number, by: string, now = Date.now(), opts: Opts = {}): Promise<SignRemoved> {
  const store = opts.store ?? signStore();
  const b = (await store.list(map)).find((x) => x.start === start);
  if (!b) throw new HttpError(404, "NOT_FOUND", "그 칸에 걸린 문구가 없어요.");
  if (!(await store.drop(map, start, b.id))) throw new HttpError(409, "GONE", "이미 처리된 예약이에요.");
  const r: SignRemoved = { ...b, removedAt: now, by };
  await store.putRemoved(r);
  await logSafe(store, {
    at: now,
    act: "remove",
    map,
    start,
    acct: b.acct,
    name: b.name,
    text: b.text,
    amount: 0,
    by,
  });
  return r;
}

/** 운영자 환불: 내린 예약의 낸 값 전부를 한 번만 */
export async function adminRefundSign(id: string, by: string, now = Date.now(), opts: Opts = {}): Promise<SignRemoved> {
  const store = opts.store ?? signStore();
  const r = (await store.removed(now)).find((x) => x.id === id);
  if (!r) throw new HttpError(404, "NOT_FOUND", "내린 예약을 찾지 못했어요.");
  if (r.refunded || !(await store.claimMoney(r.id))) throw new HttpError(409, "DONE", "이미 돌려준 예약이에요.");
  await getAccounts().refund(r.acct, r.paid, `sign:${SIGN_MAP_NAME[r.map]} 전광판 운영자 환불 ${r.paid}P`, now);
  const next: SignRemoved = {
    ...r,
    refunded: r.paid,
    refundedAt: now,
    refundBy: by,
  };
  await store.putRemoved(next);
  await logSafe(store, {
    at: now,
    act: "refund",
    map: r.map,
    start: r.start,
    acct: r.acct,
    name: r.name,
    text: r.text,
    amount: r.paid,
    by,
  });
  return next;
}
