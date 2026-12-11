import { dayStartMs } from "../gameDay";
import { hash01 } from "../forage/rules";
import { foodBasePrice, OPEN_SEA_RECIPE_IDS, RECIPES, type CookGrade, type Recipe } from "./catalog";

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

// ── 12/10 뽑는 법 v2: 목록 차례가 아니라 레시피 id로 (레시피를 더해도 다른 날 주문이 섞이지 않게) ──
// 예전(v1)은 풀 목록의 「몇 번째」를 골라서 레시피를 하나만 더해도 그 뒤 모든 날 주문이 바뀌었다 (배포하는 날 낮에 주문이 바뀌면 이미 낸 주문 번호와 요리가 어긋난다).
// v2는 주문 칸마다 후보 레시피 id를 날짜와 함께 해시해 가장 작은 것 — 레시피를 더해도 그 레시피가 이기는 칸만 바뀐다.
// 새 레시피는 ORDER_FROM(그날 새벽 5시부터 후보)에 배포 다음 날 이후로 두면 배포하는 날 주문은 그대로다.
// ORDER_V2_DAY 전 날짜는 v1 그대로 (예전 판과 같은 결과 — orders.test가 옛 함수와 맞춰 본다). 배포가 이 날짜 뒤로 밀리면 이 날짜를 배포 다음 날로 옮긴다.

/** v2(id 뽑기)를 쓰는 첫 게임 날짜 (KST 새벽 5시 기준) */
export const ORDER_V2_DAY = "20261221";
/**
 * 12/10 주문에 넣지 않는 레시피: 먼바다 레시피 20개 (요트를 타고 먼바다에 나가야 재료를 낚는다 — 요트 없는 사람은 그 주문을 못 낸다).
 * 넣으려면 여기서 빼고 ORDER_FROM에 배포 다음 날 이후 날짜를 적는다
 */
const ORDER_SKIP: ReadonlySet<string> = new Set(OPEN_SEA_RECIPE_IDS);
/** 레시피 id → 주문 후보가 되는 첫 날 (v2만 — 없으면 늘 후보). 앞으로 더하는 레시피는 여기 적는다 */
export const ORDER_FROM: Readonly<Record<string, string>> = {};

const pool = (grades: readonly CookGrade[]): Recipe[] => RECIPES.filter((r) => !r.secret && grades.includes(r.grade) && !ORDER_SKIP.has(r.id) && !ORDER_FROM[r.id]);
const BASIC = pool(["basic"]);
const ADV = pool(["adv"]);
const RARE_ADV = pool(["rare", "adv"]);
/** v2 후보 (그날 후보가 된 것만 — orderFrom) */
const poolV2 = (grades: readonly CookGrade[]): Recipe[] => RECIPES.filter((r) => !r.secret && grades.includes(r.grade) && !ORDER_SKIP.has(r.id));
const V2: readonly (readonly Recipe[])[] = [poolV2(["basic"]), poolV2(["adv"]), poolV2(["rare", "adv"])];

/** v1 (ORDER_V2_DAY 전): 풀 목록 차례로 고른다 — 예전 판 그대로 */
function ordersV1(day: string): string[] {
  let i = 0;
  const r = () => hash01(`cook-order:${day}#${i++}`);
  const picked: string[] = [];
  const pick = (list: readonly Recipe[]) => {
    const left = list.filter((x) => !picked.includes(x.id));
    const one = left[Math.min(left.length - 1, Math.floor(r() * left.length))];
    picked.push(one.id);
    return one.id;
  };
  return [pick(BASIC), pick(ADV), pick(RARE_ADV)];
}

/** v2: 칸마다 (날짜·칸·레시피 id) 해시가 가장 작은 후보 (그날 후보가 아닌 것·앞 칸에서 고른 것은 뺀다) */
function ordersV2(day: string): string[] {
  const picked: string[] = [];
  V2.forEach((list, slot) => {
    let best: string | null = null;
    let bestH = Infinity;
    for (const x of list) {
      if (picked.includes(x.id) || (ORDER_FROM[x.id] && ORDER_FROM[x.id] > day)) continue;
      const h = hash01(`cook-order2:${day}#${slot}|${x.id}`);
      if (h < bestH) {
        bestH = h;
        best = x.id;
      }
    }
    picked.push(best!);
  });
  return picked;
}

/** 그날 주문 3개 (날짜로 정해진다 — 같은 날은 늘 같다) */
export function todaysOrders(day: string): CookOrder[] {
  return (day < ORDER_V2_DAY ? ordersV1(day) : ordersV2(day)).map((recipe, idx) => ({ idx, recipe, reward: orderReward(recipe) }));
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
