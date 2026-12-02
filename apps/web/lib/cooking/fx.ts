import { sanitizeCookFx, type CookFx } from "@tomb/protocol";
import { buffById, isFnBuff } from "./catalog";
import { liveBuffs, type ActiveBuff } from "./rules";
import { cookStore, parseBuffs, type CookStore } from "./store";

// 12/1 요리 꾸미기 버프 → 실시간 서버로 (다른 사람 화면): 먹기 증서(grants "cook")·입장 토큰(JoinClaims.ck)에 싣는 목록.
// 기능 버프는 남에게 보일 것이 없어 빼고, 끝나지 않은 꾸미기 버프만 (protocol sanitizeCookFx — 칸마다 하나, 최대 4개)

/** 걸린 버프 → 남에게 보일 꾸미기 버프 목록 */
export function cookFxOf(list: readonly ActiveBuff[], now: number): CookFx[] {
  return sanitizeCookFx(
    liveBuffs(list, now)
      .filter((b) => {
        const d = buffById(b.id);
        return !!d && !isFnBuff(d);
      })
      .map((b) => ({ i: b.id, u: b.until })),
    now,
  );
}

/** 입장 토큰에 실을 꾸미기 버프 (요리 저장소 명령 1개). 읽기에 실패하면 없음 — 입장을 막지 않는다 */
export async function cookFxClaim(acct: string, now = Date.now(), store: CookStore = cookStore()): Promise<{ ck?: CookFx[] }> {
  try {
    const ck = cookFxOf(parseBuffs(await store.buffs(acct)), now);
    return ck.length ? { ck } : {};
  } catch (e) {
    console.error("[cook] 입장 토큰 버프 읽기 실패", e);
    return {};
  }
}
