import { customAlphabet, nanoid } from "nanoid";
import { foodBuyDown } from "../cooking/service";
import { alleyBody, bodyLabel, bodyUnlockPrice, ownedQuestBodies, QUEST_BODIES, DYE_COLOR_SLOT_PRICES, DYE_COLOR_SLOTS_MAX, DYE_SPECIALS, isCharDyePart, isDyeableCosmetic, isFixedDyeId, isStaffBody, itemById, PERMANENT_UNTIL, permanentPrice, type CosmeticSlot, type DyePart, type DyeSpecial, type DyeTarget } from "@tomb/protocol";
import { env } from "../env";
import { sendGift } from "../gifts";
import { HttpError } from "../http";
import { recordLook } from "../lookRank";
import { isStaff } from "../staff";
import { getAccounts } from "../store";
import { kstDay, lookGrant, lookOf, loadMe } from "../store/accounts";
import { getStyleStore, type DyeSession, type FixedDyeDef, type StyleState, type StyleStore } from "../store/style";
import type { AccountReadOpts, AccountRecord } from "../store/types";
import type { Me } from "../types";
import { buildBoard, colorAt, DYE_CENTER, DYE_GRACE_MS, DYE_TIME_MS, dyeReach } from "./palette";
import { BASE_RESHAPE_PRICE, catalogDye, directDyeMode, DYE_DECIDE_MS, DYE_RESET_PRICE, dyeTargetBlock, dyeTicketCounts, fixedAllows, ownsCosmetic, randomTier, specialDyeColor, waitLabel } from "./rules";
import type { DyeSessionView, DyeStateResponse, DyeTimeoutResponse, StyleChangeResponse } from "./types";
import { pickDiscount } from "../champPerks";
import { perkShopDiscount } from "../chairPerks";
import { chairPerkSafe } from "../chairman/settle";
import { champBoardsSafe } from "../store/champ";
import { discountedPrice } from "../titles";
import { titleDiscount } from "../titlesServer";
import { dinghyDyeChOf, dinghyDyePartOf, yachtDyeChOf, yachtDyePartOf, yachtFurnDyeU } from "../yacht/catalog";
import { assertYachtFurnDyeable, syncYachtFurnDye } from "../yacht/shopService";
import { getDinghyStore, getYachtStore, hasYacht, syncDinghyDye, syncYachtDye, yachtIn } from "../yacht/service";
import { notifyMarina } from "../yacht/notify";

// 46·25·30번 서버 로직 (라우트가 부른다). 포인트·가방이 바뀌는 일은 모두 저장소(lib/store/style.ts)에서 원자적으로.

const style = (): StyleStore => getStyleStore(getAccounts());
const view = (s: DyeSession, now: number): DyeSessionView => ({ ...s, serverNow: now });

/** 바뀐 내 정보 + 착용 증서 (염색·몸 모양 포함) — 11/22 붕어빵 수레(lib/bungeo/service)도 외형을 사면 이것으로 돌려준다 */
/** account = 11/22 이 요청에서 이미 읽었고 그 뒤 계정 쪽(포인트·가방·착용)이 바뀌지 않았으면 다시 읽지 않는다 ({ bought: true }로 읽은 것 — 색 칸 고르기) */
export async function changed(accountId: string, now: number, extra: Partial<StyleChangeResponse> = {}, account?: AccountRecord): Promise<StyleChangeResponse> {
  // 12/9 요트 선체·포인트 띠를 칠했으면 요트 기록에도 남기고 그 채널 마리나에 알린다 (염색권·판은 캐릭터 염색과 같은 길)
  if (extra.color && !extra.kept && extra.part && yachtDyePartOf(extra.part)) notifyMarina((await syncYachtDye(accountId, extra.part, extra.color, now))?.ch, now);
  // 12/16 쪽배 선체·띠 (dinghy:hull·dinghy:accent — 쪽배 저장소)
  if (extra.color && !extra.kept && extra.part && dinghyDyePartOf(extra.part)) notifyMarina((await syncDinghyDye(accountId, extra.part, extra.color, now))?.ch, now);
  // 12/9 요트 갑판 가구 천 (yachtf:{u}) — 그 배치에 색을 남긴다
  const fu = extra.color && !extra.kept && extra.part ? yachtFurnDyeU(extra.part) : null;
  if (fu && extra.color) notifyMarina((await syncYachtFurnDye(getYachtStore(), accountId, fu, extra.color, yachtDyeChOf(extra.part), now))?.ch, now);
  const me = await loadMe(getAccounts(), accountId, now, account);
  await recordLook(accountId, me, { now }); // 꾸미기 랭킹 점수 (외형·염색·영구 구매)
  return { me, lookGrant: await lookGrant(env.joinSecret(), accountId, lookOf(me), now, me), ...extra };
}

/**
 * 11/22 아이템 염색: 가진 꾸미기이고 염색할 수 있는 것(noDye·시트 밖 그림 아님)일 때만 염색권을 쓴다 (아니면 빼기 전에 거절).
 * 캐릭터 부위는 그대로 통과. 아이템이면 칠할 색 보관함 칸을 정해 돌려준다: 고른 칸(연 칸 안) · 지금 입는 칸 · 첫 빈 칸 · 0번
 */
async function assertDyeable(accountId: string, target: DyeTarget, now: number, slot?: number, items?: StyleState["items"]): Promise<number | undefined> {
  if (isCharDyePart(target)) return undefined;
  // 12/9 요트 선체·띠: 요트가 있어야 하고 색 칸은 하나 (0번). 12/10 대상에 채널이 붙어 오면 그 채널의 내 배
  if (yachtDyePartOf(target)) {
    if (!(await hasYacht(accountId, yachtDyeChOf(target)))) throw new HttpError(409, "NOT_DYEABLE", "요트가 있어야 칠할 수 있어요. 마리나 사무소에서 분양받아 주세요.");
    return 0;
  }
  // 12/16 쪽배 선체·띠: 쪽배가 있어야 (색 칸은 하나). 12/17 대상에 채널이 붙어 오면 그 채널의 내 쪽배
  if (dinghyDyePartOf(target)) {
    if (!yachtIn(await getDinghyStore().mine(accountId), dinghyDyeChOf(target))) throw new HttpError(409, "NOT_DYEABLE", "쪽배가 있어야 칠할 수 있어요. 마리나 사무소에서 분양받아 주세요.");
    return 0;
  }
  // 12/9 요트 갑판 가구 천: 놓인 가구이고 천이 있어야 (색 칸은 하나)
  const fu = yachtFurnDyeU(target);
  if (fu) {
    await assertYachtFurnDyeable(getYachtStore(), accountId, fu, yachtDyeChOf(target));
    return 0;
  }
  // 11/22 계정·스타일을 같이 읽는다 (부른 쪽이 이미 스타일을 읽었으면 그것으로 — items)
  const [a, styleItems] = await Promise.all([getAccounts().get(accountId, kstDay(now), now), items ?? style().get(accountId).then((x) => x.items)]);
  const block = dyeTargetBlock(target, (item) => ownsCosmetic(a, item, now));
  if (block) throw new HttpError(409, "NOT_DYEABLE", block);
  const st = styleItems[target];
  const colors = st?.colors ?? [null];
  if (slot !== undefined) {
    if (slot >= colors.length) throw new HttpError(409, "NO_SLOT", "아직 열지 않은 색 칸이에요.");
    return slot;
  }
  if (st && st.sel >= 0) return st.sel;
  const empty = colors.findIndex((c) => !c);
  return empty >= 0 ? empty : 0;
}

/** 끝없는 판의 좌표 → 서버가 판정한 색 (그 칸과 이음매 이웃 구역만 계산한다) */
export function judgeColor(s: Pick<DyeSession, "seed" | "tier">, x: number, y: number): string {
  return colorAt(buildBoard(s.seed, s.tier), x, y);
}

/** 판이 끝났는지: 후보가 없으면 시간(+여유), 후보가 있으면 고르는 시간(+여유)이 지났다 */
const expired = (s: DyeSession, now: number) => now > (s.candidate ? s.candidate.decideBy : s.endsAt) + DYE_GRACE_MS;

/**
 * 끝나지 않은 채 시간이 지난 판(창을 닫고 떠났거나 고르지 않음) → 색을 바꾸지 않고 끝낸다 (염색권은 쓴 것으로).
 * ended = 끝냈으면 그 부위. state = 11/22 정리한 뒤의 스타일 (판만 지웠으니 읽은 것에서 판만 뺀다 — 부르는 쪽이 다시 읽지 않게. 겹친 요청이 판을 먼저 바꿨으면 null → 다시 읽는다)
 */
async function settleExpired(accountId: string, now: number): Promise<{ ended: { part: DyeTarget } | null; state: StyleState | null }> {
  const st = style();
  const state = await st.get(accountId);
  const session = state.session;
  if (!session || !expired(session, now)) return { ended: null, state };
  return (await st.cancel(accountId, session.seed)) ? { ended: { part: session.part }, state: { ...state, session: null } } : { ended: null, state: null };
}

export async function dyeState(accountId: string, now = Date.now()): Promise<DyeStateResponse> {
  const st = style();
  // 11/22 판 정리와 계정 읽기를 같이 (판 정리는 가방을 바꾸지 않는다), 스타일은 정리하며 읽은 것을 그대로 (예전엔 한 번 더 읽었다)
  const [settled, me] = await Promise.all([settleExpired(accountId, now), getAccounts().get(accountId, kstDay(now), now)]);
  const ended = settled.ended;
  const { dye, session, items } = settled.state ?? (await st.get(accountId));
  const fixedIds = Object.keys(me.inventory).filter((id) => isFixedDyeId(id) && me.inventory[id] > 0);
  const tickets = fixedIds.length ? await st.fixedDefs(fixedIds) : {};
  // counts: 서버 가방의 염색권 개수 (진행 중인 판에 쓴 1장은 이미 빠져 있다) → 화면이 가방 표시를 이 값에 맞춘다
  return { session: session ? view(session, now) : null, tickets, dye, items, counts: dyeTicketCounts(me.inventory), ...(ended ? { ended } : {}) };
}

/** 무작위 염색 시작 (진행 중인 판이 있으면 그 판을 이어서 — 염색권을 더 쓰지 않는다) */
export async function startDye(accountId: string, itemId: string, part: DyeTarget, now = Date.now(), slot?: number) {
  const tier = randomTier(itemId);
  if (!tier) throw new HttpError(400, "INVALID_INPUT", "무작위 염색권이 아니에요.");
  const cur = (await settleExpired(accountId, now)).state ?? (await style().get(accountId));
  // 진행 중인 판이 있으면 이어서 하므로(염색권을 더 쓰지 않는다) 그때는 대상을 따지지 않는다
  const k = cur.session ? undefined : await assertDyeable(accountId, part, now, slot, cur.items);
  const session: DyeSession = { seed: nanoid(12), tier, part, ...(k !== undefined ? { slot: k } : {}), itemId, startedAt: now, endsAt: now + DYE_TIME_MS };
  const r = await style().begin(accountId, itemId, session);
  if (!r) throw new HttpError(409, "NO_ITEM", "가방에 그 염색권이 없어요.");
  return { me: await loadMe(getAccounts(), accountId, now), session: view(r.session, now), resumed: r.resumed };
}

async function current(accountId: string, seed: string): Promise<DyeSession> {
  const { session } = await style().get(accountId);
  if (!session || session.seed !== seed) throw new HttpError(409, "NO_SESSION", "진행 중인 염색이 없어요. 이미 끝났을 수도 있어요.");
  return session;
}

/** 색을 바꾸지 않고 판을 끝낸 결과 (kept) */
async function keep(accountId: string, s: DyeSession, now: number, late = false): Promise<StyleChangeResponse> {
  await style().cancel(accountId, s.seed);
  return changed(accountId, now, { part: s.part, kept: true, ...(late ? { late } : {}) });
}

/**
 * 무작위 염색 끝내기 ([이 색으로 염색]): 클라이언트는 판 위 좌표만 보내고, 색은 서버가 그 판(시드)으로 계산한다.
 * 시간(+여유)이 지난 뒤에 온 좌표는 받지 않고 색을 그대로 둔다 (late·kept). 시간이 끝나 후보가 생긴 판은 chooseDye로만
 */
/** 11/18 보안: 시작(판 가운데)에서 지난 시간 동안 갈 수 없는 먼 좌표인가 */
function tooFar(s: DyeSession, x: number, y: number, now: number): boolean {
  return Math.hypot(x - DYE_CENTER.x, y - DYE_CENTER.y) > dyeReach(now - s.startedAt);
}

export async function finishDye(accountId: string, seed: string, x: number, y: number, now = Date.now()): Promise<StyleChangeResponse> {
  const session = await current(accountId, seed);
  if (session.candidate) throw new HttpError(409, "DYE_DECIDING", "시간이 끝났어요. 새 색으로 바꿀지 지금 색을 유지할지 골라 주세요.");
  if (now > session.endsAt + DYE_GRACE_MS) return keep(accountId, session, now, true);
  // 갈 수 없는 먼 좌표면 색을 바꾸지 않고 끝낸다 (염색권은 쓴 것으로)
  if (tooFar(session, x, y, now)) return keep(accountId, session, now);
  const color = judgeColor(session, x, y);
  if (!(await style().finish(accountId, seed, color))) throw new HttpError(409, "NO_SESSION", "이미 끝난 염색이에요.");
  return changed(accountId, now, { color, part: session.part });
}

/**
 * 시간이 끝난 순간 조준점 좌표 → 서버가 그 색을 후보로 판에 적는다 (색은 아직 그대로).
 * 여유 시간까지 지나서 오면 후보 없이 끝낸다 (candidate: null, 색 그대로). 같은 판에 두 번 오면 처음 후보를 그대로 돌려준다
 */
export async function timeoutDye(accountId: string, seed: string, x: number, y: number, now = Date.now()): Promise<DyeTimeoutResponse> {
  const session = await current(accountId, seed);
  if (session.candidate) return { part: session.part, candidate: session.candidate, serverNow: now };
  if (now < session.endsAt - DYE_GRACE_MS) throw new HttpError(409, "TOO_EARLY", "아직 시간이 남았어요.");
  if (now > session.endsAt + DYE_GRACE_MS) {
    await style().cancel(accountId, seed);
    return { part: session.part, candidate: null, serverNow: now };
  }
  if (tooFar(session, x, y, now)) {
    await style().cancel(accountId, seed);
    return { part: session.part, candidate: null, serverNow: now };
  }
  const candidate = { color: judgeColor(session, x, y), decideBy: now + DYE_DECIDE_MS };
  if (await style().propose(accountId, seed, candidate)) return { part: session.part, candidate, serverNow: now };
  // 동시에 온 요청이 먼저 적었다 → 그 후보
  const again = await current(accountId, seed);
  if (!again.candidate) throw new HttpError(409, "NO_SESSION", "이미 끝난 염색이에요.");
  return { part: again.part, candidate: again.candidate, serverNow: now };
}

/** 후보 고르기: apply = 새 색으로 바꾸기, 아니면 지금 색 유지. 고르는 시간(+여유)이 지났으면 유지 (late·kept) */
export async function chooseDye(accountId: string, seed: string, apply: boolean, now = Date.now()): Promise<StyleChangeResponse> {
  const session = await current(accountId, seed);
  if (!session.candidate) throw new HttpError(409, "NO_CANDIDATE", "아직 고를 색이 없어요.");
  if (!apply) return keep(accountId, session, now);
  if (now > session.candidate.decideBy + DYE_GRACE_MS) return keep(accountId, session, now, true);
  const { color } = session.candidate;
  if (!(await style().finish(accountId, seed, color))) throw new HttpError(409, "NO_SESSION", "이미 끝난 염색이에요.");
  return changed(accountId, now, { color, part: session.part });
}

/** 염색 포기 (창 닫기): 색은 그대로, 염색권은 돌려주지 않는다. 판이 없으면 아무 일도 없다 */
export async function cancelDye(accountId: string, seed: string): Promise<{ cancelled: boolean }> {
  return { cancelled: await style().cancel(accountId, seed) };
}

/** 고정 색 염색권 정의 (카탈로그 또는 관리자 발급분) */
export async function fixedTicket(itemId: string): Promise<{ name: string; color: string; parts?: DyePart[] } | null> {
  const c = catalogDye(itemId);
  if (c?.dye.mode === "fixed") return { name: c.name, color: c.dye.color, parts: c.dye.parts };
  if (!isFixedDyeId(itemId)) return null;
  return (await style().fixedDefs([itemId]))[itemId] ?? null;
}

export async function applyFixedDye(accountId: string, itemId: string, part: DyeTarget, now = Date.now(), slot?: number): Promise<StyleChangeResponse> {
  const def = await fixedTicket(itemId);
  if (!def) throw new HttpError(404, "NOT_FOUND", "없는 염색권이에요.");
  if (!fixedAllows(def.parts, part)) throw new HttpError(400, "INVALID_INPUT", "이 염색권은 그 부위에 쓸 수 없어요.");
  const k = await assertDyeable(accountId, part, now, slot);
  // 색은 저장된 정의에서만 온다 (요청에 색이 없다)
  if (!(await style().applyFixed(accountId, itemId, part, def.color, k))) throw new HttpError(409, "NO_ITEM", "가방에 그 염색권이 없어요.");
  return changed(accountId, now, { color: def.color, part });
}

// ── 11/15 수집 의뢰 염색권 (판·조준 없음). 염색권 1장 빼기와 색 바꾸기는 고정 색과 같은 저장소 한 번(applyFixed)으로 원자적이다 ──

/** 색 확정 염색권: 고른 보통 색 그대로 (특수 색은 받지 않는다 — 요청 검증 DyePickSchema) */
export async function applyPickDye(accountId: string, itemId: string, part: DyeTarget, color: string, now = Date.now(), slot?: number): Promise<StyleChangeResponse> {
  if (directDyeMode(itemId) !== "pick" || !/^#[0-9a-f]{6}$/.test(color)) throw new HttpError(400, "INVALID_INPUT", "색 확정 염색권으로 쓸 수 없는 색이에요.");
  const k = await assertDyeable(accountId, part, now, slot);
  if (!(await style().applyFixed(accountId, itemId, part, color, k))) throw new HttpError(409, "NO_ITEM", "가방에 그 염색권이 없어요.");
  return changed(accountId, now, { color, part });
}

/** 특수색 확정 염색권: 고른 특수 색 종류 + 서버가 정한 바탕 색 (rules specialDyeColor — 지금 그 부위 색을 이어받거나 대표 색) */
export async function applySpecialDye(accountId: string, itemId: string, part: DyeTarget, kind: DyeSpecial, now = Date.now(), slot?: number): Promise<StyleChangeResponse> {
  if (directDyeMode(itemId) !== "special" || !(DYE_SPECIALS as readonly string[]).includes(kind)) throw new HttpError(400, "INVALID_INPUT", "특수색 확정 염색권으로 쓸 수 없는 색이에요.");
  const { dye, items } = await style().get(accountId);
  const k = await assertDyeable(accountId, part, now, slot, items);
  // 바탕 색: 캐릭터 부위는 지금 색, 아이템은 칠할 칸의 색
  const color = specialDyeColor(kind, isCharDyePart(part) ? dye[part] : items[part]?.colors[k ?? 0]);
  if (!(await style().applyFixed(accountId, itemId, part, color, k))) throw new HttpError(409, "NO_ITEM", "가방에 그 염색권이 없어요.");
  return changed(accountId, now, { color, part });
}

const charged = (r: "ok" | "insufficient" | "same" | "unlocked", same: string) => {
  if (r === "insufficient") throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
  if (r === "same") throw new HttpError(409, "NO_CHANGE", same);
};

// ── 11/22 색 보관함 (아이템마다 칠한 색 여러 칸 — 「원래 색」은 늘 있고 칸 수에 안 든다) ──

/** 읽은 계정을 돌려준다 (opts — 응답을 만들 때 다시 쓸 수 있게 산 기록까지 읽을 때) */
async function assertOwnsDyeable(accountId: string, item: string, now: number, opts?: AccountReadOpts): Promise<AccountRecord> {
  const a = await getAccounts().get(accountId, kstDay(now), now, opts);
  const block = dyeTargetBlock(item, (id) => ownsCosmetic(a, id, now));
  if (block) throw new HttpError(409, "NOT_DYEABLE", block);
  return a;
}

/** 「이 색 입기」 연타 잠금 응답 (429 + Retry-After 초 — 화면이 남은 시간을 센다) */
export function selectLocked(waitMs: number): HttpError {
  const sec = Math.max(1, Math.ceil(waitMs / 1000));
  return new HttpError(429, "DYE_SELECT_LOCKED", `너무 자주 바꿨어요. ${waitLabel(waitMs)} 뒤에 다시 입을 수 있어요.`, { "Retry-After": String(sec) });
}

/** 입을 칸 고르기 (무료): sel = 0부터, -1 = 원래 색. 빈 칸이면 거절 */
export async function selectItemColor(accountId: string, item: string, sel: number, now = Date.now()): Promise<StyleChangeResponse> {
  // 11/22 칸 고르기는 스타일만 바꾼다 → 확인할 때 읽은 계정으로 응답(내 정보)을 만든다 (계정 읽기 두 번 → 한 번, 명령 21 → 14)
  const a = await assertOwnsDyeable(accountId, item, now, { bought: true });
  // 11/22 연타 잠금은 칸 고르기와 같은 저장소 연산 하나에서 센다 (Redis Lua 한 번)
  const r = await style().selectItemColor(accountId, item, sel, now);
  if (r.r === "locked") throw selectLocked(r.waitMs);
  if (r.r === "empty") throw new HttpError(409, "EMPTY_SLOT", "아직 칠하지 않은 칸이에요. 염색권으로 칠해 주세요.");
  return changed(accountId, now, { part: item }, a);
}

/** 색 칸 하나 더 열기 (2번째 2,500P · 3번째 7,500P — protocol DYE_COLOR_SLOT_PRICES). 새 칸은 비어 있고 다음 염색권으로 칠한다 */
export async function buyColorSlot(accountId: string, item: string, now = Date.now()): Promise<StyleChangeResponse> {
  const [, st] = await Promise.all([assertOwnsDyeable(accountId, item, now), style().get(accountId)]);
  if (!isDyeableCosmetic(item)) throw new HttpError(409, "NOT_DYEABLE", "이 꾸미기는 색을 바꿀 수 없어요.");
  const cap = st.items[item]?.colors.length ?? 1;
  if (cap >= DYE_COLOR_SLOTS_MAX) throw new HttpError(409, "MAX_SLOTS", `색 칸은 ${DYE_COLOR_SLOTS_MAX}개까지예요.`);
  const next = cap + 1;
  const price = DYE_COLOR_SLOT_PRICES[next - 1];
  const r = await style().buyColorSlot(accountId, item, next, price, `shop:염색 칸(${itemById(item)?.name ?? item})`, now);
  if (r === "insufficient") throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
  if (r !== "ok") throw new HttpError(409, "NO_CHANGE", "이미 연 칸이에요. 다시 열어 주세요.");
  return changed(accountId, now, { part: item });
}

export async function resetDye(accountId: string, part: DyePart, now = Date.now()): Promise<StyleChangeResponse> {
  charged(await style().reset(accountId, part, DYE_RESET_PRICE, `shop:염색 되돌리기(${part})`, now), "이미 원래 색이에요.");
  return changed(accountId, now, { part });
}

/**
 * 25번 외형 바꾸기. 소장한 외형(처음 6종 · 해금한 프리미엄)끼리는 무료, 해금 전 프리미엄 외형은 등급별 선택권 값(영구 해금 + 바꾸기),
 * 운영자 전용 몸(저승사자)은 운영자만 (값 없음). unlocked = 이번에 새로 해금했다.
 * ownedOnly = 11/30 가방 [외형]에서 바꿀 때: 해금 전 프리미엄은 사지 않고 거절 (NOT_OWNED). 나머지 규칙(기본 외형 값·의뢰·수레·운영자 외형)은 같다
 */
export async function reshape(accountId: string, body: string, now = Date.now(), opts: { ownedOnly?: boolean } = {}): Promise<StyleChangeResponse> {
  if (isStaffBody(body)) {
    if (!(await isStaff(accountId))) throw new HttpError(403, "FORBIDDEN", "운영자만 쓸 수 있는 외형이에요.");
    charged(await style().reshape(accountId, body, now), "지금 그 모습이에요.");
    return changed(accountId, now);
  }
  // 11/15 수집 의뢰 외형(수집가 유령): 도장 교환소에서 받은 사람만 (소장 기록 bodies), 받은 뒤로는 무료로 바꾼다
  // 11/20 그 해금 아이템을 가방에 가졌어도 (선물·운영자 지급으로 받은 경우) 소장한 것으로 본다
  if (QUEST_BODIES.some((b) => b.id === body)) {
    const [st, acct] = await Promise.all([style().get(accountId), getAccounts().get(accountId, kstDay(now), now)]);
    if (!ownedQuestBodies(st.bodies, acct.inventory).includes(body)) throw new HttpError(403, "FORBIDDEN", "수집 의뢰 도장 교환소에서 받는 외형이에요.");
    charged(await style().reshape(accountId, body, now), "지금 그 모습이에요.");
    return changed(accountId, now);
  }
  // 11/22 붕어빵 수레 한정 외형(붕어빵 장수 유령): 수레에서 산 사람만 (소장 기록 bodies — lib/bungeo/service가 사면서 채운다), 산 뒤로는 무료로 바꾼다
  if (alleyBody(body)) {
    if (!(await style().get(accountId)).bodies.includes(body)) throw new HttpError(403, "FORBIDDEN", "아직 소장하지 않은 외형이에요.");
    charged(await style().reshape(accountId, body, now), "지금 그 모습이에요.");
    return changed(accountId, now);
  }
  const unlockPrice = bodyUnlockPrice(body);
  // 11/30 가방 [외형] (ownedOnly): 소장한 외형끼리만 바꾼다 — 해금 전 프리미엄 외형을 가방에서 사지 않는다 (선택권은 상점에서만)
  if (opts.ownedOnly && unlockPrice !== null) {
    const [st, cur] = await Promise.all([style().get(accountId), getAccounts().get(accountId, kstDay(now), now)]);
    if (cur.body === body) throw new HttpError(409, "NO_CHANGE", "지금 그 모습이에요.");
    if (!st.bodies.includes(body)) throw new HttpError(403, "NOT_OWNED", "아직 소장하지 않은 외형이에요. 상점 「염색·외형」에서 선택권을 사면 가방에서도 바꿀 수 있어요.");
  }
  const unlock = unlockPrice === null ? undefined : { price: unlockPrice, reason: `shop:외형 선택권(${bodyLabel(body)})` };
  // 기본 외형(처음 6종)으로 바꿀 때는 싸게 값을 받는다 (프리미엄 소장 외형은 무료)
  let paid = 0;
  if (unlockPrice === null) {
    const cur = await getAccounts().get(accountId, kstDay(now), now);
    if (cur.body === body) throw new HttpError(409, "NO_CHANGE", "지금 그 모습이에요.");
    if ((await getAccounts().spend(accountId, BASE_RESHAPE_PRICE, `shop:외형 바꾸기(${bodyLabel(body)})`, now)) === null)
      throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
    paid = BASE_RESHAPE_PRICE;
  }
  const r = await style().reshape(accountId, body, now, unlock);
  if (paid && r !== "ok") await getAccounts().refund(accountId, paid, "refund:외형 바꾸기", now);
  charged(r, "지금 그 모습이에요.");
  return changed(accountId, now, r === "unlocked" ? { unlocked: true } : {});
}

/** 30번 영구 꾸미기 사기 → 바뀐 내 정보 (입고 있던 기간제는 그대로 영구가 되므로 착용 증서도 준다) */
export async function buyPermanent(accountId: string, itemId: string, now = Date.now()): Promise<{ me: Me; lookGrant: string }> {
  const item = itemById(itemId);
  const price = permanentPrice(itemId);
  if (!item || item.kind !== "cosmetic" || !item.slot || price === null) throw new HttpError(400, "INVALID_INPUT", "영구로 살 수 없는 꾸미기예요.");
  if (item.staff && !(await isStaff(accountId))) throw new HttpError(403, "FORBIDDEN", "운영자만 받을 수 있는 꾸미기예요.");
  // 단 칭호의 상점 할인 (lib/titles — 원가 × (1 − 할인율), 1P 단위 내림). 11/17 꾸미기 상점의 영구 꾸미기라 포인트왕 할인도 — 겹치면 큰 것 하나 (lib/champPerks)
  // 12/3 전설 요리 「상점 구매가 −10%」도 — 큰 할인 하나만
  const [title, champ, chair, food] = await Promise.all([titleDiscount(accountId, now), champBoardsSafe(accountId, now), chairPerkSafe(accountId, now), foodBuyDown(accountId, now)]);
  const paid = discountedPrice(price, pickDiscount(title, perkShopDiscount(champ, chair, "shop", item.kind), food));
  const r = await style().buyPermanent(accountId, itemId, item.slot as CosmeticSlot, paid, PERMANENT_UNTIL, `shop:영구 ${itemId}`, now);
  if (r === "owned") throw new HttpError(409, "ALREADY_OWNED", "이미 영구로 가지고 있어요.");
  if (r === "ticket") throw new HttpError(409, "HAS_TICKET", "가방에 같은 꾸미기 이용권이 있어요. 먼저 입은 뒤에 영구로 바꿀 수 있어요.");
  if (r === "insufficient") throw new HttpError(409, "NOT_ENOUGH_POINTS", "포인트가 모자라요.");
  const res = await changed(accountId, now);
  return { me: res.me, lookGrant: res.lookGrant };
}

// ── 관리자: 고정 색 염색권 발급 ──

const fixedIdChars = customAlphabet("abcdefghijkmnpqrstuvwxyz23456789", 10);

/**
 * 고정 색 염색권을 새로 만들어(dyefix_*) 11번 선물함으로 보낸다 (받으면 가방에 들어간다).
 * target = "all"(선물함 규칙: 보낸 시각 전에 들어온 모든 계정) 또는 계정 id
 */
export async function issueFixedDye(
  input: { name: string; color: string; parts?: DyePart[]; count: number; target: "all" | string; note?: string },
  now = Date.now(),
): Promise<{ def: FixedDyeDef; giftId: string }> {
  const st = style();
  let targetName: string | null = null;
  if (input.target !== "all") {
    const a = await getAccounts().get(input.target, kstDay(now), now);
    if (!a.name && a.points === 0 && a.lifetimePoints === 0 && !a.hasCode && !a.createdAt) throw new HttpError(404, "NOT_FOUND", "그 계정을 찾을 수 없어요.");
    targetName = a.name;
  }
  const def: FixedDyeDef = {
    id: `dyefix_${fixedIdChars()}`,
    name: input.name,
    color: input.color,
    ...(input.parts?.length ? { parts: [...new Set(input.parts)] } : {}),
    createdAt: now,
  };
  await st.putFixed(def);
  const gift = await sendGift(
    {
      target: input.target,
      targetName,
      from: null,
      note: input.note?.trim() || `${def.name}이(가) 도착했어요. 가방에서 부위를 골라 쓰면 바로 그 색으로 염색돼요.`,
      points: 0,
      items: [{ itemId: def.id, count: input.count }],
    },
    now,
  );
  await st.logIssue({ at: now, defId: def.id, name: def.name, color: def.color, count: input.count, target: input.target, giftId: gift.id });
  return { def, giftId: gift.id };
}
