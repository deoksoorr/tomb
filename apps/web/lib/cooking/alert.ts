import { ING_TAG_LABEL, ING_TAGS, RECIPES, type Ingredient, type Recipe } from "./catalog";
import { ingredientName, ingredientWhereShort, josa } from "./view";

// 12/7 요리 재료 알림 (운영자 「재료를 다 모으면 요리 가능하다고 좌상단에 카드」 · 「1개 부족한 거는 어디서 모으라고」). 순수 — 시험한다.
//  - 아는 레시피(처음부터 공개 · 만들어 본 것)만. 못 찾은 비밀 레시피·모르는 레시피는 알리지 않는다 (재료를 들키지 않게)
//  - 가방 재료가 바뀌어 그 상태가 막 새로 된 순간에만: 다 모음(전에 안 모였음) · 1개 부족(전에 2개 넘게 모자람)
//  - 같은 요리·같은 종류는 게임 하루 한 번 (화면이 기기에 기억 — dailyFilter)
//  - 판정은 화면에서 가방(종 id → 수)과 레시피 표로 (서버 판정 없음)

export type CookAlertKind = "ready" | "near";
/** 레시피 하나의 지금 상태: 다 모음 · 재료 1개 부족 · 그 밖 */
export type RecipeStatus = CookAlertKind | "none";

/** 알림 한 줄 (near면 모자란 재료 칸) */
export type CookAlertItem = { kind: CookAlertKind; recipe: string; name: string; miss?: Ingredient };
/** 한 장으로 묶은 알림 */
export type CookAlert = { id: number; ready: CookAlertItem[]; near: CookAlertItem[] };

/** 알림 대상 레시피: 처음부터 공개(open) 또는 만들어 본 것. 먹은 탄 요리 수가 필요한 레시피(숯 장인 정식)는 가방만으로 판정할 수 없어 뺀다 */
export function alertRecipes(first: Readonly<Record<string, string>> | null | undefined, list: readonly Recipe[] = RECIPES): Recipe[] {
  return list.filter((r) => !r.needBurnt && (r.open || !!first?.[r.id]) && (!r.secret || !!first?.[r.id]));
}

/**
 * 레시피 상태: 칸마다 한 종을 qty개 (묶음은 묶음 안 아무 종 하나로 — 서버 recipeTake와 같다). 특정 재료 칸 먼저 채우고 묶음 칸은 남은 것 중 가장 많은 종.
 * 모자란 수가 모두 합쳐 0이면 ready, 1이면 near (miss = 그 칸)
 */
export function recipeStatus(r: Pick<Recipe, "ing" | "qty">, owned: Readonly<Record<string, number>>): { status: RecipeStatus; miss?: Ingredient } {
  const left: Record<string, number> = { ...owned };
  const order = r.ing.map((_, k) => k).sort((a, b) => Number(typeof r.ing[a] !== "string") - Number(typeof r.ing[b] !== "string"));
  let short = 0;
  let miss: Ingredient | undefined;
  for (const k of order) {
    const ing = r.ing[k];
    const need = r.qty[k] ?? 1;
    const ids = typeof ing === "string" ? [ing] : ING_TAGS[ing.tag];
    let best: string | null = null;
    for (const id of ids) if ((left[id] ?? 0) > 0 && (best === null || left[id] > left[best])) best = id;
    const have = best ? Math.min(left[best], need) : 0;
    if (best) left[best] -= have;
    if (have < need) {
      short += need - have;
      miss = ing;
      if (short > 1) return { status: "none" };
    }
  }
  if (short === 0) return { status: "ready" };
  return { status: "near", miss };
}

/** 아는 레시피마다 상태 */
export function statusMap(recipes: readonly Recipe[], owned: Readonly<Record<string, number>>): Map<string, { status: RecipeStatus; miss?: Ingredient }> {
  return new Map(recipes.map((r) => [r.id, recipeStatus(r, owned)]));
}

/**
 * 바뀐 순간 고르기: 다 모음 = 전엔 다 모이지 않았다가 이제 다 모임, 1개 부족 = 전엔 2개 넘게 모자랐다가 이제 1개 부족 (요리해 재료가 줄어든 것은 알리지 않는다).
 * 전 상태가 없는 레시피(처음 보거나 새로 안 레시피)는 기준만 잡고 알리지 않는다
 */
export function newlyChanged(
  prev: ReadonlyMap<string, { status: RecipeStatus }>,
  next: ReadonlyMap<string, { status: RecipeStatus; miss?: Ingredient }>,
  recipes: readonly Pick<Recipe, "id" | "name">[],
): CookAlertItem[] {
  const out: CookAlertItem[] = [];
  for (const r of recipes) {
    const a = prev.get(r.id)?.status;
    const b = next.get(r.id);
    if (!a || !b) continue;
    if (b.status === "ready" && a !== "ready") out.push({ kind: "ready", recipe: r.id, name: r.name });
    else if (b.status === "near" && a === "none") out.push({ kind: "near", recipe: r.id, name: r.name, miss: b.miss });
  }
  return out;
}

/** 하루 한 번 기억 열쇠 */
export const dailyKey = (it: Pick<CookAlertItem, "kind" | "recipe">): string => `${it.kind}:${it.recipe}`;
/** 하루 기억 (게임 날짜 · 그날 알린 열쇠) */
export type DailySeen = { day: string; keys: string[] };

/** 오늘 이미 알린 것을 뺀다 → [알릴 것, 바뀐 기억] (날이 바뀌면 기억을 비운다) */
export function dailyFilter(items: readonly CookAlertItem[], seen: DailySeen | null, day: string): [CookAlertItem[], DailySeen] {
  const keys = new Set(seen && seen.day === day ? seen.keys : []);
  const out: CookAlertItem[] = [];
  for (const it of items) {
    const k = dailyKey(it);
    if (keys.has(k)) continue;
    keys.add(k);
    out.push(it);
  }
  return [out, { day, keys: [...keys] }];
}

/** 기억 저장값 읽기 (깨졌으면 null) */
export function parseDailySeen(raw: string | null): DailySeen | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<DailySeen>;
    return typeof o?.day === "string" && Array.isArray(o.keys) ? { day: o.day, keys: o.keys.filter((k): k is string => typeof k === "string") } : null;
  } catch {
    return null;
  }
}

/** 여러 번에 걸쳐 모인 것을 한 장으로 (같은 레시피는 다 모음이 이긴다, 앞의 차례 그대로) */
export function bundle(items: readonly CookAlertItem[]): Pick<CookAlert, "ready" | "near"> {
  const ready = new Map<string, CookAlertItem>();
  const near = new Map<string, CookAlertItem>();
  for (const it of items) {
    if (it.kind === "ready") {
      ready.set(it.recipe, it);
      near.delete(it.recipe);
    } else if (!ready.has(it.recipe)) near.set(it.recipe, it);
  }
  return { ready: [...ready.values()], near: [...near.values()] };
}

// ── 글 ──

/** 모자란 재료 이름 (묶음은 「버섯 아무거나」) */
export const missName = (ing: Ingredient): string => (typeof ing === "string" ? ingredientName(ing) : `${ING_TAG_LABEL[ing.tag]} 아무거나`);

/** 한 줄 제목: 「고등어 숯불구이 만들 수 있어요」 · 「고등어 숯불구이까지 석탄 1개!」 */
export function itemTitle(it: CookAlertItem): string {
  if (it.kind === "ready") return `${it.name} 만들 수 있어요`;
  return `${it.name}까지 ${it.miss ? missName(it.miss) : "재료"} 1개!`;
}

/** 1개 부족 아래 줄 (얻는 곳): 「석탄은 언덕·사냥터 입구에서 캐요」 · 「버섯 아무거나 · 숲·캠핑장 숲에서 채집해요」. 다 모음은 null */
export function itemWhere(it: CookAlertItem): string | null {
  if (it.kind !== "near" || !it.miss) return null;
  const where = ingredientWhereShort(it.miss);
  if (!where) return null;
  const name = missName(it.miss);
  return typeof it.miss === "string" ? `${name}${josa(name, "은", "는")} ${where}` : `${name} · ${where}`;
}

/** 묶음 제목: 하나면 그 줄, 여럿이면 「요리 3가지를 만들 수 있어요 · 2가지는 재료 1개만 더」 */
export function alertTitle(a: Pick<CookAlert, "ready" | "near">): string {
  const all = [...a.ready, ...a.near];
  if (all.length === 1) return itemTitle(all[0]);
  if (!a.near.length) return `요리 ${a.ready.length}가지를 만들 수 있어요`;
  if (!a.ready.length) return `요리 ${a.near.length}가지가 재료 1개만 더 있으면 돼요`;
  return `요리 ${a.ready.length}가지를 만들 수 있어요 · ${a.near.length}가지는 재료 1개만 더`;
}

/** 폰 칩용 짧은 제목 (여럿일 때만 줄인다): 「요리 2가지 가능 · 1가지는 1개만 더」 */
export function alertShort(a: Pick<CookAlert, "ready" | "near">): string {
  if (a.ready.length + a.near.length === 1 || !a.ready.length || !a.near.length) return alertTitle(a);
  return `요리 ${a.ready.length}가지 가능 · ${a.near.length}가지는 1개만 더`;
}

/** 알림 전체 줄 (다 모음 먼저) */
export const alertItems = (a: Pick<CookAlert, "ready" | "near">): CookAlertItem[] => [...a.ready, ...a.near];
