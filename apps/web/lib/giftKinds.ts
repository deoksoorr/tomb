import { AVATAR_BODIES, BOUTIQUE_BODIES, ALLEY_BODIES, isShopListed, isTitleId, itemById, itemName, PREMIUM_BODIES, QUEST_BODIES, SELECT_BODIES, type ItemDef } from "@tomb/protocol";
import { giftTermLabel, type GiftItem } from "./types";
import { FOOD_STACK_MAX, FOOD_TOTAL_MAX, foodName, isFoodId } from "./cooking/catalog";
import { BAG_LEVEL_MAX, BAG_MAX, CAT_LABEL, isSpeciesId, speciesById } from "./forage/catalog";
import { STAMP_CAP } from "./forage/quests/catalog";
import { furnitureById, isFreeSkin, MAX_OWN_PER_ITEM } from "./housing/catalog";
import { yachtOwnMax } from "./yacht/gear";
import { yachtShopRow } from "./yacht/shopCatalog";
import { GEAR, POTION_MAX_STACK, potionById } from "./rpg/catalog";
import { isMatId, MAT_INFO, SG_GRADE_NAMES, SG_INV_MAX, SG_PIECE_LABEL, SG_PIECES, SG_SET_INFO, SG_SETS } from "./rpg/setGear";
import { GEAR_INV_MAX } from "./rpg/character";
import { DEEP_SEAL_MAX } from "./deep/state";
import { MATE_SCALE_MAX } from "./deep/mates";
import { SNACK, SNACK_HOLD_MAX, type SnackKind } from "./sea/gull";
import { titleDef, TITLE_RECHECK } from "./titles";

// 12/2 관리자 선물에 채집 재료·요리도 넣는다. 선물 아이템 id에 앞머리를 붙여 상점 아이템과 나눈다
//  - "mat:{종 id}"  → 받을 때 채집 가방(forage:{a}:bag)에 (12/10 한 종 한도 없음 — 전체는 받는 계정의 가방 한도, 보낼 때는 BAG_MAX까지)
//  - "food:{요리 id}" → 받을 때 요리 칸(cook:{a}:food)에 (한 종류 FOOD_STACK_MAX, 전체 FOOD_TOTAL_MAX)
//  - 앞머리 없음 → 지금처럼 상점 카탈로그 아이템 (가방 이용권·꾸미기 기간)
//  - "deep:pearl"   → 12/12 심해 진주 count개 (받을 때 캐릭터 dp.pr에 — 각인 배수 같은 건 붙이지 않는다, 한 줄 1~GIFT_PEARL_MAX)
// 12/12 운영자 「모든 아이템은 다 운영자가 보낼 수 있게」: 아래 갈래를 더한다 (받기 — lib/store/gifts.ts GIFT_CLAIM_LUA · 라우트 app/api/gifts/[id])
//  - "body:{외형}"     → 소장 외형 목록(acct:{a}:style bodies)에 (입은 외형은 그대로, 이미 있으면 그대로)
//  - "title:{칭호}"    → 칭호 알림 기록(titles:ann:{a})에 — 한 번 알린 칭호는 남는다는 칭호 규칙 그대로 (지금 주인·기간·매니저·운영자 칭호는 못 보낸다)
//  - "house:{가구}"    → 집 가구 가방 (집이 있어야 받는다. 받기는 대기 칸에 넣고 곧바로 집 가방으로 — lib/giftDeliver)
//  - "yacht:{물건}"    → 요트 보관함 (요트 없어도 받는다 — 선박용품점과 같은 한 종류 상한)
//  - "rpg:g:{장비}" · "rpg:p:{물약}" · "rpg:m:{재료}" · "rpg:sg:{세트}{부위}{직급}" · "deep:seal" · "deep:scale" → 사냥 캐릭터 (대기 칸 → 캐릭터)
//  - "quest:stamp" 의뢰 도장 · "forage:bag" 채집 가방 넓히기 한 단계 · "snack:{plain|spicy}" 갈매기 과자 · "ticket:{raft|farm}" 무료 입장권
// 자리가 모자라면 받기를 통째로 거절한다 (선물은 선물함에 그대로 — 비우고 다시 받으면 된다)

export const GIFT_MAT = "mat:";
export const GIFT_FOOD = "food:";
export const GIFT_PEARL = "deep:pearl";
export const GIFT_BODY = "body:";
export const GIFT_TITLE = "title:";
export const GIFT_HOUSE = "house:";
export const GIFT_YACHT = "yacht:";
export const GIFT_RPG = "rpg:";
export const GIFT_SEAL = "deep:seal";
export const GIFT_SCALE = "deep:scale";
export const GIFT_STAMP = "quest:stamp";
export const GIFT_BAGLV = "forage:bag";
export const GIFT_SNACK = "snack:";
export const GIFT_TICKET = "ticket:";
/** 12/12 진주 선물 한 줄(한 선물) 상한 */
export const GIFT_PEARL_MAX = 1_000;
/** 12/12 무료 입장권을 들고 있을 수 있는 수 (좌대·양식장 따로) */
export const GIFT_TICKET_HOLD_MAX = 20;
/** 12/12 한 줄 개수 상한 중 가장 큰 값 (요청 검증 첫 관문 — 갈래마다 giftCountMax로 다시 본다) */
export const GIFT_COUNT_CEIL = 9_999;

export type GiftKind = "item" | "mat" | "food" | "pearl" | "body" | "title" | "house" | "yacht" | "rpg" | "stamp" | "baglv" | "snack" | "ticket";
export type TicketGiftKind = "raft" | "farm";

/** 선물 아이템 id → 종류와 실제 id (rpg는 대기 칸 필드: "g:w_ruler"·"p:p_coffee"·"m:m_doc"·"sg:012"·"sl"·"fs") */
export function giftKindOf(itemId: string): { kind: GiftKind; id: string } {
  if (itemId === GIFT_PEARL) return { kind: "pearl", id: "pearl" };
  if (itemId === GIFT_SEAL) return { kind: "rpg", id: "sl" };
  if (itemId === GIFT_SCALE) return { kind: "rpg", id: "fs" };
  if (itemId === GIFT_STAMP) return { kind: "stamp", id: "st" };
  if (itemId === GIFT_BAGLV) return { kind: "baglv", id: "lv" };
  if (itemId.startsWith(GIFT_MAT)) return { kind: "mat", id: itemId.slice(GIFT_MAT.length) };
  if (itemId.startsWith(GIFT_FOOD)) return { kind: "food", id: itemId.slice(GIFT_FOOD.length) };
  if (itemId.startsWith(GIFT_BODY)) return { kind: "body", id: itemId.slice(GIFT_BODY.length) };
  if (itemId.startsWith(GIFT_TITLE)) return { kind: "title", id: itemId.slice(GIFT_TITLE.length) };
  if (itemId.startsWith(GIFT_HOUSE)) return { kind: "house", id: itemId.slice(GIFT_HOUSE.length) };
  if (itemId.startsWith(GIFT_YACHT)) return { kind: "yacht", id: itemId.slice(GIFT_YACHT.length) };
  if (itemId.startsWith(GIFT_RPG)) return { kind: "rpg", id: itemId.slice(GIFT_RPG.length) };
  if (itemId.startsWith(GIFT_SNACK)) return { kind: "snack", id: itemId.slice(GIFT_SNACK.length) };
  if (itemId.startsWith(GIFT_TICKET)) return { kind: "ticket", id: itemId.slice(GIFT_TICKET.length) };
  return { kind: "item", id: itemId };
}

// ── 갈래별 판정 ──

/** 보낼 수 있는 외형: 사거나 받아야 하는 것 전부 (처음 6종은 원래 무료, 운영자 전용은 뺀다) */
export const GIFT_BODIES: readonly { id: string; label: string; desc: string }[] = [...PREMIUM_BODIES, ...QUEST_BODIES, ...ALLEY_BODIES, ...SELECT_BODIES, ...BOUTIQUE_BODIES];
const giftBodySet = new Set(GIFT_BODIES.map((b) => b.id));
export const isGiftBody = (id: string) => giftBodySet.has(id);
export const bodyLabel = (id: string) => AVATAR_BODIES.find((b) => b.id === id)?.label ?? id;

/** 보낼 수 있는 칭호: 한 번 얻으면 남는 칭호만 (지금 주인·기간·매니저·운영자 전용·기준 층을 다시 보는 칭호는 기록으로만 — 보내도 바로 빠진다) */
export function isGiftTitle(id: string): boolean {
  if (!isTitleId(id)) return false;
  const d = titleDef(id);
  return !!d && !d.transient && !d.holder && !d.timed && !d.manager && !d.staffOnly && !TITLE_RECHECK.has(id);
}

/** 보낼 수 있는 집 물건: 가구 카탈로그 전부 (집에 딸린 캠핑장 기본 가구·처음부터 가진 무료 바닥·벽은 뺀다) */
export function isGiftHouseItem(id: string): boolean {
  const d = furnitureById(id);
  return !!d && !d.fixture && !isFreeSkin(id);
}

/** 보낼 수 있는 요트 물건: 선박용품점 목록 (처음부터 가진 기본·도장 칸은 뺀다 — 도장은 물건이 아니라 하기) */
export function isGiftYachtItem(id: string): boolean {
  const r = yachtShopRow(id);
  return !!r && r.source !== "free" && r.kind !== "paint";
}

/** 세트 장비 필드 "sg:{세트}{부위}{직급}" → 숫자 셋 (심해 세트는 대리급 하나뿐) */
export function giftSgOf(field: string): { s: number; p: number; g: number } | null {
  const m = /^sg:([0-4])([0-4])([0-3])$/.exec(field);
  if (!m) return null;
  const [s, p, g] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (SG_SETS[s] === "deep" && g !== 1) return null;
  return { s, p, g };
}

/** 사냥 대기 칸 필드가 맞는지 */
export function isGiftRpgField(f: string): boolean {
  if (f === "sl" || f === "fs") return true;
  if (f.startsWith("g:")) return GEAR.some((g) => g.id === f.slice(2));
  if (f.startsWith("p:")) return !!potionById(f.slice(2));
  if (f.startsWith("m:")) return isMatId(f.slice(2));
  return !!giftSgOf(f);
}

const SNACK_KINDS_SET = new Set<string>(Object.keys(SNACK));
const TICKET_NAME: Record<TicketGiftKind, string> = { raft: "캠핑장 좌대 무료 입장권", farm: "바닷가 양식장 무료 입장권" };
export const isTicketGiftKind = (k: string): k is TicketGiftKind => k === "raft" || k === "farm";

/** 12/12 운영자 전용 꾸미기는 선물로도 못 보낸다 (운영자 계정은 원래 다 입는다 — 다른 계정에 가도 서버가 벗긴다) */
const giftableItem = (it: ItemDef | undefined): it is ItemDef => !!it && !it.staff;

/** 관리자 선물로 보낼 수 있는 id: 위 갈래 전부 */
export function isAdminGiftItem(itemId: string): boolean {
  const { kind, id } = giftKindOf(itemId);
  switch (kind) {
    case "pearl":
    case "stamp":
    case "baglv":
      return true;
    case "mat":
      return isSpeciesId(id);
    case "food":
      return isFoodId(id);
    case "body":
      return isGiftBody(id);
    case "title":
      return isGiftTitle(id);
    case "house":
      return isGiftHouseItem(id);
    case "yacht":
      return isGiftYachtItem(id);
    case "rpg":
      return isGiftRpgField(id);
    case "snack":
      return SNACK_KINDS_SET.has(id);
    case "ticket":
      return isTicketGiftKind(id);
    default:
      return giftableItem(itemById(id));
  }
}

/** 한 줄 개수 상한: 그 칸의 상한 (한 번에 받아도 넘치지 않을 만큼). maxItem = 상점 아이템 상한 (GIFT_MAX_COUNT) */
export function giftCountMax(itemId: string, maxItem: number): number {
  const { kind, id } = giftKindOf(itemId);
  switch (kind) {
    case "pearl":
      return GIFT_PEARL_MAX;
    case "mat":
      return Math.min(maxItem, GIFT_MAT_TOTAL_MAX);
    case "food":
      return Math.min(maxItem, FOOD_STACK_MAX);
    case "body":
    case "title":
      return 1;
    case "house":
      return MAX_OWN_PER_ITEM;
    case "yacht": {
      const r = yachtShopRow(id);
      return r ? yachtOwnMax(r) : 1;
    }
    case "rpg":
      if (id === "sl") return DEEP_SEAL_MAX;
      if (id === "fs") return MATE_SCALE_MAX;
      if (id.startsWith("g:")) return GEAR_INV_MAX;
      if (id.startsWith("p:")) return POTION_MAX_STACK;
      if (id.startsWith("m:")) return GIFT_COUNT_CEIL;
      return SG_INV_MAX;
    case "stamp":
      return STAMP_CAP;
    case "baglv":
      return BAG_LEVEL_MAX;
    case "snack":
      return SNACK_HOLD_MAX;
    case "ticket":
      return GIFT_TICKET_HOLD_MAX;
    default:
      return maxItem;
  }
}

/** 한 선물에 넣는 재료·요리 총합 상한 (가방·요리 칸 전체보다 많으면 절대 받을 수 없다) */
export const GIFT_MAT_TOTAL_MAX = BAG_MAX;
export const GIFT_FOOD_TOTAL_MAX = FOOD_TOTAL_MAX;

// ── 기간 규칙 (12/12 「그 물건에 맞는 것만」) ──

/**
 * 고를 수 있는 받는 방식. null = 개수로만 (기간 없음 — 폭죽·묘비 꾸미기·염색권·외형·가구…)
 *  - ticket: 기본(가방에 24시간 이용권 count개 — 상점에서 하루권으로 파는 꾸미기만)
 *  - days: N일 (바로 옷장에), perm: 영구 소장
 * 상점 꾸미기·계절 꾸미기 = 셋 다 · 1위·긴급 의뢰 대여(레이스 오라·1위 모자·사이렌 모자) = 날 수만 (게임에서도 기간 대여라 영구는 막는다)
 * 펫·탈것·동료 물고기 = 영구만 (게임에서 영구로만 얻는다) · 그 밖 한정 꾸미기(수레·부티크·유령선·이벤트·좌대 코디…) = 날 수·영구
 */
export type GiftTermRule = { ticket: boolean; days: boolean; perm: boolean };
export function giftTermRule(itemId: string): GiftTermRule | null {
  const { kind, id } = giftKindOf(itemId);
  if (kind !== "item") return null;
  const it = itemById(id);
  if (!it || it.kind !== "cosmetic" || !it.slot) return null;
  if (it.champ || it.chair || it.deepRace || it.urgent || it.slot === "raceAura") return { ticket: false, days: true, perm: false };
  if (it.slot === "pet" || it.slot === "mate") return { ticket: false, days: false, perm: true };
  if (isShopListed(it) || it.seasonSet) return { ticket: true, days: true, perm: true };
  return { ticket: false, days: true, perm: true };
}
/** 처음 담을 때 고르는 방식: 이용권을 못 받으면 영구(되면) 아니면 7일 */
export function giftDefaultTerm(itemId: string): "perm" | "7d" | undefined {
  const r = giftTermRule(itemId);
  if (!r || r.ticket) return undefined;
  return r.perm ? "perm" : "7d";
}
/** 이 줄의 기간이 규칙에 맞는지 (term 없음 = 이용권·개수) */
export function giftTermOk(itemId: string, term: string | null | undefined): boolean {
  const r = giftTermRule(itemId);
  if (!term) return !r || r.ticket;
  if (!r) return false;
  return term === "perm" ? r.perm : r.days;
}

// ── 이름·글 ──

/** 세트 장비 이름 「야근 세트 무기 (과장급)」 */
function sgLabel(f: string): string {
  const v = giftSgOf(f);
  if (!v) return f;
  const set = SG_SET_INFO[SG_SETS[v.s]];
  return `${set.pieces[SG_PIECES[v.p]] ?? `${set.name} ${SG_PIECE_LABEL[SG_PIECES[v.p]]}`} (${SG_GRADE_NAMES[v.g]})`;
}
function rpgLabel(f: string): string {
  if (f === "sl") return "결재권자의 인장";
  if (f === "fs") return "동료 물고기 비늘";
  if (f.startsWith("g:")) return GEAR.find((g) => g.id === f.slice(2))?.name ?? f;
  if (f.startsWith("p:")) return potionById(f.slice(2))?.name ?? f;
  if (f.startsWith("m:")) return isMatId(f.slice(2)) ? MAT_INFO[f.slice(2) as keyof typeof MAT_INFO].name : f;
  return sgLabel(f);
}

/** 선물 아이템 이름 (관리자 화면·선물함 공용) */
export function giftItemLabel(itemId: string): string {
  const { kind, id } = giftKindOf(itemId);
  switch (kind) {
    case "pearl":
      return "심해 진주";
    case "mat":
      return speciesById(id)?.name ?? id;
    case "food":
      return foodName(id);
    case "body":
      return `외형 「${bodyLabel(id)}」`;
    case "title":
      return `칭호 「${titleDef(id)?.name ?? id}」`;
    case "house":
      return furnitureById(id)?.name ?? id;
    case "yacht":
      return yachtShopRow(id)?.name ?? id;
    case "rpg":
      return rpgLabel(id);
    case "stamp":
      return "의뢰 도장";
    case "baglv":
      return "채집 가방 넓히기";
    case "snack":
      return SNACK[id as SnackKind]?.name ?? id;
    case "ticket":
      return isTicketGiftKind(id) ? TICKET_NAME[id] : id;
    default:
      return itemName(id);
  }
}

/** 개수가 「n개」로 읽히는 갈래 (재화·도장 — 「×n」보다 자연스럽다) */
const COUNT_WORD: ReadonlySet<GiftKind> = new Set(["pearl", "stamp"]);

/** 선물 한 줄 글: 기간 선물은 "밀짚모자 (7일)", 진주는 "심해 진주 22개", 외형·칭호는 이름만, 나머지는 "밀짚모자 ×2" (관리자 화면·선물함·감사 기록 공용) */
export function giftItemText(i: Pick<GiftItem, "itemId" | "count" | "term">): string {
  if (i.term) return `${giftItemLabel(i.itemId)} (${giftTermLabel(i.term)})`;
  const { kind, id } = giftKindOf(i.itemId);
  if (COUNT_WORD.has(kind) || (kind === "rpg" && (id === "sl" || id === "fs" || id.startsWith("m:")))) return `${giftItemLabel(i.itemId)} ${i.count.toLocaleString("ko-KR")}개`;
  if (kind === "body" || kind === "title") return giftItemLabel(i.itemId);
  if (kind === "baglv") return `${giftItemLabel(i.itemId)} ${i.count}단계`;
  if (kind === "ticket") return `${giftItemLabel(i.itemId)} ${i.count}장`;
  return `${giftItemLabel(i.itemId)} ×${i.count}`;
}

/** 재료면 갈래 이름 (물고기·곤충…), 요리면 "요리", 상점 아이템이면 null (관리자 담은 줄의 작은 글) */
export function giftKindLabel(itemId: string): string | null {
  const { kind, id } = giftKindOf(itemId);
  switch (kind) {
    case "mat": {
      const s = speciesById(id);
      return s ? CAT_LABEL[s.cat] : "재료";
    }
    case "food":
      return "요리";
    case "pearl":
      return `최대 ${GIFT_PEARL_MAX.toLocaleString("ko-KR")}개`;
    case "body":
      return "외형 (영구)";
    case "title":
      return "칭호 (영구)";
    case "house":
      return `집 가구 · 한 종류 ${MAX_OWN_PER_ITEM}개까지`;
    case "yacht":
      return `요트 보관함 · 최대 ${giftCountMax(itemId, 1)}개`;
    case "rpg":
      return `사냥 · 최대 ${giftCountMax(itemId, 1).toLocaleString("ko-KR")}개`;
    case "stamp":
      return `최대 ${STAMP_CAP.toLocaleString("ko-KR")}개`;
    case "baglv":
      return `최대 ${BAG_LEVEL_MAX}단계`;
    case "snack":
      return `들고 있기 ${SNACK_HOLD_MAX}개까지`;
    case "ticket":
      return `2시간 · ${GIFT_TICKET_HOLD_MAX}장까지`;
    default:
      return null;
  }
}

// ── 받기 준비 (메모리·Redis 공용) ──

/** 12/12 선물에 든 진주 합 (한 선물 GIFT_PEARL_MAX까지 — 보낼 때 검증) */
export function giftPearls(items: readonly { itemId: string; count: number }[]): number {
  return items.reduce((a, it) => a + (giftKindOf(it.itemId).kind === "pearl" && it.count > 0 ? it.count : 0), 0);
}

/** 갈래 하나의 묶음 (같은 id는 더한다) */
export function giftNeedsOf(items: readonly { itemId: string; count: number; term?: unknown }[], kind: GiftKind): Map<string, number> {
  const m = new Map<string, number>();
  for (const it of items) {
    const k = giftKindOf(it.itemId);
    if (k.kind !== kind || it.count <= 0) continue;
    m.set(k.id, (m.get(k.id) ?? 0) + it.count);
  }
  return m;
}

/** 선물에 든 재료·요리 묶음 (받을 때 자리 확인용, 같은 id는 더한다) */
export function giftBagNeeds(items: readonly { itemId: string; count: number }[]): { mat: Map<string, number>; food: Map<string, number> } {
  return { mat: giftNeedsOf(items, "mat"), food: giftNeedsOf(items, "food") };
}

/** 받을 자리 판정 (메모리 구현용 — Redis는 GIFT_CLAIM_LUA가 같은 규칙). have = 그 칸 수, total = 전체 수 */
export function giftRoomOk(need: Map<string, number>, have: (id: string) => number, total: number, perKind: number, totalMax: number): boolean {
  let sum = 0;
  for (const [id, n] of need) {
    if (have(id) + n > perKind) return false;
    sum += n;
  }
  return sum === 0 || total + sum <= totalMax;
}
