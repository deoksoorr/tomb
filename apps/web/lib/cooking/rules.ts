import {
  BURNT_MINUTES,
  MYSTERY_MINUTES,
  buffById,
  COOK_CHANCE,
  COOK_MINUTES,
  COOK_TITLES,
  COOK_XP,
  COOK_XP_COURSE,
  COSMETIC_MAX,
  courseById,
  COURSES,
  fnValueOf,
  foodBasePrice,
  FUNCTIONAL_MAX,
  GREAT_CHANCE,
  ING_TAGS,
  isBurntId,
  isFnBuff,
  MYSTERY_BUFF,
  MYSTERY_FOOD,
  RECIPES,
  recipeOfFood,
  SOOT_BUFF,
  type Course,
  type CookPerk,
  type CookTitleId,
  type FnKind,
  type Ingredient,
  type Recipe,
} from "./catalog";
import { COURSE_CHANCE, COURSE_PARTS_MAX, COURSE_PARTS_MIN, COURSE_TIME_MUL } from "./courseData";

// 요리 규칙 (순수 함수 — 서버가 굴리고, 화면은 같은 식으로 확률·남은 시간을 보여 준다)

/** 걸린 버프 한 개. at = 붙은 시각 (가장 오래된 것을 밀어낼 때), until = 끝나는 시각 */
export type ActiveBuff = { id: string; at: number; until: number };

/** 끝나지 않은 버프만 */
export const liveBuffs = (list: readonly ActiveBuff[], now: number): ActiveBuff[] => list.filter((b) => b.until > now && !!buffById(b.id));

/** 성공 확률 = 등급 확률(고정) + 칭호 (최대 100%) — 12/2 숙련도 없앰 (만든 수는 기록으로만 남는다) */
export function successChance(r: Pick<Recipe, "grade">, perk: Pick<CookPerk, "success">): number {
  return Math.min(1, Math.round((COOK_CHANCE[r.grade] + perk.success) * 1e6) / 1e6);
}

/** 성공했을 때 대성공(2인분) 확률 = 10% + 칭호 */
export function greatChance(perk: Pick<CookPerk, "great">): number {
  return Math.min(1, Math.round((GREAT_CHANCE + perk.great) * 1e6) / 1e6);
}

/** mystery = 맞는 레시피가 없는 재료 → 정체불명 죽 */
export type CookOutcome = "great" | "ok" | "burnt" | "mystery";
/** 서버 굴림: 먼저 성공/실패, 성공이면 대성공 */
export function rollOutcome(chance: number, great: number, rand: () => number): CookOutcome {
  if (rand() >= chance) return "burnt";
  return rand() < great ? "great" : "ok";
}

/** 요리 경험치 (실패도 같다) */
export const cookXpOf = (r: Pick<Recipe, "grade">): number => COOK_XP[r.grade];

/** 재료 한 칸이 그 종을 받는지 */
export const ingMatches = (ing: Ingredient, speciesId: string): boolean => (typeof ing === "string" ? ing === speciesId : ING_TAGS[ing.tag].includes(speciesId));

/** 넣은 재료(종 id 여러 개, 차례 상관없음)를 레시피 칸에 맞춘 차례 — slot[i] = items[i]가 들어간 칸 번호. 안 맞으면 null (칸마다 하나씩 — 묶음은 아무거나) */
export function recipeSlots(r: Pick<Recipe, "ing">, items: readonly string[]): number[] | null {
  if (items.length !== r.ing.length) return null;
  const used = new Array<boolean>(items.length).fill(false);
  const slot = new Array<number>(items.length).fill(-1);
  const fill = (k: number): boolean => {
    if (k === r.ing.length) return true;
    for (let i = 0; i < items.length; i++) {
      if (used[i] || !ingMatches(r.ing[k], items[i])) continue;
      used[i] = true;
      slot[i] = k;
      if (fill(k + 1)) return true;
      used[i] = false;
    }
    return false;
  };
  return fill(0) ? slot : null;
}

/** 넣은 재료가 이 레시피에 맞는지 */
export const recipeAccepts = (r: Pick<Recipe, "ing">, items: readonly string[]): boolean => recipeSlots(r, items) !== null;

/** 12/1 그 레시피로 times번 만들 때 가방에서 뺄 종 id → 개수 (칸마다 넣는 수 qty × times). 안 맞으면 null */
export function recipeTake(r: Pick<Recipe, "ing" | "qty">, items: readonly string[], times = 1): Record<string, number> | null {
  const slot = recipeSlots(r, items);
  if (!slot) return null;
  const out: Record<string, number> = {};
  items.forEach((id, i) => (out[id] = (out[id] ?? 0) + (r.qty[slot[i]] ?? 1) * times));
  return out;
}

/** 12/1 여러 번 만들기 한 번에 최대 (요리 칸 한 종류 20개 — 모두 대성공이어도 칸 안) */
export const COOK_BATCH_MAX = 10;
/**
 * 12/1 요리 칸이 받아 줄 수 있는 만들기 수 (want 이하). 한 번이면 예전처럼 요리·탄 요리 칸에 하나라도 자리가 있으면 1 (대성공 두 번째는 넘치면 못 담는다).
 * 여러 번이면 굴리기 전에 최악을 담을 수 있는 만큼만 — 모두 대성공(요리 2n, 전체 2n)·모두 탄 요리(탄 요리 n)
 */
export function cookRoom(food: Readonly<Record<string, number>>, foodId: string, burntId: string, want: number, perKind: number, total: number): number {
  const sum = Object.values(food).reduce((n, v) => n + v, 0);
  const hf = food[foodId] ?? 0;
  const hb = food[burntId] ?? 0;
  if (sum >= total || hf >= perKind || hb >= perKind) return 0;
  if (want <= 1) return 1;
  const byFood = Math.floor((perKind - hf) / 2);
  const byBurnt = foodId === burntId ? byFood : perKind - hb;
  const byTotal = Math.floor((total - sum) / 2);
  return Math.max(1, Math.min(want, byFood, byBurnt, byTotal));
}

/** 12/1 가진 재료로 그 레시피를 몇 번 만들 수 있는지 (take1 = 한 번에 뺄 종 → 개수) */
export function timesFromBag(owned: Readonly<Record<string, number>>, take1: Readonly<Record<string, number>>): number {
  let n = Infinity;
  for (const [id, k] of Object.entries(take1)) n = Math.min(n, Math.floor((owned[id] ?? 0) / k));
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/** 이 재료로 만들 수 있는 레시피들 (카탈로그 차례) */
export const matchRecipes = (items: readonly string[], list: readonly Recipe[] = RECIPES): Recipe[] => list.filter((r) => recipeAccepts(r, items));

/** 종 id → 개수 (가방에서 꺼낼 묶음) */
export function countItems(items: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of items) out[id] = (out[id] ?? 0) + 1;
  return out;
}

/** 버프 지속 (ms): 등급 시간 × (1 + 칭호 버프 시간). 탄 요리(탄 코스 포함)는 BURNT_MINUTES, 정체불명 죽은 MYSTERY_MINUTES, 코스는 courseMinutes */
export function buffDurationMs(foodId: string, perk: Pick<CookPerk, "buffTime">): number {
  const c = courseById(foodId);
  const r = recipeOfFood(foodId);
  const min = c ? courseMinutes(c) : foodId === MYSTERY_FOOD ? MYSTERY_MINUTES : isBurntId(foodId) || !r ? BURNT_MINUTES : COOK_MINUTES[r.grade];
  return Math.round(min * 60_000 * (1 + perk.buffTime));
}

/** 그 요리를 먹으면 붙는 버프 id (탄 요리·탄 코스는 얼굴 그을음, 코스는 들어간 요리 버프를 합친 것) */
export function buffsOfFood(foodId: string): readonly string[] {
  if (foodId === MYSTERY_FOOD) return [MYSTERY_BUFF];
  if (isBurntId(foodId)) return [SOOT_BUFF];
  const c = courseById(foodId);
  if (c) return courseBuffs(c);
  return recipeOfFood(foodId)?.buffs ?? [];
}

// ── 12/3 코스 요리 (만든 요리 2~3개 → 한 상) ──

const courseBuffCache = new Map<string, readonly string[]>();
/**
 * 코스 버프 = 들어간 요리 버프를 요리 차례대로 합친 것 (먹기 칸 규칙 그대로):
 *  - 꾸미기: 칸마다 하나 (먼저 나온 것), 모두 COSMETIC_MAX개까지
 *  - 기능: 서로 다른 종류 FUNCTIONAL_MAX개까지 (먼저 나온 두 종류 — 같은 종류의 다른 단계도 먼저 나온 것)
 */
export function courseBuffs(c: Pick<Course, "id" | "parts">): readonly string[] {
  const hit = courseBuffCache.get(c.id);
  if (hit) return hit;
  const out: string[] = [];
  const slots = new Set<string>();
  const fns = new Set<string>();
  let cos = 0;
  for (const part of c.parts)
    for (const id of recipeOfFood(part)?.buffs ?? []) {
      const d = buffById(id);
      if (!d || out.includes(id)) continue;
      if (isFnBuff(d)) {
        if (fns.has(d.fn) || fns.size >= FUNCTIONAL_MAX) continue;
        fns.add(d.fn);
      } else {
        if (slots.has(d.slot) || cos >= COSMETIC_MAX) continue;
        slots.add(d.slot);
        cos++;
      }
      out.push(id);
    }
  courseBuffCache.set(c.id, out);
  return out;
}

/** 코스 버프 시간 (분, 칭호 전) = 들어간 요리 중 가장 긴 등급 시간 × 1.5 (용궁 잔치 = 전설 60분 × 1.5 = 90분) */
export const courseMinutes = (c: Pick<Course, "parts">): number =>
  Math.max(0, ...c.parts.map((id) => {
    const r = recipeOfFood(id);
    return r ? COOK_MINUTES[r.grade] : 0;
  })) * COURSE_TIME_MUL;

/** 코스 기본 성공 확률 (칭호 전): 코스에 chance가 있으면 그것 (용궁 잔치 50%), 없으면 70% */
export const courseBaseChance = (c?: Pick<Course, "chance"> | null): number => c?.chance ?? COURSE_CHANCE;

/** 코스 성공 확률 = 기본 확률 + 칭호 성공 확률 (대성공 없음) */
export const courseChance = (perk: Pick<CookPerk, "success">, c?: Pick<Course, "chance"> | null): number =>
  Math.min(1, Math.round((courseBaseChance(c) + perk.success) * 1e6) / 1e6);

/** 코스 경험치: 코스에 xp가 있으면 그것 (용궁 잔치 8), 없으면 COOK_XP_COURSE */
export const courseXp = (c: Pick<Course, "xp">): number => c.xp ?? COOK_XP_COURSE;

/** 넣은 요리(요리 칸 id 2~3개, 차례 상관없음)에 맞는 코스. 없으면 null */
export function matchCourse(parts: readonly string[], list: readonly Course[] = COURSES): Course | null {
  if (parts.length < COURSE_PARTS_MIN || parts.length > COURSE_PARTS_MAX) return null;
  const key = [...parts].sort().join("+");
  return list.find((c) => [...c.parts].sort().join("+") === key) ?? null;
}

/** 코스에 들어갈 요리 칸 id → 개수 (요리마다 하나) */
export const courseTake = (c: Pick<Course, "parts">): Record<string, number> => countItems(c.parts);

/** 요리 칸에 코스를 만들 자리가 있는지: 그 코스·탄 코스 모두 perKind 미만, 들어간 요리를 뺀 전체 + 1이 total 이하 (결과와 상관없이 본다) */
export function courseRoom(food: Readonly<Record<string, number>>, c: Pick<Course, "id" | "parts">, burntId: string, perKind: number, total: number): boolean {
  const sum = Object.values(food).reduce((n, v) => n + v, 0);
  return (food[c.id] ?? 0) < perKind && (food[burntId] ?? 0) < perKind && sum - c.parts.length + 1 <= total;
}

/** 가진 요리로 그 코스를 만들 수 있는지 (요리마다 하나씩) */
export const courseOwned = (food: Readonly<Record<string, number>>, c: Pick<Course, "parts">): boolean => Object.entries(courseTake(c)).every(([id, n]) => (food[id] ?? 0) >= n);

/**
 * 먹기: 버프 붙이기 규칙 (기획안 1장).
 *  - 꾸미기: 칸마다 하나 (같은 칸은 새 것으로 바꾼다), 동시에 최대 COSMETIC_MAX — 넘치면 가장 오래된 것부터 뺀다
 *  - 기능: 서로 다른 종류 최대 FUNCTIONAL_MAX — 같은 종류는 시간만 처음부터(남은 시간이 더 길면 그대로), 셋째 종류는 가장 오래된 것을 밀어낸다
 * 돌려주는 removed = 이번에 빠진 버프 (바뀐 칸·밀려난 것)
 */
export function applyEat(active: readonly ActiveBuff[], ids: readonly string[], now: number, durMs: number): { next: ActiveBuff[]; removed: string[] } {
  let list = liveBuffs(active, now).map((b) => ({ ...b }));
  const removed: string[] = [];
  const fresh = new Set<ActiveBuff>();
  const until = now + durMs;
  for (const id of ids) {
    const def = buffById(id);
    if (!def) continue;
    if (isFnBuff(def)) {
      const same = list.find((b) => b.id === id);
      if (same) {
        same.until = Math.max(same.until, until);
        same.at = now;
        fresh.add(same);
        continue;
      }
      // 12/3 같은 종류의 다른 단계 (사냥 공격력 +10% ↔ +15%): 새 것으로 바꾼다 (한 종류는 하나만)
      const kin = list.filter((b) => {
        const d = buffById(b.id);
        return !!d && isFnBuff(d) && d.fn === def.fn;
      });
      for (const b of kin) removed.push(b.id);
      list = list.filter((b) => !kin.includes(b));
    } else {
      const sameSlot = list.filter((b) => {
        const d = buffById(b.id);
        return !!d && !isFnBuff(d) && d.slot === def.slot;
      });
      for (const b of sameSlot) removed.push(b.id);
      list = list.filter((b) => !sameSlot.includes(b));
    }
    const b = { id, at: now, until };
    list.push(b);
    fresh.add(b);
  }
  // 넘치면 가장 오래된 것부터 (이번에 붙인 것은 빼지 않는다)
  const trim = (isFn: boolean, max: number) => {
    const group = list.filter((b) => isFnBuff(buffById(b.id)!) === isFn);
    let over = group.length - max;
    if (over <= 0) return;
    const old = group.filter((b) => !fresh.has(b)).sort((a, b) => a.at - b.at);
    for (const b of old) {
      if (over-- <= 0) break;
      removed.push(b.id);
      list = list.filter((x) => x !== b);
    }
  };
  trim(false, COSMETIC_MAX);
  trim(true, FUNCTIONAL_MAX);
  return { next: list, removed };
}

/** 걸린 기능 버프 값 (종류 → 값, FN_VALUE 단위) */
export type FoodFn = Partial<Record<FnKind, number>>;
export function fnOf(active: readonly ActiveBuff[], now: number): FoodFn {
  const out: FoodFn = {};
  for (const b of liveBuffs(active, now)) {
    const d = buffById(b.id);
    if (d && isFnBuff(d)) out[d.fn] = Math.max(out[d.fn] ?? 0, fnValueOf(d));
  }
  return out;
}

/** 12/1 기능 버프 「이동 속도 +10%」 걸음 배율 (없으면 1) — 화면 Player가 마을·캠핑장 땅 위 배율에 곱한다 (MAX_GROUND_MUL로 잘린다) */
export const foodMoveMul = (list: readonly ActiveBuff[] | null | undefined, now: number): number => 1 + (list ? (fnOf(list, now).move ?? 0) : 0);

/**
 * 12/1 기능 버프 「머무르기 포인트 +10%」: 머무르기 한 번(10분 5P)에 0.5P라 오늘 받은 기록 수로 나눠 준다 —
 * 오늘 기록 수가 prev → now로 늘 때 floor(now × 5 × 10%) − floor(prev × 5 × 10%) (두 번에 1P, 몰아 센 기록도 같은 몫). 포인트 이벤트 배수는 적립이 곱한다
 */
export function presenceBonusOf(prevTicks: number, nowTicks: number, base: number, rate: number): number {
  if (!(rate > 0) || nowTicks <= prevTicks) return 0;
  const f = (n: number) => Math.floor(Math.max(0, n) * base * rate + 1e-9);
  return Math.max(0, f(nowTicks) - f(prevTicks));
}

/** 요리 한 개 판매가: 기본 값 × (1 + 요리 칭호) × (1 + 상점 판매가 버프), 반올림. 탄 요리는 늘 1P */
export function foodSellPrice(foodId: string, perkSell = 0, fnSell = 0): number {
  const base = foodBasePrice(foodId);
  if (isBurntId(foodId)) return base;
  return Math.round(base * (1 + perkSell) * (1 + fnSell));
}

/** 요리 칭호 조건에 쓰는 기록: 경험치 · 처음 만든 날이 있는 레시피(도감) */
export type CookTitleFacts = { xp: number; first: Readonly<Record<string, string>> };

/** 만든(도감에 오른) 그 등급 요리 종류 수 */
export const madeKinds = (first: Readonly<Record<string, string>>, grade: Recipe["grade"]): number => RECIPES.filter((r) => r.grade === grade && !!first[r.id]).length;

/** 닿은 요리 칭호 */
export function cookTitlesReached(f: CookTitleFacts): CookTitleId[] {
  return COOK_TITLES.filter(
    (t) => f.xp >= t.xp && (t.rareKinds === undefined || madeKinds(f.first, "rare") >= t.rareKinds) && (t.legendKinds === undefined || madeKinds(f.first, "legend") >= t.legendKinds),
  ).map((t) => t.id);
}
