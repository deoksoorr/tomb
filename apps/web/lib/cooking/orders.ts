import { dayStartMs } from "../gameDay";
import { hash01 } from "../forage/rules";
import { foodBasePrice, RECIPES, type CookGrade, type Recipe } from "./catalog";

// 12/3 요리 2차 「오늘의 주문」 (기획안 1장 — NPC가 하루 3개 요리를 1.5배에 주문, 의뢰 게시판 창 재사용).
// 주문은 게임 날짜(KST 새벽 5시)마다 모두에게 같다 (날짜로 정한 차례 — 서버·화면이 같은 함수). 계정마다 주문 하나에 한 번, 요리 하나씩 납품.
// 비밀 레시피·전설은 빼고: 기본 하나 · 고급 하나 · 희귀나 고급 하나 (하루 안에 겹치지 않게).

export const ORDER_COUNT = 3;
/** 주문 보상 = 요리 기본 판매가(칭호·버프 전) × 1.5 */
export const ORDER_MUL = 1.5;
const DAY_MS = 86_400_000;

/** 주문 하나: idx = 그날 주문 번호(0~2), recipe = 받는 요리(레시피 id — 탄 요리는 안 받는다), reward = 포인트 */
export type CookOrder = { idx: number; recipe: string; reward: number };

export const orderReward = (recipeId: string): number => Math.round(foodBasePrice(recipeId) * ORDER_MUL);

const pool = (grades: readonly CookGrade[]): Recipe[] => RECIPES.filter((r) => !r.secret && grades.includes(r.grade));
const BASIC = pool(["basic"]);
const ADV = pool(["adv"]);
const RARE_ADV = pool(["rare", "adv"]);

/** 그날 주문 3개 (날짜로 정해진다 — 같은 날은 늘 같다) */
export function todaysOrders(day: string): CookOrder[] {
  let i = 0;
  const r = () => hash01(`cook-order:${day}#${i++}`);
  const picked: string[] = [];
  const pick = (list: readonly Recipe[]) => {
    const left = list.filter((x) => !picked.includes(x.id));
    const one = left[Math.min(left.length - 1, Math.floor(r() * left.length))];
    picked.push(one.id);
    return one.id;
  };
  return [pick(BASIC), pick(ADV), pick(RARE_ADV)].map((recipe, idx) => ({ idx, recipe, reward: orderReward(recipe) }));
}

/** 다음 주문까지 (그날 다음 새벽 5시) */
export const ordersResetAt = (day: string): number => dayStartMs(day) + DAY_MS;

/** 화면에 보일 오늘의 주문 (done = 이 계정이 오늘 낸 주문 번호들) */
export type OrderBoard = { day: string; resetAt: number; list: (CookOrder & { done: boolean })[] };
export function orderBoardOf(day: string, done: readonly number[]): OrderBoard {
  return { day, resetAt: ordersResetAt(day), list: todaysOrders(day).map((o) => ({ ...o, done: done.includes(o.idx) })) };
}

/** 요리 칸에 있는 요리 중 오늘 주문받은 것 (아직 안 낸 것만) — 가방 [요리] 칸 표시 */
export function orderedFoods(board: OrderBoard | null | undefined): Map<string, CookOrder> {
  const out = new Map<string, CookOrder>();
  for (const o of board?.list ?? []) if (!o.done && !out.has(o.recipe)) out.set(o.recipe, o);
  return out;
}
