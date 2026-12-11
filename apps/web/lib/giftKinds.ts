import { itemById, itemName } from "@tomb/protocol";
import { FOOD_STACK_MAX, FOOD_TOTAL_MAX, foodName, isFoodId } from "./cooking/catalog";
import { BAG_MAX, CAT_LABEL, isSpeciesId, speciesById } from "./forage/catalog";

// 12/2 관리자 선물에 채집 재료·요리도 넣는다. 선물 아이템 id에 앞머리를 붙여 상점 아이템과 나눈다
//  - "mat:{종 id}"  → 받을 때 채집 가방(forage:{a}:bag)에 (12/10 한 종 한도 없음 — 전체는 받는 계정의 가방 한도, 보낼 때는 BAG_MAX까지)
//  - "food:{요리 id}" → 받을 때 요리 칸(cook:{a}:food)에 (한 종류 FOOD_STACK_MAX, 전체 FOOD_TOTAL_MAX)
//  - 앞머리 없음 → 지금처럼 상점 카탈로그 아이템 (가방 이용권·꾸미기 기간)
// 자리가 모자라면 받기를 통째로 거절한다 (선물은 선물함에 그대로 — 비우고 다시 받으면 된다)

export const GIFT_MAT = "mat:";
export const GIFT_FOOD = "food:";

export type GiftKind = "item" | "mat" | "food";

/** 선물 아이템 id → 종류와 실제 id */
export function giftKindOf(itemId: string): { kind: GiftKind; id: string } {
  if (itemId.startsWith(GIFT_MAT)) return { kind: "mat", id: itemId.slice(GIFT_MAT.length) };
  if (itemId.startsWith(GIFT_FOOD)) return { kind: "food", id: itemId.slice(GIFT_FOOD.length) };
  return { kind: "item", id: itemId };
}

/** 관리자 선물로 보낼 수 있는 id: 상점 카탈로그 전부(별자리·골목·셀렉트숍 전용 포함) + 채집 재료 + 요리 */
export function isAdminGiftItem(itemId: string): boolean {
  const { kind, id } = giftKindOf(itemId);
  if (kind === "mat") return isSpeciesId(id);
  if (kind === "food") return isFoodId(id);
  return !!itemById(id);
}

/** 한 줄 개수 상한: 재료는 가방 한 칸, 요리는 한 종류 상한, 아이템은 maxItem */
export function giftCountMax(itemId: string, maxItem: number): number {
  const { kind } = giftKindOf(itemId);
  return kind === "mat" ? Math.min(maxItem, GIFT_MAT_TOTAL_MAX) : kind === "food" ? Math.min(maxItem, FOOD_STACK_MAX) : maxItem;
}

/** 한 선물에 넣는 재료·요리 총합 상한 (가방·요리 칸 전체보다 많으면 절대 받을 수 없다) */
export const GIFT_MAT_TOTAL_MAX = BAG_MAX;
export const GIFT_FOOD_TOTAL_MAX = FOOD_TOTAL_MAX;

/** 선물 아이템 이름 (관리자 화면·선물함 공용) */
export function giftItemLabel(itemId: string): string {
  const { kind, id } = giftKindOf(itemId);
  if (kind === "mat") return speciesById(id)?.name ?? id;
  if (kind === "food") return foodName(id);
  return itemName(id);
}

/** 재료면 갈래 이름 (물고기·곤충…), 요리면 "요리", 아이템이면 null */
export function giftKindLabel(itemId: string): string | null {
  const { kind, id } = giftKindOf(itemId);
  if (kind === "mat") {
    const s = speciesById(id);
    return s ? CAT_LABEL[s.cat] : "재료";
  }
  return kind === "food" ? "요리" : null;
}

/** 선물에 든 재료·요리 묶음 (받을 때 자리 확인용, 같은 id는 더한다) */
export function giftBagNeeds(items: readonly { itemId: string; count: number }[]): { mat: Map<string, number>; food: Map<string, number> } {
  const mat = new Map<string, number>();
  const food = new Map<string, number>();
  for (const it of items) {
    const { kind, id } = giftKindOf(it.itemId);
    if (it.count <= 0) continue;
    if (kind === "mat") mat.set(id, (mat.get(id) ?? 0) + it.count);
    else if (kind === "food") food.set(id, (food.get(id) ?? 0) + it.count);
  }
  return { mat, food };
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
