import { speciesById } from "../forage/catalog";
import {
  buffById,
  COOK_GRADE_LABEL,
  courseById,
  COOK_TITLES,
  COS_SLOT_LABEL,
  COSMETIC_MAX,
  FUNCTIONAL_MAX,
  foodName,
  isBurntId,
  isFnBuff,
  MYSTERY_BUFF,
  MYSTERY_FOOD,
  RECIPES,
  recipeOfFood,
  SOOT_BUFF,
  ING_TAG_LABEL,
  tagsOf,
  type CookPerk,
  type CookTitle,
  type FnKind,
  type Ingredient,
  type Recipe,
} from "./catalog";
import { applyEat, buffDurationMs, buffsOfFood, greatChance, liveBuffs, madeKinds, successChance, type ActiveBuff } from "./rules";

// 12/1 요리 화면 글·계산 (순수 — 요리 창·가방 [요리] 칸·버프 게이지·사냥 HUD가 같이 쓴다). 확률·값은 서버가 정하고 여기서는 같은 식으로 보여만 준다.

/** 버프 이름만 (꾸미기는 「」 없이: 반딧불 · 배불러, 기능은 효과 글 그대로) */
export function buffShort(id: string): string {
  const d = buffById(id);
  if (!d) return id;
  if (isFnBuff(d)) return d.name;
  return d.name.replace(/^「(.*)」(.*)$/, "$1$2");
}

/** 버프 한 줄 (꾸미기: 「둘레 효과 「반딧불」」, 기능: 「사냥 공격력 +10%」) */
export function buffLine(id: string): string {
  const d = buffById(id);
  if (!d) return id;
  if (isFnBuff(d)) return d.name;
  if (id === SOOT_BUFF) return "얼굴 그을음";
  return `${COS_SLOT_LABEL[d.slot]} 「${buffShort(id)}」`;
}

export const isFnBuffId = (id: string): boolean => id.startsWith("fn.");
export const fnKindOf = (id: string): FnKind | null => {
  const d = isFnBuffId(id) ? buffById(id) : undefined;
  return d && isFnBuff(d) ? d.fn : null;
};

/** 남은 시간 글: 1시간 아래 「12:40」, 넘으면 「1:02:05」 */
export function clock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const s = String(sec % 60).padStart(2, "0");
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}:${s}`;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${s}`;
}

/** 버프 지속(분) 글 */
export const minutesText = (ms: number): string => `${Math.round(ms / 60_000)}분`;

/** 그 요리를 먹으면 붙는 버프 글 (여러 개면 「·」로) */
export const foodBuffsText = (foodId: string): string => buffsOfFood(foodId).map(buffLine).join(" · ");

/** 버프를 그릴 음식 그림 (그 버프를 주는 첫 레시피 · 그을음은 탄 요리 · 체해서 초록은 정체불명 죽) */
export function buffIconFood(buffId: string): string {
  if (buffId === SOOT_BUFF) return "x_mackgrill";
  const r = RECIPES.find((x) => x.buffs.includes(buffId));
  if (r) return r.id;
  return buffId === MYSTERY_BUFF ? MYSTERY_FOOD : "r_mackgrill";
}

/** 받침이 있으면 a, 없으면 b (끝 글자가 한글이 아니면 b) — 「X」가·「Y」이 */
export function josa(word: string, withBatchim: string, without: string): string {
  const c = word.replace(/[」』)\]\s]+$/, "").charCodeAt(word.replace(/[」』)\]\s]+$/, "").length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? withBatchim : without;
}

/**
 * 12/1 [먹기] 앞 안내 (가방 PC·폰이 같은 함수 — 서버와 같은 규칙 rules applyEat). 바뀌는 것이 없으면 null.
 *  - 이미 걸린 같은 버프: 「이미 걸린 「X」 버프가 30분으로 다시 시작돼요.」
 *  - 같은 칸 다른 꾸미기: 「같은 칸의 「Y」(12:40 남음) 대신 「X」가 걸려요.」
 *  - 꾸미기 4개가 넘치면: 「꾸미기 버프는 4개까지라 가장 오래된 「Z」(05:10 남음)가 빠져요.」
 *  - 기능 버프 셋째 종류: 「기능 버프는 서로 다른 것 2개까지라 가장 오래된 「W」(05:10 남음)가 빠져요.」
 */
export function eatNotice(active: readonly ActiveBuff[], foodId: string, now: number, perk?: Pick<CookPerk, "buffTime">): string | null {
  const ids = buffsOfFood(foodId);
  const live = liveBuffs(active, now);
  const dur = buffDurationMs(foodId, perk ?? { buffTime: 0 });
  const { removed } = applyEat(live, ids, now, dur);
  const left = (id: string) => {
    const b = live.find((x) => x.id === id);
    return b ? `(${clock(b.until - now)} 남음)` : "";
  };
  const q = (id: string) => `「${buffShort(id)}」`;
  const lines: string[] = [];
  // 같은 버프가 이미 걸려 있으면 시간만 처음부터
  const same = ids.filter((id) => live.some((b) => b.id === id));
  if (same.length) lines.push(`이미 걸린 ${same.map(q).join("·")} 버프가 ${minutesText(dur)}으로 다시 시작돼요.`);
  const out = removed.filter((id) => !ids.includes(id));
  const newCos = ids.filter((id) => {
    const d = buffById(id);
    return !!d && !isFnBuff(d);
  });
  for (const id of out) {
    const d = buffById(id);
    if (!d) continue;
    if (isFnBuff(d)) {
      lines.push(`기능 버프는 서로 다른 것 ${FUNCTIONAL_MAX}개까지라 가장 오래된 ${q(id)}${left(id)}${josa(q(id), "이", "가")} 빠져요.`);
      continue;
    }
    const by = newCos.find((n) => {
      const nd = buffById(n);
      return !!nd && !isFnBuff(nd) && nd.slot === d.slot;
    });
    if (by) lines.push(`같은 칸의 ${q(id)}${left(id)} 대신 ${q(by)}${josa(q(by), "이", "가")} 걸려요.`);
    else lines.push(`꾸미기 버프는 ${COSMETIC_MAX}개까지라 가장 오래된 ${q(id)}${left(id)}${josa(q(id), "이", "가")} 빠져요.`);
  }
  return lines.length ? lines.join(" ") : null;
}

// ── 레시피 도감 ──

/** 재료 한 칸 이름 (묶음이면 「아무 버섯」) */
export function ingredientName(ing: Ingredient): string {
  if (typeof ing !== "string") return `아무 ${ING_TAG_LABEL[ing.tag]}`;
  return speciesById(ing)?.name ?? ing;
}
/** 재료 줄 「고등어 ×3 + 석탄 ×1」 */
export const recipeIngText = (r: Pick<Recipe, "ing" | "qty">): string => r.ing.map((i, k) => `${ingredientName(i)} ×${r.qty[k] ?? 1}`).join(" + ");

export type BookEntry = {
  recipe: Recipe;
  /** 만든 적 있음 (도감에 오름) 또는 처음부터 공개 */
  known: boolean;
  /** 성공한 수 */
  made: number;
  /** 만든 수 (실패 포함) */
  crafts: number;
  /** 성공 확률 (등급 고정 + 칭호) */
  chance: number;
  /** 대성공 확률 (10% + 칭호) */
  great: number;
  /** 모르는 레시피의 재료 하나 힌트 */
  hint: string | null;
};

/**
 * 숨은 레시피 힌트: 첫 재료의 묶음 이름 (「버섯」·「해초」 — 묶음이 없는 재료는 채집물 갈래 이름). 레시피마다 고정.
 * 이름을 그대로 보여 주면 너무 쉬워 묶음으로만 (기획안 「실루엣 + 재료 하나 힌트」)
 */
export function hintOf(r: Recipe): string {
  const first = r.ing[0];
  if (typeof first !== "string") return ING_TAG_LABEL[first.tag];
  const tag = tagsOf(first).find((t) => t !== "seasoning");
  if (tag) return ING_TAG_LABEL[tag].replace(/·.*$/, "");
  const cat = speciesById(first)?.cat;
  return cat ? CAT_HINT[cat] : ingredientName(first);
}
const CAT_HINT: Record<string, string> = {
  fish: "물고기",
  bug: "곤충",
  herb: "약초·버섯",
  ore: "광석",
  dig: "발굴품",
};

export type BookFacts = {
  crafts: Readonly<Record<string, number>>;
  made: Readonly<Record<string, number>>;
  first: Readonly<Record<string, string>>;
};

/** 12/3 레시피 북에 보이는 레시피: 비밀 레시피는 찾은(처음 성공한) 뒤에만 — 찾기 전엔 칸·실루엣·힌트 모두 없다 */
export const bookRecipes = (first: Readonly<Record<string, string>>): Recipe[] => RECIPES.filter((r) => !r.secret || !!first[r.id]);

export function bookEntries(f: BookFacts, perk: Pick<CookPerk, "success"> & Partial<Pick<CookPerk, "great">>): BookEntry[] {
  return bookRecipes(f.first).map((recipe) => {
    const crafts = f.crafts[recipe.id] ?? 0;
    const known = !!recipe.open || !!f.first[recipe.id];
    return {
      recipe,
      known,
      made: f.made[recipe.id] ?? 0,
      crafts,
      chance: successChance(recipe, perk),
      great: greatChance({ great: perk.great ?? 0 }),
      hint: known ? null : hintOf(recipe),
    };
  });
}

/** 찾은 레시피 수 (처음 성공한 것) */
export const foundCount = (first: Readonly<Record<string, string>>): number => RECIPES.filter((r) => !!first[r.id]).length;

export const pct = (x: number): string => `${Math.round(x * 100)}%`;

/** 요리 칭호 진행: 지금 닿은 마지막 칭호 · 다음 칭호 · 다음까지 비율 (경험치 기준, 함께 필요한 희귀·전설 종류는 따로) */
export type TitleProgress = {
  reached: CookTitle | null;
  next: CookTitle | null;
  ratio: number;
  need: string | null;
};
export function titleProgress(xp: number, first: Readonly<Record<string, string>>): TitleProgress {
  const ok = (t: CookTitle) =>
    xp >= t.xp &&
    (t.rareKinds === undefined || madeKinds(first, "rare") >= t.rareKinds) &&
    (t.legendKinds === undefined || madeKinds(first, "legend") >= t.legendKinds);
  let reached: CookTitle | null = null;
  for (const t of COOK_TITLES) if (ok(t)) reached = t;
  const next = COOK_TITLES.find((t) => !ok(t)) ?? null;
  if (!next) return { reached, next: null, ratio: 1, need: null };
  const prevXp = reached?.xp ?? 0;
  const ratio = Math.max(0, Math.min(1, (xp - prevXp) / Math.max(1, next.xp - prevXp)));
  const extra: string[] = [];
  if (next.rareKinds !== undefined) extra.push(`희귀 요리 ${madeKinds(first, "rare")}/${next.rareKinds}종`);
  if (next.legendKinds !== undefined) extra.push(`전설 요리 ${madeKinds(first, "legend")}/${next.legendKinds}종`);
  return {
    reached,
    next,
    ratio,
    need: extra.length ? extra.join(" · ") : null,
  };
}

/** 요리 칸 줄 (가방 [요리]): 요리 이름·등급 글 */
export function foodGradeText(foodId: string): string {
  if (foodId === MYSTERY_FOOD) return "정체불명 요리";
  if (isBurntId(foodId)) return "탄 요리";
  // 12/3 코스 요리
  const c = courseById(foodId);
  if (c) return c.legend ? "전설 코스 요리" : "코스 요리";
  const r = recipeOfFood(foodId);
  return r ? `${COOK_GRADE_LABEL[r.grade]} 요리` : "요리";
}

export { foodName };
