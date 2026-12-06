import { getTitleStats } from "../store/titleStats";
import { forgetTitles } from "../titlesServer";
import { TRENCH_HP } from "./trenchRules";

// 12/5 달물결 심해 평생 기록 칭호 (기획서 「칭호 · 순위 · 표지」 — 한 번 얻으면 남는다. 칭호 정의 lib/titles t_dpM* · t_dpBoss*).
// 판 끝 서버 처리가 검증을 통과한 뒤 한 번 부른다 (lib/deep/dive finishDive · lib/deep/trench finishTrench). 칭호 누적 해시(titles:stats)에 더 클 때만 쓴다 — 판마다 왕복 1~2.
//  - depthM: 수면까지 올라온 판의 깊이 m (산소 0·쓰러진 판은 부르지 않는다 — 주간 레이스와 같다)
//  - bossDmg · bossKill: 결재권자 한 판 피해 · 처치 — 12/6 체력 5,000만 고정이라 피해를 만 단위로 적는다 (처치 = 5,000. 「결재권자를 화나게 함」 = 1,000만)
// 연습 판(보상 판을 다 쓴 판)도 센다 — 기록은 실력이라 보상 판 수와 상관없다.
// 기록이 올라가면 그 계정 칭호 기억을 지운다 (새 칭호가 몇 분 기다리지 않고 바로 알림으로 뜨게)

export type DeepFeat = { depthM?: number; bossDmg?: number; bossKill?: boolean };
/** 결재권자 처치 = 체력 5,000만 = 5,000 (만 단위 — lib/titles t_dpBossKill need) */
export const DEEP_BOSS_KILL_MAN = Math.round(TRENCH_HP / 10_000);
/** 결재권자 기록 값 (만 단위): 피해가 조금이라도 있으면 1 · 처치 못 한 판은 처치 값 바로 아래까지 · 처치는 5,000 */
export const deepBossMan = (damage: number, killed: boolean) =>
  killed ? DEEP_BOSS_KILL_MAN : damage > 0 ? Math.min(DEEP_BOSS_KILL_MAN - 1, Math.max(1, Math.floor(damage / 10_000))) : 0;

export async function recordDeepFeats(acct: string, f: DeepFeat): Promise<boolean> {
  const stats = getTitleStats();
  const ups = await Promise.all([
    f.depthM && f.depthM > 0 ? stats.raiseMax(acct, "deepM", Math.floor(f.depthM)) : false,
    (f.bossDmg ?? 0) > 0 || f.bossKill ? stats.raiseMax(acct, "deepBoss", deepBossMan(f.bossDmg ?? 0, !!f.bossKill)) : false,
  ]);
  const up = ups.some(Boolean);
  if (up) forgetTitles(acct);
  return up;
}
