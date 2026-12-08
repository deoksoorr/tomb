import { fnValuesOf, FN_VALUE } from "../cooking/catalog";
import type { FoodFn } from "../cooking/rules";
import type { Derived } from "./formulas";

// 12/1 요리 기능 버프 → 사냥 판 (공격력·HP·경험치·치명·물약 회복·스킬 쿨타임·야근 빌딩 층 시간).
// 판 시작 때 걸려 있던 버프를 서버가 판 티켓(fb)과 판 시작 응답(food)에 싣는다 → 판 도중 버프가 끝나도 그 판은 그대로,
// 판 끝 검사(최대 피해 dm)·경험치도 티켓 값으로만 센다 (화면 말은 안 믿는다). 화면은 같은 값을 판 능력치에 얹는다 (game/rpg/HuntScene).

/** 판에 실리는 요리 버프 (값 단위는 lib/cooking FN_VALUE — atk·hp·exp·pot·cd = 비율, crit = 치명 수치, tower = 층마다 초) */
export type RunFood = { atk?: number; hp?: number; exp?: number; crit?: number; pot?: number; cd?: number; tower?: number };

const KEYS = { atk: "huntAtk", hp: "huntHp", exp: "huntExp", crit: "crit", pot: "potion", cd: "skillCd", tower: "towerSec" } as const satisfies Record<keyof RunFood, keyof typeof FN_VALUE>;

/** 걸린 기능 버프 → 판 버프 (사냥에 닿는 것만, 없으면 null). towerSec은 야근 빌딩 판만 */
export function runFoodOf(fn: FoodFn, tower: boolean): RunFood | null {
  const out: RunFood = {};
  for (const [k, kind] of Object.entries(KEYS) as [keyof RunFood, (typeof KEYS)[keyof RunFood]][]) {
    if (k === "tower" && !tower) continue;
    const v = fn[kind];
    if (v) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** 티켓 형식 검사: 아는 칸만, 값은 그 버프 값 중 하나일 때만 (12/3 희귀 사냥 요리 사다리 — 공격력·경험치 +10% · +15%) */
export const okRunFood = (v: unknown): v is RunFood =>
  !!v &&
  typeof v === "object" &&
  !Array.isArray(v) &&
  Object.entries(v).every(([k, n]) => Object.hasOwn(KEYS, k) && typeof n === "number" && fnValuesOf(KEYS[k as keyof RunFood]).includes(n));

/** 판 능력치에 얹기: 공격력(물공·마공 모두 공격력 기반) × (1 + atk + 12/7 단 칭호 사냥 공격 titleAtk), 최대 HP × (1 + hp), 치명 + crit */
export function withFood(d: Derived, f: RunFood | null | undefined, titleAtk = 0): Derived {
  if (!f && !(titleAtk > 0)) return d;
  const atk = (f?.atk ?? 0) + Math.max(0, titleAtk);
  if (!f) return { ...d, atk: Math.round(d.atk * (1 + atk)) };
  return {
    ...d,
    atk: atk ? Math.round(d.atk * (1 + atk)) : d.atk,
    maxHp: f.hp ? Math.round(d.maxHp * (1 + f.hp)) : d.maxHp,
    crit: f.crit ? d.crit + f.crit : d.crit,
  };
}

/** 최대 피해 검사(dm) 배율: 공격력 + 만큼, 스킬 쿨타임 − 만큼 더 자주 (치명은 dm이 이미 늘 치명으로 본다) */
export const foodDealMul = (f: RunFood | null | undefined): number => (f ? (1 + (f.atk ?? 0)) / (1 - (f.cd ?? 0)) : 1);

/** 스킬 쿨타임 배율 (1 − cd) */
export const foodCdMul = (f: RunFood | null | undefined): number => 1 - (f?.cd ?? 0);
/** 물약 회복 배율 (1 + pot) */
export const foodPotionMul = (f: RunFood | null | undefined): number => 1 + (f?.pot ?? 0);
