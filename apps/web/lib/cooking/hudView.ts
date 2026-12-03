import type { RunFood } from "../rpg/foodRun";
import { BUFFS, FN_TEXT, FOOD_IDS, fnValueOf, isBurntId, isFnBuff, MYSTERY_FOOD, type FnKind } from "./catalog";
import { liveBuffs, type ActiveBuff } from "./rules";
import { buffIconFood, buffLine, buffShort, eatNotice, fnKindOf } from "./view";

// 12/1 요리 버프 — 가방 [요리] 칸 차례·사냥 HUD 줄 (순수 함수, 화면 둘이 같이 쓴다)

// ── 가방 [요리] 칸 ──

/** 요리 칸 줄: 요리(카탈로그 차례) → 탄 요리 → 정체불명 죽. 0개는 뺀다 */
export function foodRows(food: Readonly<Record<string, number>> | null | undefined): { id: string; n: number }[] {
  if (!food) return [];
  const rank = (id: string) => (id === MYSTERY_FOOD ? 2 : isBurntId(id) ? 1 : 0);
  const order = (id: string) => {
    const i = FOOD_IDS.indexOf(id);
    return i < 0 ? FOOD_IDS.length : i;
  };
  return Object.entries(food)
    .filter(([id, n]) => n > 0 && FOOD_IDS.includes(id))
    .map(([id, n]) => ({ id, n }))
    .sort((a, b) => rank(a.id) - rank(b.id) || order(a.id) - order(b.id));
}

/** 요리 칸에 든 수 */
export const foodTotal = (food: Readonly<Record<string, number>> | null | undefined): number => Object.values(food ?? {}).reduce((s, n) => s + Math.max(0, n), 0);

// ── 사냥 HUD ──

/** 판 버프 칸 → 기능 버프 종류 (lib/rpg/foodRun과 같은 짝) */
const RUN_KIND: Record<keyof RunFood, FnKind> = { atk: "huntAtk", hp: "huntHp", exp: "huntExp", crit: "crit", pot: "potion", cd: "skillCd", tower: "towerSec" };

/** 이 판에 효과가 있는 기능 버프 종류 (판 시작 응답 food — 판이 끝날 때까지 그대로) */
export function runFnKinds(food: RunFood | null | undefined): FnKind[] {
  if (!food) return [];
  return (Object.keys(RUN_KIND) as (keyof RunFood)[]).filter((k) => !!food[k]).map((k) => RUN_KIND[k]);
}

/** 판 버프 값에 맞는 버프 id (12/3 사냥 공격력 +15%처럼 높은 단계면 그 id) */
function runBuffId(k: FnKind, food: RunFood | null | undefined): string {
  const key = (Object.keys(RUN_KIND) as (keyof RunFood)[]).find((x) => RUN_KIND[x] === k);
  const v = key ? food?.[key] : undefined;
  return BUFFS.find((b) => isFnBuff(b) && b.fn === k && fnValueOf(b) === v)?.id ?? `fn.${k}`;
}

/** 효과 글에서 수치를 뗀 이름 (「사냥 공격력 +10%」 → 「사냥 공격력」) */
export const fnName = (k: FnKind): string => FN_TEXT[k].replace(/\s*[+−-][\d.]+(%p|%|초)?$/, "");

export type HuntBuffRow = {
  id: string;
  /** 그림으로 쓸 요리 */
  icon: string;
  name: string;
  /** 마우스 올림 글 (칸 + 이름) */
  line: string;
  /** 남은 시간 ms (null = 시간은 끝났지만 이 판에는 끝날 때까지 남는다) */
  leftMs: number | null;
  /** 이 판에 효과가 있다 */
  on: boolean;
};

/**
 * 사냥 HUD 버프 줄: 걸린 버프(끝나지 않은 것) + 판 시작 때 걸려 있어 이 판엔 남는 사냥 버프.
 * 효과가 있는 것 먼저 (그 안에서는 걸린 차례), 나머지는 흐리게
 */
export function huntBuffRows(live: readonly ActiveBuff[] | null | undefined, food: RunFood | null | undefined, now: number): HuntBuffRow[] {
  const runKinds = new Set(runFnKinds(food));
  const rows: HuntBuffRow[] = liveBuffs(live ?? [], now)
    .slice()
    .sort((a, b) => a.at - b.at)
    .map((b) => {
      const k = fnKindOf(b.id);
      return { id: b.id, icon: buffIconFood(b.id), name: buffShort(b.id), line: buffLine(b.id), leftMs: b.until - now, on: !!k && runKinds.has(k) };
    });
  for (const k of runKinds) {
    if (rows.some((r) => fnKindOf(r.id) === k)) continue;
    const id = runBuffId(k, food);
    rows.push({ id, icon: buffIconFood(id), name: buffShort(id), line: buffLine(id), leftMs: null, on: true });
  }
  return rows.sort((a, b) => Number(b.on) - Number(a.on));
}

/** 폰 목록 아래 한 줄: 이 판에 효과가 있는 버프 · 판 시작 때 걸린 버프는 끝날 때까지 */
export function huntBuffNote(food: RunFood | null | undefined): string {
  const names = runFnKinds(food).map(fnName);
  const head = names.length ? `이 판에는 ${names.join("·")}만 효과가 있어요.` : "이 판에는 효과가 있는 요리 버프가 없어요.";
  return `${head} 판을 시작할 때 걸린 버프는 판이 끝날 때까지 유지돼요.`;
}

/** 목적격 조사 (받침 있으면 「을」, 없으면 「를」 — 요리 이름 끝 글자로) */
export function objJosa(word: string): "을" | "를" {
  const c = word.charCodeAt(word.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? "을" : "를";
}

/** 가방 [먹기] 앞 안내 — PC·폰 모두 view eatNotice 하나 (예전 이름 그대로 둔다) */
export const eatWarn = (active: readonly ActiveBuff[], foodId: string, now: number): string | null => eatNotice(active, foodId, now);
