import { bagSpecies } from "@/lib/forage/catalog";
import {
  COOK_GRADE_LABEL,
  COOK_WHERE_LABEL,
  FOOD_STACK_MAX,
  FOOD_TOTAL_MAX,
  foodName,
  ING_TAGS,
  type CookWhere,
  type Ingredient,
  type Recipe,
} from "@/lib/cooking/catalog";
import { buffDurationMs, COOK_BATCH_MAX, cookRoom, matchRecipes, recipeSlots, recipeTake, timesFromBag } from "@/lib/cooking/rules";
import { buffDesc } from "@/lib/cooking/desc";
import { foodBuffsText, ingredientName, minutesText, type BookEntry } from "@/lib/cooking/view";

// 12/1 요리 창 계산 (순수 — 시험한다): 가방 재료 수, 레시피 담기, 레시피 북 줄 차례, 요리 중 글. 결과 글은 lib/cooking/copy.

/** 채집 가방(보통·대물·월척 칸) → 종 id마다 가진 수 */
export function ownedOf(bag: Readonly<Record<string, number>> | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(bag ?? {})) {
    const sp = bagSpecies(id);
    if (sp && n > 0) out[sp.id] = (out[sp.id] ?? 0) + n;
  }
  return out;
}

/** 넣은 재료를 빼고 남은 수 (qty = 칸마다 넣는 수 — 레시피를 모르면 하나씩) */
export function leftAfter(owned: Readonly<Record<string, number>>, slots: readonly (string | null)[], qty?: readonly number[]): Record<string, number> {
  const left = { ...owned };
  slots.forEach((s, i) => {
    if (s) left[s] = (left[s] ?? 0) - (qty?.[i] ?? 1);
  });
  return left;
}

/** 재료 한 칸을 채울 종 (특정 재료는 그것, 묶음은 need개 넘게 가진 것 중 가장 많은 것). 없으면 null */
function pickFor(ing: Ingredient, left: Record<string, number>, need = 1): string | null {
  const ids = typeof ing === "string" ? [ing] : ING_TAGS[ing.tag];
  let best: string | null = null;
  for (const id of ids) if ((left[id] ?? 0) >= need && (best === null || left[id] > left[best])) best = id;
  return best;
}

/** 레시피 담기: 칸마다 가방에서 고른 종 (모자란 칸은 null) + 모자란 재료 글 (「볼락 2/3」) */
export function fillRecipe(r: Pick<Recipe, "ing" | "qty">, owned: Readonly<Record<string, number>>): { slots: (string | null)[]; missing: string[] } {
  const left = { ...owned };
  const slots: (string | null)[] = [];
  const missing: string[] = [];
  r.ing.forEach((ing, k) => {
    const need = r.qty[k] ?? 1;
    const id = pickFor(ing, left, need);
    if (id) left[id] -= need;
    else missing.push(`${ingredientName(ing)} ${haveOf(ing, left)}/${need}`);
    slots.push(id);
  });
  return { slots, missing };
}

/** 그 재료 칸에 쓸 수 있는 가진 수 (묶음은 가장 많이 가진 것) */
function haveOf(ing: Ingredient, left: Readonly<Record<string, number>>): number {
  const ids = typeof ing === "string" ? [ing] : ING_TAGS[ing.tag];
  return Math.max(0, ...ids.map((id) => left[id] ?? 0));
}

/** 칸마다 넣는 수 (레시피가 보이면 그 수 — 넣은 차례와 상관없이 맞춘다, 모르는 조합은 하나씩) */
export function slotQty(slots: readonly (string | null)[], r: Pick<Recipe, "ing" | "qty"> | null): number[] {
  const out = slots.map(() => 1);
  if (!r) return out;
  const idx = slots.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
  const at = recipeSlots(
    r,
    idx.map((i) => slots[i]!),
  );
  if (at) idx.forEach((i, k) => (out[i] = r.qty[at[k]] ?? 1));
  return out;
}

/** 12/1 여러 번 만들기 고르는 칸 (×1·×5·×10·최대) — max = 재료·요리 칸으로 만들 수 있는 최대 */
export const TIMES_CHOICES = [1, 5, 10] as const;
export function timesMax(
  r: Pick<Recipe, "id" | "ing" | "qty"> | null,
  items: readonly string[],
  owned: Readonly<Record<string, number>>,
  food: Readonly<Record<string, number>>,
): number {
  if (!r) return items.length >= 2 ? 1 : 0;
  const one = recipeTake(r, items, 1);
  if (!one) return 0;
  const byBag = timesFromBag(owned, one);
  const byRoom = cookRoom(food, r.id, `x${r.id.slice(1)}`, COOK_BATCH_MAX, FOOD_STACK_MAX, FOOD_TOTAL_MAX);
  return Math.max(0, Math.min(COOK_BATCH_MAX, byBag, byRoom));
}

/** 넣은 재료 (빈 칸 빼고) */
export const filled = (slots: readonly (string | null)[]): string[] => slots.filter((s): s is string => !!s);

/** 넣은 재료로 만들 수 있는 레시피 중 화면에 보일 것: 고른 레시피가 맞으면 그것, 아니면 아는(도감·공개) 첫 레시피. 모르는 조합이면 null */
export function shownRecipe(items: readonly string[], picked: string | null, known: (id: string) => boolean): Recipe | null {
  if (items.length < 2) return null;
  const ms = matchRecipes(items);
  return ms.find((r) => r.id === picked) ?? ms.find((r) => known(r.id)) ?? null;
}

export type BookRow = BookEntry & {
  status: "ready" | "missing" | "unknown";
  missing: string[];
};

/** 레시피 북 줄: 지금 만들 수 있는 것 → 아는데 재료가 모자란 것 → 모르는 것 (같은 무리 안에서는 카탈로그 차례) */
export function bookRows(entries: readonly BookEntry[], owned: Readonly<Record<string, number>>): BookRow[] {
  const rows = entries.map((e): BookRow => {
    if (!e.known) return { ...e, status: "unknown", missing: [] };
    const { missing } = fillRecipe(e.recipe, owned);
    return { ...e, status: missing.length ? "missing" : "ready", missing };
  });
  const rank = { ready: 0, missing: 1, unknown: 2 } as const;
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rank[a.r.status] - rank[b.r.status] || a.i - b.i)
    .map((x) => x.r);
}

/** 재료 줄 글 (모자란 재료는 「볼락 없음」) — 화면은 조각마다 색을 다르게 */
export function ingParts(r: Pick<Recipe, "ing" | "qty">, owned: Readonly<Record<string, number>>): { text: string; missing: boolean }[] {
  const left = { ...owned };
  return r.ing.map((ing, k) => {
    const need = r.qty[k] ?? 1;
    const id = pickFor(ing, left, need);
    if (id) left[id] -= need;
    return id ? { text: `${ingredientName(ing)} ×${need}`, missing: false } : { text: `${ingredientName(ing)} ${haveOf(ing, left)}/${need}`, missing: true };
  });
}

/** 12/1 레시피 카드 재료 칸 (아이콘 + 넣는 수): 묶음 재료는 가방에서 고를 종(없으면 묶음 첫 종) 그림, 모자라면 「가진 수/필요한 수」 */
export type IngChip = { icon: string; name: string; need: number; have: number; missing: boolean };
export function ingChips(r: Pick<Recipe, "ing" | "qty">, owned: Readonly<Record<string, number>>): IngChip[] {
  const left = { ...owned };
  return r.ing.map((ing, k) => {
    const need = r.qty[k] ?? 1;
    const id = pickFor(ing, left, need);
    const have = haveOf(ing, left);
    if (id) left[id] -= need;
    const icon = id ?? (typeof ing === "string" ? ing : ING_TAGS[ing.tag][0]);
    return { icon, name: ingredientName(ing), need, have, missing: !id };
  });
}

/** 12/1 레시피 북 거르기 칩 (전체 · 바로 가능 · 기본 · 고급 · 희귀 · 12/3 전설) */
export type BookFilter = "all" | "ready" | "basic" | "adv" | "rare" | "legend";
export const BOOK_FILTERS: readonly { k: BookFilter; label: string }[] = [
  { k: "all", label: "전체" },
  { k: "ready", label: "바로 가능" },
  { k: "basic", label: "기본" },
  { k: "adv", label: "고급" },
  { k: "rare", label: "희귀" },
  { k: "legend", label: "전설" },
];
export function filterRows<T extends Pick<BookRow, "status" | "recipe">>(rows: readonly T[], f: BookFilter): T[] {
  if (f === "all") return [...rows];
  if (f === "ready") return rows.filter((r) => r.status === "ready");
  return rows.filter((r) => r.recipe.grade === f);
}

// ── 요리 중 (3초) ──

export const COOK_SHOW_MS = 3_000;
/** 요리 중 위 글 (지난 시간 → 글). 초 글자는 보이지 않는다 */
export function cookingCaption(elapsed: number): string {
  if (elapsed < 1_000) return "재료를 냄비에 넣었어요";
  if (elapsed < 2_200) return "보글보글 끓고 있어요";
  return "거의 다 됐어요!";
}

export type CookRunState = "waiting" | "sending" | "done" | "cancelled";

/**
 * 12/1 요리 한 번의 흐름: 냄비 연출(ms) 동안은 서버에 아무것도 보내지 않고, 연출이 끝나야 send()를 부른다.
 *  - cancel(): 연출 중이면 타이머를 지우고 true (보낸 것 없음 → 재료 그대로). 이미 보냈거나 끝났으면 false
 *  - dispose(): 창이 닫힐 때(언마운트). 연출 중이면 cancel과 같고, 보내는 중이면 답이 와도 onDone·onFail을 부르지 않는다
 * 타이머는 주입할 수 있다 (시험용)
 */
export function startCookRun<T>(o: {
  ms: number;
  send: () => Promise<T>;
  onSend?: () => void;
  onDone: (r: T) => void;
  onFail: (e: unknown) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}): { cancel: () => boolean; dispose: () => void; state: () => CookRunState } {
  const setT = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearT = o.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let state: CookRunState = "waiting";
  let detached = false;
  const timer = setT(() => {
    if (state !== "waiting") return;
    state = "sending";
    o.onSend?.();
    let p: Promise<T>;
    try {
      p = o.send();
    } catch (e) {
      p = Promise.reject(e);
    }
    p.then(
      (r) => {
        state = "done";
        if (!detached) o.onDone(r);
      },
      (e) => {
        state = "done";
        if (!detached) o.onFail(e);
      },
    );
  }, o.ms);
  const cancel = (): boolean => {
    if (state !== "waiting") return false;
    state = "cancelled";
    clearT(timer);
    return true;
  };
  return {
    cancel,
    dispose: () => {
      cancel();
      detached = true;
    },
    state: () => state,
  };
}

export const whereTitle = (where: CookWhere, name?: string): string => `요리 · ${where === "kitchen" && name ? name : COOK_WHERE_LABEL[where]}`;

export function whereLead(where: CookWhere, place?: string): string {
  // 12/1 촌캉스 마당 아궁이 (요리 자리는 모닥불 종류, 이름만 아궁이)
  if (place === "아궁이") return "아궁이 불이 활활 타요. 레시피를 고르면 가방에서 재료를 바로 담아요.";
  if (where === "grill") return "그릴에 불이 올랐어요. 레시피를 고르면 가방에서 재료를 바로 담아요.";
  if (where === "kitchen") return "부엌 불을 켰어요. 레시피를 고르면 가방에서 재료를 바로 담아요.";
  return "모닥불이 타닥타닥 타요. 레시피를 고르면 가방에서 재료를 바로 담아요.";
}

/** 등급 · 성공 확률 줄 */
export const gradeLine = (r: Pick<Recipe, "grade">, chance: number): string => `${COOK_GRADE_LABEL[r.grade]} · 성공 ${Math.round(chance * 100)}%`;

/** 레시피 카드 소개 */
export function recipeBlurb(r: Recipe): string {
  const desc = buffDesc(r.buffs[0] ?? "");
  const min = minutesText(buffDurationMs(r.id, { buffTime: 0 }));
  return desc ? `${COOK_GRADE_LABEL[r.grade]} 요리. 먹으면 ${min} 동안 ${desc}.` : `${COOK_GRADE_LABEL[r.grade]} 요리. 먹으면 ${min} 동안 ${foodBuffsText(r.id)} 버프가 걸려요.`;
}

/** 요리 칸이 가득 찼는지 (그 요리·탄 요리 칸) — 요리하기 전에 안내 */
export function foodRoomFor(food: Readonly<Record<string, number>>, recipeId: string | null, total: number, totalMax: number): string | null {
  if (total >= totalMax) return `요리 칸이 가득 찼어요. (모두 ${totalMax}개까지) 먹거나 팔고 와요.`;
  if (recipeId) {
    const burnt = `x${recipeId.slice(1)}`;
    if ((food[recipeId] ?? 0) >= FOOD_STACK_MAX || (food[burnt] ?? 0) >= FOOD_STACK_MAX)
      return `「${foodName(recipeId)}」 칸이 가득 찼어요. (한 종류 ${FOOD_STACK_MAX}개까지)`;
  }
  return null;
}
