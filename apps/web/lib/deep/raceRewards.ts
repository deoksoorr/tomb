import { DEEP_RACE_REWARD } from "@tomb/protocol";
import type { DeepRaceId } from "./race";

// 12/5 달물결 심해 주간 레이스 보상 (기획서 「레이스 창 [심해 레이스] 탭」 — 숫자 그대로). 정의는 다른 곳: 칭호 lib/titles, 꾸미기 @tomb/protocol DEEP_RACE_REWARD.
//  - 레이스(심해 깊이 dive · 결재권자 피해량 trench)마다 1·2·3위 → 포인트 1,000/600/300P(지갑 전용) · 심해 진주 120/80/50 · 결재권자의 인장 2/1/1. 4위부터 없음
//  - 1위: 칭호 + 머리 + 레이스 오라 한 주 대여 (다음 정리 + 여유까지 — 주간 1위 대여와 같은 길이)
//  - 2관왕 (같은 사람이 두 레이스 모두 1위): 회장님 독대처럼 두 벌·두 칭호 대신 2관왕 한 벌 + 「심해의 전결권자」 하나. 포인트·진주·인장은 레이스마다 다 받는다
//  - 2·3위가 같은 사람이면(두 레이스 각각) 레이스마다 따로 받는다 (합산 — 기획서 「한 주에 나가는 포인트는 최대 3,800P」 = 1,900 × 2)
//  - 회장님 독대와 달리 1위 포인트도 관리자 확인 없이 바로 (기획서 「월요일 새벽 5시 자동 지급」)

export const DEEP_RACE_PRIZES = [
  { points: 1_000, pearls: 120, seals: 2 },
  { points: 600, pearls: 80, seals: 1 },
  { points: 300, pearls: 50, seals: 1 },
] as const;
export const DEEP_RACE_PAID_RANKS = DEEP_RACE_PRIZES.length;

export type DeepRewardKey = DeepRaceId | "duo";
export type DeepRewardIds = { title: string; titleName: string; hat: string; aura: string };

/** 깊이 1위 칭호 이름 「지난주 심해 ○○m」 (○○ = 그 주 1위 기록) */
export const deepDepthTitleName = (m: number | null | undefined): string => (m && m > 0 ? `지난주 심해 ${Math.floor(m).toLocaleString("ko-KR")}m` : "지난주 심해 ○○m");

export const DEEP_RACE_SETS: Record<DeepRewardKey, DeepRewardIds> = {
  dive: { ...DEEP_RACE_REWARD.depth, titleName: deepDepthTitleName(null) },
  trench: { ...DEEP_RACE_REWARD.boss, titleName: "결재 반려 담당" },
  duo: { ...DEEP_RACE_REWARD.duo, titleName: "심해의 전결권자" },
};
export const DEEP_TITLE_IDS: readonly string[] = [DEEP_RACE_SETS.dive.title, DEEP_RACE_SETS.trench.title, DEEP_RACE_SETS.duo.title];

type Ranked = Record<DeepRaceId, readonly { accountId: string }[]>;

/** 그 주 2관왕 계정 (두 레이스 1위가 같은 사람일 때만) */
export function deepDuoOf(ranks: Partial<Ranked> | null | undefined): string | null {
  const a = ranks?.dive?.[0]?.accountId;
  return a && a === ranks?.trench?.[0]?.accountId ? a : null;
}

/** 그 주 1위 보상 한 벌씩: 2관왕이면 2관왕 한 벌, 아니면 1위가 있는 레이스마다 */
export function deepSets(ranks: Ranked): { key: DeepRewardKey; accountId: string; ids: DeepRewardIds }[] {
  const duo = deepDuoOf(ranks);
  if (duo) return [{ key: "duo", accountId: duo, ids: DEEP_RACE_SETS.duo }];
  return (["dive", "trench"] as const).flatMap((r) => {
    const w = ranks[r][0];
    return w ? [{ key: r, accountId: w.accountId, ids: DEEP_RACE_SETS[r] }] : [];
  });
}

/** 한 계정의 그 주 보상 줄 (두 레이스를 합친 것) */
export type DeepPay = { accountId: string; ranks: Partial<Record<DeepRaceId, number>>; points: number; pearls: number; seals: number };

/** 순위 → 계정별 지급 (레이스마다 1~3위 몫을 더한다) */
export function deepPayouts(ranks: Record<DeepRaceId, readonly string[]>): DeepPay[] {
  const by = new Map<string, DeepPay>();
  for (const race of ["dive", "trench"] as const)
    ranks[race].slice(0, DEEP_RACE_PAID_RANKS).forEach((id, i) => {
      const p = DEEP_RACE_PRIZES[i];
      const e = by.get(id) ?? { accountId: id, ranks: {}, points: 0, pearls: 0, seals: 0 };
      e.ranks[race] = i + 1;
      e.points += p.points;
      e.pearls += p.pearls;
      e.seals += p.seals;
      by.set(id, e);
    });
  return [...by.values()];
}
