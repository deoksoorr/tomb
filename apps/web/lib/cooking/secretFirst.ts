import { env } from "../env";
import { redisClient } from "../redisUsage";

// 12/3 2차 비밀 레시피 「서버 최초」 기록: 그 레시피를 서버에서 처음 만든 계정 하나만 (Redis SET NX — 지우지 않는다).
// 처음이면 service가 마을 소식(pushVillageNotice)으로 알린다. Redis 키: cook:secretfirst:{레시피 id} STRING = 계정 id

const key = (recipe: string) => `cook:secretfirst:${recipe}`;
const g = globalThis as typeof globalThis & { __tombCookSecretFirst?: Map<string, string> };

/** 서버 최초면 true (그 계정이 주인이 된다). 저장소에 닿지 못하면 false — 알림만 빠지고 요리는 그대로 */
export async function claimSecretFirst(recipe: string, acct: string): Promise<boolean> {
  try {
    const conn = env.redis();
    if (conn) return (await redisClient(conn, "cooking/secretFirst").set(key(recipe), acct, { nx: true })) === "OK";
    const m = (g.__tombCookSecretFirst ??= new Map());
    if (m.has(recipe)) return false;
    m.set(recipe, acct);
    return true;
  } catch (e) {
    console.error("[cook] 비밀 레시피 최초 기록 실패", e);
    return false;
  }
}

/** 시험용: 메모리 기록 비우기 */
export function resetSecretFirstMemory(): void {
  g.__tombCookSecretFirst?.clear();
}
