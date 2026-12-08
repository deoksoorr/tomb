import type { DexGain } from "../forage/types";
import { recordMobKills } from "../rpg/service";
import { isStaff } from "../staff";
import { getAccounts } from "../store";
import { kstWeek } from "../store/accounts";

// 12/7 운영자 확정: 달물결 심해 네 곳(유람선·산호 미로·심해 잠수·결재권자)에서 잡은 몬스터도 「사냥 처치」에 든다.
// 야근 빌딩 판 끝(lib/rpg/service finishTower)과 같은 길 — recordHunt(처치 수만, clearMs null, 주간 포함):
//  주간 레이스 「사냥 처치」(사냥왕) · 사냥 처치 랭킹(전체·주간) · 사냥 처치 칭호(t_kill100… — 「kills」 통계 = 사냥 처치 전체 판)
// 서버가 받아들인 판만 (거절 판은 판 끝이 422로 먼저 끝난다) · 쓰러짐·구조선·그만둔 판도 그때까지 처치는 센다 (야근 빌딩과 같다) · 운영자 계정은 뺀다.
// 12/7 몬스터 도감 「달물결 심해」 묶음(lib/forage/mobDex DEEP_MOB_GROUPS)도 같은 판 끝에서 한 번 — 판 끝 네 곳은 recordDeepRun 하나만 부른다
// (사냥 처치 + recordMobKills: 처음 잡으면 등록·처음 등록 보상, 처치 수 누적. 도감은 운영자도 기록 — 일반 사냥 도감과 같다). 물건 둘은 도감 칸도 없다.

/** 처치로 세지 않는 것: 부수는 물건 (심해 잠수 잠긴 보물 상자 · 결재권자 야근 연장 결재서) */
export const DEEP_NOT_MOBS: ReadonlySet<string> = new Set(["ds_dv_chest", "ds_ot_paper"]);

/** 판 처치 수 (검증을 통과한 kills 표 — 물건은 빼고). extra = 따로 세는 보스 (결재권자 처치 1) */
export function deepHuntKills(kills: Partial<Record<string, number>> | undefined, extra = 0): number {
  let n = Math.max(0, Math.floor(extra));
  for (const [id, k] of Object.entries(kills ?? {})) if (!DEEP_NOT_MOBS.has(id) && Number.isInteger(k) && (k ?? 0) > 0) n += k!;
  return n;
}

/** 판 끝 사냥 처치 기록 (주간 레이스·랭킹·칭호 통계). 실패해도 판 보상은 그대로 (캐릭터 저장이 끝난 뒤라 경고만) */
export async function recordDeepHunt(acct: string, kills: number, now: number): Promise<void> {
  if (kills <= 0) return;
  try {
    if (await isStaff(acct)) return;
    await getAccounts().recordHunt(acct, "deep", { kills, clearMs: null }, kstWeek(now), true);
  } catch (e) {
    console.warn("[deep] 사냥 처치 기록 실패", e);
  }
}

/** 판 끝 도감에 처음 올린 심해 몬스터와 그 보상 (결과 창 한 줄 — 일반 사냥 결과의 newMobs·dexReward와 같은 모양) */
export type DeepDexOut = { newMobs?: string[]; dexReward?: DexGain };

/**
 * 판 끝 처치 기록 한 번에: 사냥 처치(recordDeepHunt — 운영자 빼고) + 12/7 몬스터 도감(recordMobKills — 처치 수·처음 등록 보상).
 * boss = kills 표 밖에서 따로 세는 보스 (결재권자를 쓰러뜨린 판이면 ds_kyul — 처치 1·도감 1). 실패해도 판 보상은 그대로 (둘 다 안에서 잡는다)
 */
export async function recordDeepRun(acct: string, kills: Partial<Record<string, number>> | undefined, now: number, ip: string, boss?: string): Promise<DeepDexOut> {
  await recordDeepHunt(acct, deepHuntKills(kills, boss ? 1 : 0), now);
  const mobs = await recordMobKills(acct, { ...kills, ...(boss ? { [boss]: 1 } : {}) }, now, ip);
  return { ...(mobs.fresh.length ? { newMobs: mobs.fresh } : {}), ...(mobs.dex ? { dexReward: mobs.dex } : {}) };
}
