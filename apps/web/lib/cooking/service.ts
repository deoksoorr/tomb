import { WALLET_MAX } from "../economy";
import { HttpError } from "../http";
import { displayName, earnPointsOnly, getAccounts } from "../store";
import { isStaff } from "../staff";
import { pushVillageNotice } from "../weeklyChamp";
import { claimSecretFirst } from "./secretFirst";
import { josa } from "./view";
import { kstDay, loadMe } from "../store/accounts";
import { earnTerms } from "../pointEvent";
import { earnBoost } from "../store/pointEvent";
import { wornPerk } from "../titlesServer";
import {
  burntIdOf,
  COOK_XP_DAILY_PER_RECIPE,
  DECK_ONLY_MSG,
  MYSTERY_XP_KEY,
  FOOD_STACK_MAX,
  FOOD_TOTAL_MAX,
  GREAT_SERVINGS,
  isBurntId,
  isFoodId,
  MYSTERY_FOOD,
  MYSTERY_XP,
  recipeById,
  type CookPerk,
  type CookWhere,
  type FnKind,
} from "./catalog";
import {
  applyEat,
  buffDurationMs,
  buffsOfFood,
  COOK_BATCH_MAX,
  cookRoom,
  cookXpOf,
  countItems,
  fnOf,
  foodSellPrice,
  greatChance,
  liveBuffs,
  matchRecipes,
  recipeTake,
  rollOutcome,
  successChance,
  type ActiveBuff,
  type CookOutcome,
  type FoodFn,
} from "./rules";
import { cookStore, parseBuffs, type CookSnap, type CookStore } from "./store";
import type { CookResponse, CookState, EatResponse, FoodSellResponse } from "./types";
import { noteAutoFoodWindow } from "../forage/autoFood";
import { assertAtCookSpot } from "./spot";
import { cookForced } from "./devForce";
import { orderBoardOf } from "./orders";
import { egLifeOf } from "../deep/engraveLife";

// 12/1 요리 (1차 서버 핵심): 요리하기·먹기·팔기·상태, 그리고 다른 기능이 읽는 걸린 기능 버프 (activeFoodBuffs).
// 확률·판매가·버프 시간은 모두 서버가 정한다 (화면이 보낸 건 재료와 고른 레시피·요리하는 곳뿐).

export { cookStore };

/** 서버 굴림 (시험은 vi.spyOn(dice, "roll")로 정한다) */
export const dice = {
  roll(): number {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] / 2 ** 32;
  },
};
const rand = () => dice.roll();

/** 단 칭호의 요리 능력 (요리 칭호가 아니면 없음 — 단 칭호는 기억에서: lib/titlesServer wornPerk) */
async function cookPerk(acct: string, now: number): Promise<CookPerk> {
  return (await wornPerk(acct, now)).cook;
}

/**
 * 걸린 요리 버프 (다른 기능이 읽는다 — 명령 1개). 읽기에 실패하면 버프 없음으로 본다 (낚시·채집이 요리 저장소 때문에 막히지 않게).
 * fn = 기능 버프 종류 → 값 (catalog FN_VALUE 단위), cos = 걸린 꾸미기 버프 (끝나지 않은 것만)
 */
export async function activeFoodBuffs(acct: string, now = Date.now(), store: CookStore = cookStore()): Promise<{ fn: FoodFn; list: ActiveBuff[] }> {
  try {
    const list = liveBuffs(parseBuffs(await store.buffs(acct)), now);
    return { fn: fnOf(list, now), list };
  } catch (e) {
    console.error("[cook] 버프 읽기 실패", e);
    return { fn: {}, list: [] };
  }
}

/** 기능 버프 하나의 값 (없으면 0) */
export const foodFn = async (acct: string, kind: FnKind, now = Date.now()): Promise<number> => (await activeFoodBuffs(acct, now)).fn[kind] ?? 0;

/**
 * 12/3 전설 요리 「상점 구매가 −10%」 (불로초 백숙): 상점·염색·가구 값에 칭호·포인트왕·독대 할인과 함께 pickDiscount — 겹치면 큰 쪽 하나만 (12/1 운영자).
 * 읽기에 실패하면 0 (activeFoodBuffs가 버프 없음으로 본다)
 */
export const foodBuyDown = (acct: string, now = Date.now()): Promise<number> => foodFn(acct, "buyDown", now);

function stateOf(snap: CookSnap, now: number): CookState {
  return {
    food: snap.food,
    buffs: liveBuffs(parseBuffs(snap.buffs), now),
    xp: snap.stat.xp,
    crafts: snap.stat.crafts,
    made: snap.stat.made,
    first: snap.stat.first,
    xpToday: snap.today,
    // 12/3 오늘의 주문 (snapshot에 그날을 넘겨 읽은 낸 기록)
    orders: orderBoardOf(kstDay(now), snap.orders),
  };
}

export async function cookState(acct: string, now = Date.now(), store: CookStore = cookStore()): Promise<CookState> {
  return stateOf(await store.snapshot(acct, kstDay(now)), now);
}

/**
 * 요리하기: 넣은 재료(종 id 2~3개)에 맞는 레시피를 찾아 서버가 굴린다 → 성공(1인분)·대성공(2인분)·실패(탄 요리).
 * 재료가 같은 레시피가 둘이면 recipe로 고른 것, 안 골랐으면 아직 못 만든 것 먼저 (카탈로그 차례).
 * 재료는 성공·실패 모두 빠진다 (칭호 「야근 식당 주방장」은 15% 확률로 하나가 남는다). 요리 칸에 그 요리·탄 요리 자리가 없으면 굴리기 전에 거절.
 * 12/2 경험치는 같은 레시피로 게임 하루(KST 새벽 5시 기준) COOK_XP_DAILY_PER_RECIPE번째까지만 (여러 번은 한 번씩 센다 · 실패 포함 · 정체불명 죽은 한 종류로) — 그 뒤엔 0
 * 12/1 맞는 레시피가 없으면(고른 레시피가 이 재료와 안 맞아도) 재료를 쓰고 「정체불명 죽」 (경험치 +1 — 공짜로 조합을 찔러 보지 못하게)
 */
export async function cook(
  acct: string,
  items: readonly string[],
  where: CookWhere,
  pick: string | undefined,
  now = Date.now(),
  store: CookStore = cookStore(),
  times = 1,
): Promise<CookResponse> {
  await assertAtCookSpot(acct, where, now);
  let matches = matchRecipes(items);
  // 12/3 비밀 「숯 장인 정식」: 먹은 탄 요리가 모자라면 맞는 레시피가 아니다 (정체불명 죽)
  if (matches.some((r) => r.needBurnt)) {
    const st = await store.stat(acct);
    matches = matches.filter((r) => !r.needBurnt || st.burntEaten >= r.needBurnt);
  }
  if (pick && !recipeById(pick)) throw new HttpError(400, "INVALID_INPUT", "모르는 레시피예요.");
  // 12/10 선상 요리는 요트 「선상 그릴」에서만: 다른 곳에서 그 재료면 재료를 쓰지 않고 거절한다 (정체불명 죽으로 빼앗지 않는다)
  if (where !== "deck" && matches.some((r) => r.deck)) {
    const land = matches.filter((r) => !r.deck);
    if (pick ? matches.some((r) => r.id === pick && r.deck) : !land.length) throw new HttpError(409, "DECK_ONLY", DECK_ONLY_MSG);
    matches = land;
  }
  if (!matches.length || (pick && !matches.some((r) => r.id === pick))) return cookMystery(acct, items, now, store);
  // 12/6 슬롯 각인 「요리 성공률」: 칭호 성공 확률에 더한다 (lib/deep/engraveLife)
  const [snap, perk0, eg] = await Promise.all([store.snapshot(acct), cookPerk(acct, now), egLifeOf(acct, now)]);
  const perk = eg.cook > 0 ? { ...perk0, success: perk0.success + eg.cook } : perk0;
  const recipe = (pick && matches.find((r) => r.id === pick)) || matches.find((r) => !snap.stat.first[r.id]) || matches[0];
  const food = recipe.id;
  const burnt = burntIdOf(recipe.id);
  // 12/1 여러 번: 요리 칸이 최악(모두 대성공·모두 탄 요리)을 담을 수 있는 만큼으로 줄인다 (굴리기 전에)
  const want = Math.max(1, Math.min(COOK_BATCH_MAX, Math.floor(times)));
  const n = cookRoom(snap.food, food, burnt, want, FOOD_STACK_MAX, FOOD_TOTAL_MAX);
  if (n < 1) throw new HttpError(409, "FOOD_FULL", `요리 칸이 가득 찼어요. (한 종류 ${FOOD_STACK_MAX}개, 모두 ${FOOD_TOTAL_MAX}개까지)`);
  const take = recipeTake(recipe, items, n)!;
  // 굴림마다 따로 (12/2 숙련도 없음 — 확률은 등급마다 고정 + 칭호)
  const chance = successChance(recipe, perk);
  const greatP = greatChance(perk);
  const rolls: CookOutcome[] = [];
  // 개발 전용 결과 정하기 (운영에서는 늘 null — lib/cooking/devForce)
  const forced = cookForced(acct);
  const kept: Record<string, number> = {};
  const one = recipeTake(recipe, items, 1)!;
  const units = Object.entries(one).flatMap(([id, k]) => Array.from({ length: k }, () => id));
  for (let i = 0; i < n; i++) {
    rolls.push(forced ?? rollOutcome(chance, greatP, rand));
    // 「야근 식당 주방장」: 그 한 번에 넣은 재료 하나가 남는다
    if (perk.keepOne > 0 && rand() < perk.keepOne) {
      const id = units[Math.min(units.length - 1, Math.floor(rand() * units.length))];
      kept[id] = (kept[id] ?? 0) + 1;
    }
  }
  for (const [id, k] of Object.entries(kept)) if ((take[id] -= k) <= 0) delete take[id];
  const ok = rolls.filter((o) => o === "ok").length;
  const great = rolls.filter((o) => o === "great").length;
  const burntN = rolls.filter((o) => o === "burnt").length;
  const xp1 = cookXpOf(recipe);
  const r = await store.cook(acct, {
    day: kstDay(now),
    recipe: recipe.id,
    take,
    food,
    burnt,
    addFood: ok + great * GREAT_SERVINGS,
    addBurnt: burntN,
    crafts: n,
    oks: ok + great,
    xp: xp1,
    xpKey: recipe.id,
    xpCap: COOK_XP_DAILY_PER_RECIPE,
    tries: n,
    room: n === 1 ? { food: 1, burnt: 1, total: 1 } : { food: GREAT_SERVINGS * n, burnt: n, total: GREAT_SERVINGS * n },
    perKind: FOOD_STACK_MAX,
    total: FOOD_TOTAL_MAX,
  });
  if (r.status === "full") throw new HttpError(409, "FOOD_FULL", `요리 칸이 가득 찼어요. (한 종류 ${FOOD_STACK_MAX}개, 모두 ${FOOD_TOTAL_MAX}개까지)`);
  if (r.status === "bag") throw new HttpError(409, "NOT_ENOUGH_INGREDIENTS", "재료가 모자라요.");
  // 한 번이면 예전 모양 그대로 (outcome·food·got), 여러 번이면 가장 좋은 결과 + 묶음 결과(batch)
  const outcome: CookOutcome = great ? "great" : ok ? "ok" : "burnt";
  const lost = ok + great * GREAT_SERVINGS - r.got;
  const keptIds = Object.keys(kept);
  // 12/3 비밀 레시피를 서버에서 처음 찾았으면 마을 소식으로 (운영자 계정은 조용히)
  const secretFirst = r.isNew && !!recipe.secret && !(await isStaff(acct).catch(() => false)) && (await claimSecretFirst(recipe.id, acct));
  if (secretFirst) {
    const name = await displayName(acct, now).catch(() => "누군가");
    await pushVillageNotice(`🍳 ${name}님이 서버 최초로 비밀 요리 「${recipe.name}」${josa(recipe.name, "을", "를")} 찾아냈어요!`, now).catch((e) => console.warn("[cook] 비밀 레시피 알림 실패", e));
  }
  return {
    outcome,
    recipe: recipe.id,
    food: outcome === "burnt" ? burnt : food,
    got: outcome === "burnt" ? r.gotBurnt : r.got,
    ...(lost > 0 ? { lost } : {}),
    ...(keptIds.length ? { kept: keptIds[0] } : {}),
    ...(n > 1 ? { batch: { n, ok, great, burnt: burntN, got: r.got, gotBurnt: r.gotBurnt, ...(keptIds.length ? { kept } : {}) } } : {}),
    isNew: r.isNew,
    ...(secretFirst ? { secretFirst: true as const } : {}),
    xp: r.xp,
    gainedXp: r.gained,
    xpLeft: Math.max(0, COOK_XP_DAILY_PER_RECIPE - r.today),
    chance,
    state: await cookState(acct, now, store),
  };
}

/** 맞는 레시피가 없는 재료 → 정체불명 죽 (탄 요리 급, 한 번만). 넣은 재료를 그대로 쓴다. 칭호(재료 남음·대성공)는 붙지 않는다 */
async function cookMystery(acct: string, items: readonly string[], now: number, store: CookStore): Promise<CookResponse> {
  const r = await store.cook(acct, {
    day: kstDay(now),
    recipe: "",
    take: countItems(items),
    food: MYSTERY_FOOD,
    burnt: MYSTERY_FOOD,
    addFood: 0,
    addBurnt: 1,
    crafts: 0,
    oks: 0,
    xp: MYSTERY_XP,
    xpKey: MYSTERY_XP_KEY,
    xpCap: COOK_XP_DAILY_PER_RECIPE,
    tries: 1,
    room: { food: 1, burnt: 1, total: 1 },
    perKind: FOOD_STACK_MAX,
    total: FOOD_TOTAL_MAX,
  });
  if (r.status === "full") throw new HttpError(409, "FOOD_FULL", `요리 칸이 가득 찼어요. (한 종류 ${FOOD_STACK_MAX}개, 모두 ${FOOD_TOTAL_MAX}개까지)`);
  if (r.status === "bag") throw new HttpError(409, "NOT_ENOUGH_INGREDIENTS", "재료가 모자라요.");
  return { outcome: "mystery", recipe: null, food: MYSTERY_FOOD, got: r.gotBurnt, isNew: false, xp: r.xp, gainedXp: r.gained, xpLeft: Math.max(0, COOK_XP_DAILY_PER_RECIPE - r.today), chance: 0, state: await cookState(acct, now, store) };
}

/** 먹기 시도 횟수 (그사이 다른 기기에서 버프가 바뀌면 다시 읽어 붙인다) */
const EAT_TRIES = 4;

/** 먹기: 요리 하나를 빼고 버프를 붙인다 (칸·개수 규칙은 rules applyEat). 탄 요리는 얼굴 그을음 */
export async function eat(acct: string, food: string, now = Date.now(), store: CookStore = cookStore()): Promise<EatResponse> {
  if (!isFoodId(food)) throw new HttpError(400, "INVALID_INPUT", "모르는 요리예요.");
  const perk = await cookPerk(acct, now);
  const ids = buffsOfFood(food);
  const dur = buffDurationMs(food, perk);
  for (let i = 0; i < EAT_TRIES; i++) {
    const raw = await store.buffs(acct);
    const { next, removed } = applyEat(parseBuffs(raw), ids, now, dur);
    const ttlSec = Math.ceil((Math.max(now + 1000, ...next.map((b) => b.until)) - now) / 1000);
    const r = await store.eat(acct, food, raw, next.length ? JSON.stringify(next) : null, ttlSec, isBurntId(food));
    if (r === "none") throw new HttpError(409, "NO_FOOD", "그 요리가 없어요.");
    if (r === "ok") {
      // 자동 낚시·채집 확률 버프: 켜 둔 자동 세션에 그 버프가 걸린 시간을 적는다 (시도마다 그 시각에 버프가 있었는지로 굴린다 — lib/forage/autoFood)
      const auto = next.find((b) => b.id === "fn.auto");
      if (auto && ids.includes("fn.auto")) await noteAutoFoodWindow(acct, now, auto.until).catch((e) => console.error("[cook] 자동 버프 기록 실패", e));
      return { food, added: [...ids], removed, until: now + dur, state: await cookState(acct, now, store) };
    }
  }
  throw new HttpError(409, "BUSY", "잠시 뒤에 다시 먹어 주세요.");
}

/**
 * 요리 팔기 (어느 상인이든 같은 값 — 서버는 위치를 모른다, 채집물 팔기와 같은 이유). 포인트 항목은 "cook" (lib/economy — 포인트 이벤트로 고를 수 있다).
 * 값 = 요리 판매가 (칭호 「별 셋 주방장」 +10%, 상점 판매가 버프 +10% 곱) — 탄 요리·탄 코스·정체불명 죽은 칭호·버프 없이 그 값 그대로. 비싼 것부터 지갑 여유 안에서만 판다
 */
export async function sellFood(acct: string, want: Record<string, number>, ipHash: string, now = Date.now(), store: CookStore = cookStore()): Promise<FoodSellResponse> {
  const day = kstDay(now);
  const [snap, acc, boost, perk, buffs] = await Promise.all([store.snapshot(acct, day), getAccounts().get(acct, day, now), earnBoost(now), cookPerk(acct, now), activeFoodBuffs(acct, now, store)]);
  const units: { id: string; price: number }[] = [];
  const unitPrice: Record<string, number> = {};
  for (const [id, raw] of Object.entries(want)) {
    if (!isFoodId(id)) throw new HttpError(400, "INVALID_INPUT", "모르는 요리예요.");
    const n = Math.min(Math.max(0, Math.floor(raw)), snap.food[id] ?? 0);
    const price = (unitPrice[id] = foodSellPrice(id, perk.sell, buffs.fn.sellUp ?? 0));
    for (let i = 0; i < n; i++) units.push({ id, price });
  }
  if (!units.length) throw new HttpError(409, "NOTHING_TO_SELL", "팔 게 없어요.");
  const terms = earnTerms(boost, "cook");
  let wallet100 = Math.max(0, WALLET_MAX - acc.points) * 100;
  units.sort((a, b) => b.price - a.price);
  const plan: Record<string, number> = {};
  let value = 0;
  for (const u of units) {
    const cost = u.price * terms.m100;
    if (cost > wallet100) continue;
    wallet100 -= cost;
    value += u.price;
    plan[u.id] = (plan[u.id] ?? 0) + 1;
  }
  const capped = units.length > Object.values(plan).reduce((n, k) => n + k, 0);
  if (!value) return { sold: {}, earned: 0, capped: true, state: stateOf(snap, now), me: await loadMe(getAccounts(), acct, now) };
  if (!(await store.takeFood(acct, plan))) throw new HttpError(409, "FOOD_CHANGED", "요리 칸이 바뀌었어요. 다시 골라 주세요.");
  const r = await earnPointsOnly(acct, "cook", value, ipHash, boost);
  // 그사이 다른 적립으로 지갑이 찼다 → 값을 못 받은 만큼(싼 것부터) 요리 칸에 되돌린다
  const back: Record<string, number> = {};
  if (r.paid < value) {
    let kept = 0;
    for (const u of Object.entries(plan).flatMap(([id, k]) => Array.from({ length: k }, () => ({ id, price: unitPrice[id] }))).sort((a, b) => b.price - a.price)) {
      if (kept + u.price <= r.paid) kept += u.price;
      else back[u.id] = (back[u.id] ?? 0) + 1;
    }
    for (const [id, k] of Object.entries(back)) {
      plan[id] -= k;
      if (plan[id] <= 0) delete plan[id];
    }
    await store.restoreFood(acct, back, FOOD_STACK_MAX);
  }
  const [state, me] = await Promise.all([cookState(acct, now, store), loadMe(getAccounts(), acct)]);
  return { sold: plan, earned: r.earned, capped: capped || Object.keys(back).length > 0, state, me };
}
