import { getRpgStore } from "../rpg/store";
import { EG_SUM_NONE, egSum, type EgSum } from "./engrave";

// 12/6 슬롯 각인 생활 옵션 (희귀 채집·손 채집 하나 더·낚시 대물·입질 대기·요리 성공률·심해 진주·사냥 경험치) 읽기.
// 각인은 캐릭터 저장 칸(dp.eg)에 있어 낚시·채집·요리 서버가 읽으려면 캐릭터를 한 번 더 읽어야 한다 →
// 인스턴스 기억에 잠깐(EG_LIFE_TTL_MS) 둔다 (채집을 연달아 해도 캐릭터 읽기는 한 번). 각인을 바꾸면 그 인스턴스 기억은 바로 지운다.
// 실패하면 0 (생활 옵션 없이 그대로 — 채집·낚시를 막지 않는다).

export const EG_LIFE_TTL_MS = 60_000;
const MAX = 2_000;
type Hit = { at: number; sum: EgSum };
const g = globalThis as unknown as { __tombEgLife?: Map<string, Hit> };
const memo = (g.__tombEgLife ??= new Map());

export async function egLifeOf(acct: string, now = Date.now()): Promise<EgSum> {
  const hit = memo.get(acct);
  if (hit && now - hit.at < EG_LIFE_TTL_MS) return hit.sum;
  try {
    const c = await getRpgStore().get(acct);
    const sum = egSum(c.dp?.eg);
    if (memo.size > MAX) memo.clear();
    memo.set(acct, { at: now, sum });
    return sum;
  } catch {
    return EG_SUM_NONE;
  }
}

/** 각인이 바뀌었다 (이 인스턴스 기억을 지운다 — 다른 인스턴스는 EG_LIFE_TTL_MS 안에 따라온다) */
export function forgetEgLife(acct: string): void {
  memo.delete(acct);
}
