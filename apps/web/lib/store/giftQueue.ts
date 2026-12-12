import { K } from "./keys";

// 12/12 선물 대기 칸 (관리자 선물 「모든 아이템」): 받기(lib/store/gifts.ts GIFT_CLAIM_LUA)가 한 번만 더하고,
// 그 갈래 저장소가 물건을 넣을 때 같은 연산에서 뺀다 (Redis는 그 저장소 Lua 안, 메모리는 await 없는 구간) → 받기 한 번에 한 번만 들어간다.
//  - 집 가구: K.giftHouseQ(계정) 가구 id → 개수 (lib/housing addItem의 gift 인자)
//  - 사냥 물건: K.giftRpgQ(계정) g:/p:/m:/sg:/sl/fs → 개수 (lib/rpg/store takeGiftQueue)
// 메모리(로컬·시험)는 같은 키 이름으로 globalThis 표 하나에 둔다 (HMR로 모듈이 다시 읽혀도 남게)

export const giftHouseQueueKey = K.giftHouseQ;
export const giftRpgQueueKey = K.giftRpgQ;

const g = globalThis as typeof globalThis & { __tombGiftQ?: Map<string, Map<string, number>> };
const table = () => (g.__tombGiftQ ??= new Map());

/** 메모리: 대기 칸에 더하기 (받기가 부른다) */
export function memQueueAdd(key: string, field: string, n: number): void {
  if (!(n > 0)) return;
  let m = table().get(key);
  if (!m) table().set(key, (m = new Map()));
  m.set(field, (m.get(field) ?? 0) + Math.floor(n));
}
/** 메모리: n개가 있으면 빼고 true (없으면 그대로 false) */
export function memQueueTake(key: string, field: string, n: number): boolean {
  const m = table().get(key);
  const cur = m?.get(field) ?? 0;
  if (!m || cur < n) return false;
  if (cur === n) m.delete(field);
  else m.set(field, cur - n);
  if (!m.size) table().delete(key);
  return true;
}
/** 메모리: 대기 칸 전부 */
export function memQueueAll(key: string): Record<string, number> {
  return Object.fromEntries(table().get(key) ?? []);
}

/** HGETALL 결과(객체 또는 [필드, 값, …] 배열) → 개수 표 (0 이하 빼고) */
export function queueOf(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  const rows: [string, unknown][] = Array.isArray(raw)
    ? Array.from({ length: Math.floor(raw.length / 2) }, (_, i) => [String(raw[2 * i]), raw[2 * i + 1]] as [string, unknown])
    : Object.entries((raw as Record<string, unknown> | null) ?? {});
  for (const [k, v] of rows) {
    const n = Math.floor(Number(v));
    if (n > 0) out[k] = n;
  }
  return out;
}
